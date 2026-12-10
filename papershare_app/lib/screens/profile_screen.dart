import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/api_client.dart';
import '../core/constants.dart';
import '../core/formatters.dart';
import '../core/local_downloads.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';
import '../widgets/user_avatar.dart';
import 'account_info_screen.dart';
import 'login_screen.dart';
import 'points_rules_screen.dart';
import 'profile_records_screens.dart';

class ProfileScreen extends StatefulWidget {
  final ScrollController scrollController;

  const ProfileScreen({super.key, required this.scrollController});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  bool _signingIn = false;
  bool _checkingUpdate = false;
  bool _hasUpdate = false;
  bool _clearingCache = false;
  int _localCount = 0;
  int _cacheBytes = 0;

  @override
  void initState() {
    super.initState();
    _refreshLocalCount();
    _refreshCacheSize();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final appState = AppStateScope.of(context);
      if (appState.isLoggedIn) {
        appState.refreshMe();
      }
    });
  }

  Future<void> _refreshLocalCount() async {
    final all = await LocalDownloads.getAll();
    if (mounted) setState(() => _localCount = all.length);
  }

  Future<void> _refreshCacheSize() async {
    try {
      final tmpDir = await getTemporaryDirectory();
      int total = 0;
      if (tmpDir.existsSync()) {
        await for (final entity in tmpDir.list(recursive: true, followLinks: false)) {
          if (entity is File) {
            total += await entity.length();
          }
        }
      }
      if (mounted) setState(() => _cacheBytes = total);
    } catch (_) {}
  }

  Future<void> _clearAppCache() async {
    if (_clearingCache) return;
    final confirm = await showCupertinoDialog<bool>(
      context: context,
      builder: (ctx) => CupertinoAlertDialog(
        title: const Text('清理缓存'),
        content: Text(
          '当前可释放 ${Formatters.fileSize(_cacheBytes)} 临时与图片缓存。\n已下载到本地的资料和登录状态不受影响。',
        ),
        actions: [
          CupertinoDialogAction(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('取消'),
          ),
          CupertinoDialogAction(
            isDestructiveAction: true,
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('清理'),
          ),
        ],
      ),
    );
    if (confirm != true) return;

    setState(() => _clearingCache = true);
    final freed = _cacheBytes;
    try {
      final tmpDir = await getTemporaryDirectory();
      if (tmpDir.existsSync()) {
        await for (final entity in tmpDir.list(followLinks: false)) {
          try {
            await entity.delete(recursive: true);
          } catch (_) {}
        }
      }
      PaintingBinding.instance.imageCache.clear();
      PaintingBinding.instance.imageCache.clearLiveImages();

      final prefs = await SharedPreferences.getInstance();
      final sigKeys =
          prefs.getKeys().where((k) => k.startsWith('cover_sig_')).toList();
      for (final k in sigKeys) {
        await prefs.remove(k);
      }

      await _refreshCacheSize();
      if (mounted) {
        showAppToast(
          context,
          freed > 0 ? '已释放 ${Formatters.fileSize(freed)} 缓存空间' : '缓存已清理',
        );
      }
    } catch (_) {
      if (mounted) showAppToast(context, '清理缓存失败', isError: true);
    } finally {
      if (mounted) setState(() => _clearingCache = false);
    }
  }

  Future<void> _handleSignIn() async {
    if (_signingIn) return;
    setState(() => _signingIn = true);
    try {
      final res = await AppStateScope.of(context).signIn();
      if (mounted) {
        showAppToast(
          context,
          res['message']?.toString() ?? '签到成功 +${res['points_earned']} 积分',
        );
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _signingIn = false);
    }
  }

  Future<void> _openRecords(ProfileRecordKind kind) async {
    await Navigator.of(context).push(
      CupertinoPageRoute(builder: (_) => ProfileRecordsScreen(kind: kind)),
    );
    _refreshLocalCount();
  }

  Future<void> _openAccountInfo() async {
    await Navigator.of(context).push(
      CupertinoPageRoute(builder: (_) => const AccountInfoScreen()),
    );
  }

  Future<void> _openPointsRules() async {
    await Navigator.of(context).push(
      CupertinoPageRoute(builder: (_) => const PointsRulesScreen()),
    );
  }

  bool _isNewerVersion(String remoteTag, String current) {
    final cleanRemote =
        remoteTag.replaceFirst(RegExp(r'^(app-)?v'), '').split('-').first;
    final cleanCurr = current.replaceFirst(RegExp(r'^v'), '').split('-').first;
    final rParts =
        cleanRemote.split('.').map((e) => int.tryParse(e) ?? 0).toList();
    final cParts =
        cleanCurr.split('.').map((e) => int.tryParse(e) ?? 0).toList();
    final len = rParts.length > cParts.length ? rParts.length : cParts.length;
    for (int i = 0; i < len; i++) {
      final r = i < rParts.length ? rParts[i] : 0;
      final c = i < cParts.length ? cParts[i] : 0;
      if (r > c) return true;
      if (r < c) return false;
    }
    return false;
  }

  Future<void> _checkAppUpdate() async {
    if (_checkingUpdate) return;
    setState(() => _checkingUpdate = true);
    try {
      final dio = Dio(
        BaseOptions(
          connectTimeout: const Duration(seconds: 12),
          receiveTimeout: const Duration(seconds: 15),
          headers: {'Accept': 'application/vnd.github+json'},
        ),
      );
      Response<dynamic> resp;
      try {
        resp = await dio.get(AppConstants.githubReleasesApi);
      } catch (_) {
        resp = await dio.get(AppConstants.githubReleasesFallbackApi);
      }

      if (resp.data is! List) {
        throw Exception('无法解析版本信息');
      }

      Map<String, dynamic>? latestAppRelease;
      for (final item
          in (resp.data as List).whereType<Map<String, dynamic>>()) {
        final tag = item['tag_name']?.toString() ?? '';
        final assets = item['assets'] as List? ?? [];
        final hasApk = assets.any(
          (a) =>
              a is Map &&
              (a['name']?.toString().toLowerCase().endsWith('.apk') ?? false),
        );
        if (tag.startsWith('app-v') || hasApk) {
          latestAppRelease = item;
          break;
        }
      }

      if (latestAppRelease == null) {
        if (mounted) {
          showAppToast(context, '当前已是最新版本 v${AppConstants.appVersion}');
        }
        return;
      }

      final tagName = latestAppRelease['tag_name']?.toString() ?? '';
      final rawNotes = latestAppRelease['body']?.toString().trim() ?? '';
      final notes = rawNotes.isNotEmpty ? rawNotes : '包含体验优化与问题修复';
      final assets = (latestAppRelease['assets'] as List? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList();

      if (!_isNewerVersion(tagName, AppConstants.appVersion)) {
        if (mounted) {
          setState(() => _hasUpdate = false);
          showAppToast(context, '当前已是最新版本 v${AppConstants.appVersion}');
        }
        return;
      }

      final isIos = Platform.isIOS;
      Map<String, dynamic>? targetAsset;
      if (isIos) {
        targetAsset = assets.cast<Map<String, dynamic>?>().firstWhere(
              (a) =>
                  a?['name']?.toString().toLowerCase().endsWith('.ipa') ?? false,
              orElse: () => null,
            );
      } else {
        for (final a in assets) {
          final name = a['name']?.toString().toLowerCase() ?? '';
          if (name.contains('arm64') && name.endsWith('.apk')) {
            targetAsset = a;
            break;
          }
        }
        targetAsset ??= assets.cast<Map<String, dynamic>?>().firstWhere(
              (a) =>
                  a?['name']?.toString().toLowerCase().endsWith('.apk') ?? false,
              orElse: () => null,
            );
      }

      if (!mounted) return;
      setState(() => _hasUpdate = true);
      var downloadUrl = targetAsset?['browser_download_url']?.toString() ?? '';
      const ghPrefix =
          'https://github.com/YYY887/PaperShare/releases/download/';
      if (downloadUrl.startsWith(ghPrefix)) {
        downloadUrl =
            '${AppConstants.updateProxyBaseUrl}/download/${downloadUrl.substring(ghPrefix.length)}';
      }
      final assetName = targetAsset?['name']?.toString() ??
          (isIos ? 'papershare-$tagName.ipa' : 'papershare-$tagName.apk');
      final expectedSize = (targetAsset?['size'] as num?)?.toInt() ?? 0;
      final cachedPath = isIos
          ? null
          : await _findCachedApk(tagName, assetName, expectedSize);
      if (!mounted) return;

      final confirm = await showCupertinoDialog<bool>(
        context: context,
        builder: (ctx) => CupertinoAlertDialog(
          title: Text('发现新版本 $tagName'),
          content: Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(
              isIos
                  ? 'iOS 端将跳转浏览器下载最新 IPA 安装包。\n\n$notes'
                  : (cachedPath != null
                      ? '该版本安装包已下载到本地，点击即可直接安装。\n\n$notes'
                      : notes),
              maxLines: 6,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          actions: [
            CupertinoDialogAction(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('暂不更新'),
            ),
            if (isIos || cachedPath != null || downloadUrl.isNotEmpty)
              CupertinoDialogAction(
                isDefaultAction: true,
                onPressed: () => Navigator.pop(ctx, true),
                child: Text(
                  isIos
                      ? '前往下载 IPA'
                      : (cachedPath != null ? '立即安装' : '立即下载更新'),
                ),
              ),
          ],
        ),
      );

      if (confirm == true && mounted) {
        if (isIos) {
          final target = downloadUrl.isNotEmpty
              ? downloadUrl
              : 'https://github.com/YYY887/PaperShare/releases/tag/$tagName';
          final ok = await launchUrl(
            Uri.parse(target),
            mode: LaunchMode.externalApplication,
          );
          if (!ok && mounted) {
            showAppToast(context, '无法打开下载链接', isError: true);
          }
        } else if (cachedPath != null) {
          await _launchApkInstaller(cachedPath);
        } else if (downloadUrl.isNotEmpty) {
          await _downloadAndInstallApk(
            tagName: tagName,
            url: downloadUrl,
            fileName: assetName,
            expectedSize: expectedSize,
          );
        }
      }
    } catch (_) {
      if (mounted) {
        showAppToast(context, '检查更新失败，请稍后重试', isError: true);
      }
    } finally {
      if (mounted) setState(() => _checkingUpdate = false);
    }
  }

  Future<Directory> _updatesDir() async {
    final docsDir = await getApplicationDocumentsDirectory();
    final dir = Directory('${docsDir.path}${Platform.pathSeparator}updates');
    if (!dir.existsSync()) {
      dir.createSync(recursive: true);
    }
    return dir;
  }

  Future<String?> _findCachedApk(
    String tagName,
    String fileName,
    int expectedSize,
  ) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final savedPath = prefs.getString('update_apk_path_$tagName');
      final dir = await _updatesDir();
      final fallbackPath = '${dir.path}${Platform.pathSeparator}$fileName';

      for (final candidate in [?savedPath, fallbackPath]) {
        final f = File(candidate);
        if (f.existsSync()) {
          final len = f.lengthSync();
          if (len > 0 && (expectedSize <= 0 || len == expectedSize)) {
            return candidate;
          }
        }
      }
    } catch (_) {}
    return null;
  }

  Future<void> _launchApkInstaller(String apkPath) async {
    final res = await OpenFilex.open(apkPath);
    if (res.type != ResultType.done && mounted) {
      showAppToast(
        context,
        '无法自动拉起安装器，请检查系统“安装未知应用”权限',
        isError: true,
      );
    }
  }

  Future<void> _downloadAndInstallApk({
    required String tagName,
    required String url,
    required String fileName,
    required int expectedSize,
  }) async {
    double progress = 0;
    StateSetter? dialogSetState;
    bool closed = false;

    showCupertinoDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) {
          dialogSetState = setS;
          return CupertinoAlertDialog(
            title: const Text('正在下载更新'),
            content: Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  LinearProgressIndicator(
                    value: progress > 0 ? progress : null,
                    color: AppColors.actionPressed,
                    backgroundColor: Colors.grey.withValues(alpha: 0.25),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    progress > 0 ? '${(progress * 100).toInt()}%' : '连接服务器...',
                  ),
                ],
              ),
            ),
            actions: [
              CupertinoDialogAction(
                onPressed: () {
                  closed = true;
                  Navigator.pop(ctx);
                },
                child: const Text('后台下载'),
              ),
            ],
          );
        },
      ),
    );

    String? partPath;
    try {
      final dir = await _updatesDir();
      final savePath = '${dir.path}${Platform.pathSeparator}$fileName';
      partPath = '$savePath.part';
      final partFile = File(partPath);
      if (partFile.existsSync()) partFile.deleteSync();

      await Dio(
        BaseOptions(
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(minutes: 5),
        ),
      ).download(
        url,
        partPath,
        onReceiveProgress: (received, total) {
          final effectiveTotal = total > 0 ? total : expectedSize;
          if (effectiveTotal > 0 && !closed) {
            dialogSetState?.call(
              () => progress = (received / effectiveTotal).clamp(0.0, 1.0),
            );
          }
        },
      );

      final finalFile = File(savePath);
      if (finalFile.existsSync()) finalFile.deleteSync();
      await File(partPath).rename(savePath);

      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('update_apk_path_$tagName', savePath);

      if (!closed && mounted) {
        Navigator.of(context, rootNavigator: true).pop();
      }
      if (mounted) {
        showAppToast(context, '安装包下载完成，正在启动安装...');
        await _launchApkInstaller(savePath);
      }
    } catch (_) {
      if (partPath != null) {
        final f = File(partPath);
        if (f.existsSync()) f.deleteSync();
      }
      if (!closed && mounted) {
        Navigator.of(context, rootNavigator: true).pop();
      }
      if (mounted) showAppToast(context, '下载更新包失败', isError: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final config = appState.publicConfig;
    final topPad = MediaQuery.paddingOf(context).top + 54;
    final bottomPad = MediaQuery.paddingOf(context).bottom + 100;

    return Container(
      color: const Color(0xFFF6F7F9),
      child: RefreshIndicator(
        onRefresh: () async {
          await _refreshLocalCount();
          if (appState.isLoggedIn) {
            await appState.refreshMe();
          }
        },
        edgeOffset: topPad,
        child: ListView(
          controller: widget.scrollController,
          physics: const AlwaysScrollableScrollPhysics(
            parent: BouncingScrollPhysics(),
          ),
          padding: EdgeInsets.fromLTRB(16, topPad + 10, 16, bottomPad),
          children: [
            Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // 1. Clean floating User Header (matching reference)
                    GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: () {
                        if (appState.isLoggedIn) {
                          _openAccountInfo();
                        } else {
                          Navigator.of(context).push(
                            CupertinoPageRoute(
                              fullscreenDialog: true,
                              builder: (_) => const LoginScreen(),
                            ),
                          );
                        }
                      },
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 4,
                          vertical: 6,
                        ),
                        child: Row(
                          children: [
                            if (appState.isLoggedIn)
                              UserAvatar(
                                avatar: appState.user!.avatar,
                                username: appState.user!.username,
                                size: 52,
                              )
                            else
                              CircleAvatar(
                                radius: 26,
                                backgroundColor: const Color(0xFFE2E8F0),
                                child: const Icon(
                                  CupertinoIcons.person_fill,
                                  size: 26,
                                  color: Color(0xFF64748B),
                                ),
                              ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          appState.isLoggedIn
                                              ? appState.user!.username
                                              : '未登录',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontSize: 18,
                                            fontWeight: FontWeight.w700,
                                            color: Color(0xFF111827),
                                            decoration: TextDecoration.none,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 7,
                                          vertical: 2,
                                        ),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFFE5E7EB),
                                          borderRadius:
                                              BorderRadius.circular(5),
                                        ),
                                        child: Text(
                                          appState.isLoggedIn
                                              ? (appState.user!.role == 'admin'
                                                  ? '管理员'
                                                  : '普通用户')
                                              : '游客',
                                          style: const TextStyle(
                                            fontSize: 10.5,
                                            fontWeight: FontWeight.w600,
                                            color: Color(0xFF6B7280),
                                            decoration: TextDecoration.none,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    appState.isLoggedIn
                                        ? appState.user!.email
                                        : '点击登录或注册账号',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: Color(0xFF9CA3AF),
                                      decoration: TextDecoration.none,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const Icon(
                              CupertinoIcons.chevron_right,
                              size: 16,
                              color: Color(0xFF9CA3AF),
                            ),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 16),

                    // 2. Single-line Action Banner Card (matching reference)
                    _CleanCard(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 12,
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                !appState.isLoggedIn
                                    ? '登录后可签到领积分与下载资料'
                                    : (appState.signedToday
                                        ? '今日已签到，继续分享赚积分'
                                        : '每日签到领 +${config.signInPoints} 积分'),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w500,
                                  color: Color(0xFF1F2937),
                                  decoration: TextDecoration.none,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            GestureDetector(
                              onTap: () {
                                if (!appState.isLoggedIn) {
                                  Navigator.of(context).push(
                                    CupertinoPageRoute(
                                      fullscreenDialog: true,
                                      builder: (_) => const LoginScreen(),
                                    ),
                                  );
                                } else if (!appState.signedToday) {
                                  _handleSignIn();
                                }
                              },
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 7,
                                ),
                                decoration: BoxDecoration(
                                  color: appState.isLoggedIn &&
                                          appState.signedToday
                                      ? const Color(0xFFE5E7EB)
                                      : const Color(0xFFFDE08D),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  !appState.isLoggedIn
                                      ? '立即登录'
                                      : (appState.signedToday
                                          ? '已签到'
                                          : (_signingIn ? '签到中' : '立即签到')),
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: appState.isLoggedIn &&
                                            appState.signedToday
                                        ? const Color(0xFF6B7280)
                                        : const Color(0xFF6B4400),
                                    decoration: TextDecoration.none,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),

                    if (appState.isLoggedIn) ...[
                      const SizedBox(height: 12),

                      // 3. Group 1: Downloads & Points
                      _CleanCard(
                        child: Column(
                          children: [
                            _CleanRow(
                              icon: CupertinoIcons.arrow_down_circle,
                              title: '我的下载',
                              trailingText: _localCount > 0
                                  ? '$_localCount 个本地文件'
                                  : '查看记录',
                              onTap: () =>
                                  _openRecords(ProfileRecordKind.downloads),
                            ),
                            const _CleanDivider(),
                            _CleanRow(
                              icon: CupertinoIcons.sparkles,
                              title: '我的积分',
                              trailingText: '${appState.user!.points} 积分',
                              onTap: () =>
                                  _openRecords(ProfileRecordKind.points),
                            ),
                          ],
                        ),
                      ),
                    ],

                    const SizedBox(height: 12),

                    // 4. Group 2: Points Rules highlight row
                    _CleanCard(
                      child: _CleanRow(
                        icon: CupertinoIcons.doc_text,
                        title: '积分规则',
                        badgeText:
                            '签到 +${config.signInPoints} · 上传 +${config.uploadReward}',
                        onTap: _openPointsRules,
                      ),
                    ),

                    const SizedBox(height: 12),

                    // 5. Group 3: Account & Settings rows
                    _CleanCard(
                      child: Column(
                        children: [
                          if (appState.isLoggedIn) ...[
                            _CleanRow(
                              icon: CupertinoIcons.person,
                              title: '我的信息',
                              onTap: _openAccountInfo,
                            ),
                            const _CleanDivider(),
                            _CleanRow(
                              icon: CupertinoIcons.cloud_upload,
                              title: '我的上传',
                              onTap: () =>
                                  _openRecords(ProfileRecordKind.uploads),
                            ),
                            const _CleanDivider(),
                            _CleanRow(
                              icon: CupertinoIcons.heart,
                              title: '我的收藏',
                              onTap: () =>
                                  _openRecords(ProfileRecordKind.favorites),
                            ),
                            const _CleanDivider(),
                          ],
                          _CleanRow(
                            icon: CupertinoIcons.trash,
                            title: '清理缓存',
                            trailingText: _clearingCache
                                ? '清理中...'
                                : (_cacheBytes > 0
                                    ? Formatters.fileSize(_cacheBytes)
                                    : '0 B'),
                            onTap: _clearAppCache,
                          ),
                          const _CleanDivider(),
                          _CleanRow(
                            icon: CupertinoIcons.gear,
                            title: '检查更新',
                            trailingText: _checkingUpdate
                                ? '检查中...'
                                : 'v${AppConstants.appVersion}',
                            showDot: _hasUpdate,
                            onTap: _checkAppUpdate,
                          ),
                          if (appState.isLoggedIn) ...[
                            const _CleanDivider(),
                            _CleanRow(
                              icon: CupertinoIcons.square_arrow_right,
                              title: '退出登录',
                              titleColor: AppColors.danger,
                              iconColor: AppColors.danger,
                              onTap: () async {
                                await appState.logout();
                                if (context.mounted) {
                                  showAppToast(context, '已退出登录');
                                }
                              },
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CleanCard extends StatelessWidget {
  final Widget child;

  const _CleanCard({required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.025),
            blurRadius: 10,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: child,
    );
  }
}

class _CleanRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? trailingText;
  final String? badgeText;
  final bool showDot;
  final Color? titleColor;
  final Color? iconColor;
  final VoidCallback onTap;

  const _CleanRow({
    required this.icon,
    required this.title,
    this.trailingText,
    this.badgeText,
    this.showDot = false,
    this.titleColor,
    this.iconColor,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
        child: Row(
          children: [
            Icon(
              icon,
              size: 20,
              color: iconColor ?? const Color(0xFF1F2937),
            ),
            const SizedBox(width: 12),
            Text(
              title,
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w500,
                color: titleColor ?? const Color(0xFF111827),
                decoration: TextDecoration.none,
              ),
            ),
            if (badgeText != null) ...[
              const SizedBox(width: 10),
              Flexible(
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF3C7),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    badgeText!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w500,
                      color: Color(0xFFB45309),
                      decoration: TextDecoration.none,
                    ),
                  ),
                ),
              ),
            ] else
              const Spacer(),
            if (badgeText != null) const Spacer(),
            if (trailingText != null) ...[
              Text(
                trailingText!,
                style: const TextStyle(
                  fontSize: 13,
                  color: Color(0xFF6B7280),
                  decoration: TextDecoration.none,
                ),
              ),
              const SizedBox(width: 4),
            ],
            if (showDot)
              Container(
                width: 7,
                height: 7,
                margin: const EdgeInsets.only(right: 4),
                decoration: const BoxDecoration(
                  color: AppColors.danger,
                  shape: BoxShape.circle,
                ),
              ),
            const Icon(
              CupertinoIcons.chevron_right,
              size: 14,
              color: Color(0xFF9CA3AF),
            ),
          ],
        ),
      ),
    );
  }
}

class _CleanDivider extends StatelessWidget {
  const _CleanDivider();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.only(left: 48, right: 16),
      child: Divider(
        height: 1,
        color: Color(0xFFF1F5F9),
      ),
    );
  }
}
