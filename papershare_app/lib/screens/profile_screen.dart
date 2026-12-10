import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import '../core/api_client.dart';
import '../core/constants.dart';
import '../core/local_downloads.dart';
import '../models/file_item.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';
import '../widgets/user_avatar.dart';
import 'login_screen.dart';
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
  int _localCount = 0;

  @override
  void initState() {
    super.initState();
    _refreshLocalCount();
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

  void _showThemePicker(AppState appState, bool isDark) {
    showCupertinoModalPopup<void>(
      context: context,
      builder: (ctx) => CupertinoActionSheet(
        title: const Text('外观模式'),
        actions: [
          CupertinoActionSheetAction(
            onPressed: () {
              appState.setThemeMode(ThemeMode.system);
              Navigator.pop(ctx);
            },
            child: Text(
              appState.themeMode == ThemeMode.system ? '✓ 跟随系统' : '跟随系统',
            ),
          ),
          CupertinoActionSheetAction(
            onPressed: () {
              appState.setThemeMode(ThemeMode.light);
              Navigator.pop(ctx);
            },
            child: Text(
              appState.themeMode == ThemeMode.light ? '✓ 浅色模式' : '浅色模式',
            ),
          ),
          CupertinoActionSheetAction(
            onPressed: () {
              appState.setThemeMode(ThemeMode.dark);
              Navigator.pop(ctx);
            },
            child: Text(
              appState.themeMode == ThemeMode.dark ? '✓ 深色模式（浅灰黑）' : '深色模式（浅灰黑）',
            ),
          ),
        ],
        cancelButton: CupertinoActionSheetAction(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('取消'),
        ),
      ),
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
      final resp = await Dio(
        BaseOptions(
          connectTimeout: const Duration(seconds: 12),
          receiveTimeout: const Duration(seconds: 15),
          headers: {'Accept': 'application/vnd.github+json'},
        ),
      ).get(AppConstants.githubReleasesApi);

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
      final notes =
          latestAppRelease['body']?.toString().trim() ?? '包含体验优化与问题修复';
      final assets = (latestAppRelease['assets'] as List? ?? [])
          .whereType<Map<String, dynamic>>()
          .toList();

      Map<String, dynamic>? apkAsset;
      for (final a in assets) {
        final name = a['name']?.toString().toLowerCase() ?? '';
        if (name.contains('arm64') && name.endsWith('.apk')) {
          apkAsset = a;
          break;
        }
      }
      apkAsset ??= assets.cast<Map<String, dynamic>?>().firstWhere(
            (a) =>
                a?['name']?.toString().toLowerCase().endsWith('.apk') ?? false,
            orElse: () => null,
          );

      if (!_isNewerVersion(tagName, AppConstants.appVersion)) {
        if (mounted) {
          setState(() => _hasUpdate = false);
          showAppToast(context, '当前已是最新版本 v${AppConstants.appVersion}');
        }
        return;
      }

      if (!mounted) return;
      setState(() => _hasUpdate = true);
      final downloadUrl = apkAsset?['browser_download_url']?.toString() ?? '';
      final confirm = await showCupertinoDialog<bool>(
        context: context,
        builder: (ctx) => CupertinoAlertDialog(
          title: Text('发现新版本 $tagName'),
          content: Padding(
            padding: const EdgeInsets.only(top: 6),
            child: Text(notes, maxLines: 6, overflow: TextOverflow.ellipsis),
          ),
          actions: [
            CupertinoDialogAction(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('暂不更新'),
            ),
            if (downloadUrl.isNotEmpty)
              CupertinoDialogAction(
                isDefaultAction: true,
                onPressed: () => Navigator.pop(ctx, true),
                child: const Text('立即下载更新'),
              ),
          ],
        ),
      );

      if (confirm == true && downloadUrl.isNotEmpty && mounted) {
        await _downloadAndInstallApk(
          downloadUrl,
          apkAsset?['name']?.toString() ?? 'papershare-update.apk',
        );
      }
    } catch (_) {
      if (mounted) {
        showAppToast(context, '检查更新失败，请稍后重试', isError: true);
      }
    } finally {
      if (mounted) setState(() => _checkingUpdate = false);
    }
  }

  Future<void> _downloadAndInstallApk(String url, String fileName) async {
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

    try {
      final dir = await getTemporaryDirectory();
      final savePath = '${dir.path}${Platform.pathSeparator}$fileName';
      await Dio(
        BaseOptions(
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(minutes: 3),
        ),
      ).download(
        url,
        savePath,
        onReceiveProgress: (received, total) {
          if (total > 0 && !closed) {
            dialogSetState?.call(() => progress = received / total);
          }
        },
      );

      if (!closed && mounted) {
        Navigator.of(context, rootNavigator: true).pop();
      }
      if (mounted) {
        showAppToast(context, '安装包下载完成，正在启动安装...');
        await OpenFilex.open(savePath);
      }
    } catch (_) {
      if (!closed && mounted) {
        Navigator.of(context, rootNavigator: true).pop();
      }
      if (mounted) showAppToast(context, '下载更新包失败', isError: true);
    }
  }

  String _themeLabel(ThemeMode mode) {
    switch (mode) {
      case ThemeMode.system:
        return '跟随系统';
      case ThemeMode.light:
        return '浅色模式';
      case ThemeMode.dark:
        return '深色模式';
    }
  }

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final isDark = appState.isDark;
    final topPad = MediaQuery.paddingOf(context).top + 54;
    final bottomPad = MediaQuery.paddingOf(context).bottom + 100;

    return RefreshIndicator(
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
        padding: EdgeInsets.fromLTRB(
          AppSpacing.lg,
          topPad + AppSpacing.sm,
          AppSpacing.lg,
          bottomPad,
        ),
        children: [
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 560),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (!appState.isLoggedIn) ...[
                    Container(
                      padding: const EdgeInsets.all(AppSpacing.xl),
                      decoration: BoxDecoration(
                        color: AppColors.cardBg(isDark),
                        borderRadius: BorderRadius.circular(AppRadius.card),
                        border: Border.all(color: AppColors.cardBorder(isDark)),
                      ),
                      child: Column(
                        children: [
                          CircleAvatar(
                            radius: 32,
                            backgroundColor:
                                AppColors.primary.withValues(alpha: 0.14),
                            child: const Icon(
                              CupertinoIcons.person_fill,
                              size: 30,
                              color: AppColors.primary,
                            ),
                          ),
                          const SizedBox(height: AppSpacing.md),
                          Text('游客模式', style: AppText.title(isDark)),
                          const SizedBox(height: 6),
                          Text(
                            '当前可免登录浏览全站资料；登录后可下载完整文件、每日签到领积分、上传分享赚积分',
                            textAlign: TextAlign.center,
                            style: AppText.body(
                              isDark,
                              color: AppColors.textSecondary(isDark),
                            ),
                          ),
                          const SizedBox(height: AppSpacing.lg),
                          SizedBox(
                            width: double.infinity,
                            height: 48,
                            child: CupertinoButton(
                              color: AppColors.actionPressed,
                              borderRadius:
                                  BorderRadius.circular(AppRadius.pill),
                              padding: EdgeInsets.zero,
                              onPressed: () {
                                Navigator.of(context).push(
                                  CupertinoPageRoute(
                                    fullscreenDialog: true,
                                    builder: (_) => const LoginScreen(),
                                  ),
                                );
                              },
                              child: const Text(
                                '登录 / 注册账号',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 15,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ] else ...[
                    // Logged in User Header
                    Container(
                      padding: const EdgeInsets.all(AppSpacing.lg),
                      decoration: BoxDecoration(
                        color: AppColors.cardBg(isDark),
                        borderRadius: BorderRadius.circular(AppRadius.card),
                        border: Border.all(color: AppColors.cardBorder(isDark)),
                      ),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              UserAvatar(
                                avatar: appState.user!.avatar,
                                username: appState.user!.username,
                                size: 52,
                              ),
                              const SizedBox(width: AppSpacing.md),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      appState.user!.username,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppText.title(isDark),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      appState.user!.email,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppText.caption(isDark),
                                    ),
                                  ],
                                ),
                              ),
                              GestureDetector(
                                onTap: () =>
                                    _openRecords(ProfileRecordKind.points),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 5,
                                  ),
                                  decoration: BoxDecoration(
                                    color:
                                        AppColors.warning.withValues(alpha: 0.16),
                                    borderRadius:
                                        BorderRadius.circular(AppRadius.input),
                                  ),
                                  child: Row(
                                    children: [
                                      const Icon(
                                        CupertinoIcons.sparkles,
                                        size: 13,
                                        color: AppColors.warning,
                                      ),
                                      const SizedBox(width: 4),
                                      Text(
                                        '${appState.user!.points} 积分',
                                        style: AppText.caption(
                                          isDark,
                                          color: AppColors.warning,
                                          weight: FontWeight.w700,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.lg),
                          Row(
                            children: [
                              Expanded(
                                child: SizedBox(
                                  height: 44,
                                  child: CupertinoButton(
                                    padding: EdgeInsets.zero,
                                    borderRadius:
                                        BorderRadius.circular(AppRadius.pill),
                                    color: appState.signedToday
                                        ? AppColors.success
                                            .withValues(alpha: 0.16)
                                        : AppColors.actionPressed,
                                    onPressed: appState.signedToday
                                        ? null
                                        : _handleSignIn,
                                    child: Text(
                                      appState.signedToday
                                          ? '今日已签到 ✓'
                                          : '每日签到 (+${appState.publicConfig.signInPoints}积分)',
                                      style: TextStyle(
                                        color: appState.signedToday
                                            ? AppColors.actionPressed
                                            : Colors.white,
                                        fontWeight: FontWeight.w700,
                                        fontSize: 13.5,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              SizedBox(
                                height: 44,
                                child: CupertinoButton(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 18,
                                  ),
                                  borderRadius:
                                      BorderRadius.circular(AppRadius.pill),
                                  color: AppColors.danger.withValues(alpha: 0.14),
                                  onPressed: () async {
                                    await appState.logout();
                                    if (context.mounted) {
                                      showAppToast(context, '已退出登录');
                                    }
                                  },
                                  child: const Text(
                                    '退出',
                                    style: TextStyle(
                                      color: AppColors.danger,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 13.5,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: AppSpacing.lg),
                    Padding(
                      padding: const EdgeInsets.only(left: 4, bottom: 6),
                      child: Text('我的内容', style: AppText.caption(isDark)),
                    ),
                    Container(
                      decoration: BoxDecoration(
                        color: AppColors.cardBg(isDark),
                        borderRadius: BorderRadius.circular(AppRadius.card),
                        border: Border.all(color: AppColors.cardBorder(isDark)),
                      ),
                      child: Column(
                        children: [
                          _MenuTile(
                            icon: CupertinoIcons.arrow_down_circle_fill,
                            iconColor: AppColors.primary,
                            title: '我的下载',
                            subtitle: _localCount > 0
                                ? '本地已缓存 $_localCount 个文件'
                                : '查看已下载的资料记录',
                            isDark: isDark,
                            onTap: () =>
                                _openRecords(ProfileRecordKind.downloads),
                          ),
                          _MenuDivider(isDark: isDark),
                          _MenuTile(
                            icon: CupertinoIcons.cloud_upload_fill,
                            iconColor: AppColors.success,
                            title: '我的上传',
                            subtitle: '查看上传资料的审核状态',
                            isDark: isDark,
                            onTap: () => _openRecords(ProfileRecordKind.uploads),
                          ),
                          _MenuDivider(isDark: isDark),
                          _MenuTile(
                            icon: CupertinoIcons.heart_fill,
                            iconColor: AppColors.danger,
                            title: '我的收藏',
                            subtitle: '查看点赞收藏的资料',
                            isDark: isDark,
                            onTap: () =>
                                _openRecords(ProfileRecordKind.favorites),
                          ),
                          _MenuDivider(isDark: isDark),
                          _MenuTile(
                            icon: CupertinoIcons.sparkles,
                            iconColor: AppColors.warning,
                            title: '积分明细',
                            subtitle: '查看签到、下载与上传积分变动',
                            isDark: isDark,
                            onTap: () => _openRecords(ProfileRecordKind.points),
                          ),
                        ],
                      ),
                    ),
                  ],

                  const SizedBox(height: AppSpacing.lg),
                  Padding(
                    padding: const EdgeInsets.only(left: 4, bottom: 6),
                    child: Text('应用', style: AppText.caption(isDark)),
                  ),
                  Container(
                    decoration: BoxDecoration(
                      color: AppColors.cardBg(isDark),
                      borderRadius: BorderRadius.circular(AppRadius.card),
                      border: Border.all(color: AppColors.cardBorder(isDark)),
                    ),
                    child: Column(
                      children: [
                        _MenuTile(
                          icon: CupertinoIcons.paintbrush_fill,
                          iconColor: AppColors.primary,
                          title: '外观模式',
                          subtitle: _themeLabel(appState.themeMode),
                          isDark: isDark,
                          onTap: () => _showThemePicker(appState, isDark),
                        ),
                        _MenuDivider(isDark: isDark),
                        _MenuTile(
                          icon: CupertinoIcons.arrow_down_doc_fill,
                          iconColor: AppColors.actionPressed,
                          title: '检查更新',
                          subtitle: _checkingUpdate
                              ? '正在检查最新版本...'
                              : '当前版本 v${AppConstants.appVersion}',
                          showDot: _hasUpdate,
                          isDark: isDark,
                          onTap: _checkAppUpdate,
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: AppSpacing.lg),
                  _RulesCard(config: appState.publicConfig, isDark: isDark),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MenuTile extends StatelessWidget {
  final IconData icon;
  final Color iconColor;
  final String title;
  final String subtitle;
  final bool showDot;
  final bool isDark;
  final VoidCallback onTap;

  const _MenuTile({
    required this.icon,
    required this.iconColor,
    required this.title,
    required this.subtitle,
    this.showDot = false,
    required this.isDark,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(AppRadius.card),
      child: Padding(
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.lg,
          vertical: AppSpacing.md,
        ),
        child: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                color: iconColor.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(AppRadius.chip),
              ),
              child: Icon(icon, size: 18, color: iconColor),
            ),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: AppText.headline(isDark)),
                  const SizedBox(height: 2),
                  Text(subtitle, style: AppText.caption(isDark)),
                ],
              ),
            ),
            if (showDot)
              Container(
                width: 8,
                height: 8,
                margin: const EdgeInsets.only(right: 6),
                decoration: const BoxDecoration(
                  color: AppColors.danger,
                  shape: BoxShape.circle,
                ),
              ),
            Icon(
              CupertinoIcons.chevron_right,
              size: 15,
              color: AppColors.textTertiary(isDark),
            ),
          ],
        ),
      ),
    );
  }
}

class _MenuDivider extends StatelessWidget {
  final bool isDark;

  const _MenuDivider({required this.isDark});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 62, right: 16),
      child: Divider(
        height: 1,
        color: AppColors.textSecondary(isDark).withValues(alpha: 0.12),
      ),
    );
  }
}

class _RulesCard extends StatelessWidget {
  final PublicConfig config;
  final bool isDark;

  const _RulesCard({required this.config, required this.isDark});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.cardBg(isDark),
        borderRadius: BorderRadius.circular(AppRadius.card),
        border: Border.all(color: AppColors.cardBorder(isDark)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('平台积分规则', style: AppText.headline(isDark)),
          const SizedBox(height: AppSpacing.sm),
          _ruleRow('每日签到奖励', '+${config.signInPoints} 积分', isDark),
          _ruleRow('上传资料通过审核', '+${config.uploadReward} 积分', isDark),
          _ruleRow(
            '下载资料消耗',
            config.freeDownload ? '当前限时免费' : '-${config.downloadCost} 积分',
            isDark,
          ),
          _ruleRow('资料被他人下载奖励', '+${config.downloadReward} 积分', isDark),
        ],
      ),
    );
  }

  Widget _ruleRow(String left, String right, bool isDark) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Text(left, style: AppText.caption(isDark)),
          const Spacer(),
          Text(
            right,
            style: AppText.caption(
              isDark,
              color: AppColors.primaryText(isDark),
              weight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}
