import 'dart:io';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import '../core/api_client.dart';
import '../core/constants.dart';
import '../core/formatters.dart';
import '../core/local_downloads.dart';
import '../models/file_item.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';
import '../widgets/user_avatar.dart';
import 'login_screen.dart';

class FileDetailScreen extends StatefulWidget {
  final FileItem initialFile;

  const FileDetailScreen({super.key, required this.initialFile});

  @override
  State<FileDetailScreen> createState() => _FileDetailScreenState();
}

class _FileDetailScreenState extends State<FileDetailScreen> {
  late FileItem _file;
  bool _liking = false;
  bool _downloading = false;
  String _downloadStage = '';
  double _downloadProgress = 0;
  int _receivedBytes = 0;
  bool _descExpanded = false;
  LocalDownloadEntry? _localEntry;

  @override
  void initState() {
    super.initState();
    _file = widget.initialFile;
    _fetchDetail();
    _checkLocalFile();
  }

  Future<void> _checkLocalFile() async {
    final entry = await LocalDownloads.findByFileId(_file.id);
    if (mounted) {
      setState(() => _localEntry = entry);
    }
  }

  Future<void> _fetchDetail() async {
    try {
      final resp = await ApiClient.instance.dio.get('/files/${_file.id}');
      if (resp.data is Map<String, dynamic> && mounted) {
        setState(() {
          _file = FileItem.fromJson(resp.data as Map<String, dynamic>);
        });
      }
    } catch (_) {}
  }

  Future<bool> _ensureLoggedIn() async {
    final appState = AppStateScope.of(context);
    if (appState.isLoggedIn) return true;

    final result = await Navigator.of(context).push<bool>(
      CupertinoPageRoute(
        fullscreenDialog: true,
        builder: (_) => const LoginScreen(promptMessage: '登录后即可下载资料与点赞收藏'),
      ),
    );
    return result == true && appState.isLoggedIn;
  }

  Future<void> _handleLike() async {
    if (_liking) return;
    if (!await _ensureLoggedIn()) return;
    if (!mounted) return;

    setState(() => _liking = true);
    try {
      final appState = AppStateScope.of(context);
      final res = await appState.toggleLike(_file.id);
      if (mounted) {
        setState(() {
          _file = _file.copyWith(likeCount: res.likeCount);
        });
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _liking = false);
    }
  }

  Future<void> _handleDownload() async {
    if (_downloading) return;

    // If already downloaded locally, open immediately!
    if (_localEntry != null && File(_localEntry!.localPath).existsSync()) {
      final res = await OpenFilex.open(_localEntry!.localPath);
      if (res.type != ResultType.done && mounted) {
        showAppToast(context, '请到「我的下载」中导出或用其他应用打开', isError: true);
      }
      return;
    }

    if (!await _ensureLoggedIn()) return;
    if (!mounted) return;

    final appState = AppStateScope.of(context);
    final cost = appState.publicConfig.freeDownload
        ? 0
        : appState.publicConfig.downloadCost;

    if (cost > 0) {
      final confirmed = await showCupertinoDialog<bool>(
        context: context,
        builder: (ctx) => CupertinoAlertDialog(
          title: const Text('确认下载资料'),
          content: Text(
            '首次下载该资料将消耗 $cost 积分（已下载过的资料免费重复下载）。\n当前可用积分：${appState.user?.points ?? 0}',
          ),
          actions: [
            CupertinoDialogAction(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('取消'),
            ),
            CupertinoDialogAction(
              isDefaultAction: true,
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('立即下载'),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
    }

    setState(() {
      _downloading = true;
      _downloadStage = '获取下载链接...';
      _downloadProgress = 0;
      _receivedBytes = 0;
    });

    try {
      final resp =
          await ApiClient.instance.dio.get('/files/${_file.id}/download');
      final data = resp.data as Map<String, dynamic>;
      final downloadUrl = data['download_url']?.toString() ?? '';
      final remainingPoints = (data['remaining_points'] as num?)?.toInt();
      final isNew = data['is_new_download'] as bool? ?? false;

      if (remainingPoints != null) {
        appState.updatePoints(remainingPoints);
      }
      if (isNew && mounted) {
        setState(() {
          _file = _file.copyWith(downloadCount: _file.downloadCount + 1);
        });
      }

      if (downloadUrl.isEmpty) {
        throw Exception('未获取到下载链接');
      }

      if (mounted) {
        setState(() => _downloadStage = '正在连接下载...');
      }

      final resolvedUrl = AppConstants.resolveUrl(downloadUrl);
      final docsDir = await getApplicationDocumentsDirectory();
      final dlDir =
          Directory('${docsDir.path}${Platform.pathSeparator}downloads');
      if (!dlDir.existsSync()) {
        dlDir.createSync(recursive: true);
      }
      final safeName = _file.name.replaceAll(RegExp(r'[\\/:*?"<>|]'), '_');
      final ext = _file.extensionLabel.toLowerCase();
      final fileName =
          safeName.toLowerCase().endsWith('.$ext') ? safeName : '$safeName.$ext';
      final savePath = '${dlDir.path}${Platform.pathSeparator}$fileName';

      final dlDio = Dio(
        BaseOptions(
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 90),
          headers: {'User-Agent': 'PaperShare-App/1.0'},
        ),
      );
      await dlDio.downloadUri(
        Uri.parse(resolvedUrl),
        savePath,
        onReceiveProgress: (received, total) {
          if (!mounted) return;
          setState(() {
            _receivedBytes = received;
            if (total > 0) {
              _downloadProgress = received / total;
              _downloadStage = '下载中 ${(_downloadProgress * 100).toInt()}%';
            } else {
              _downloadStage = '下载中 ${(received / 1024).toInt()} KB';
            }
          });
        },
      );

      final savedSize = File(savePath).existsSync()
          ? File(savePath).lengthSync()
          : _file.fileSize;
      final entry = LocalDownloadEntry(
        fileId: _file.id,
        fileName: fileName,
        localPath: savePath,
        fileSize: savedSize,
        downloadedAt: DateTime.now(),
      );
      await LocalDownloads.save(entry);
      if (mounted) {
        setState(() => _localEntry = entry);
        showAppToast(context, '下载完成，已保存至「我的下载」');
        final openRes = await OpenFilex.open(savePath);
        if (openRes.type != ResultType.done && mounted) {
          showAppToast(context, '已保存至「我的下载」，可前往导出或用其他应用打开');
        }
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _downloading = false);
    }
  }

  Future<void> _exportLocalFile() async {
    if (_localEntry == null) return;
    try {
      final f = File(_localEntry!.localPath);
      if (!f.existsSync()) return;
      final bytes = await f.readAsBytes();
      final ext = _localEntry!.fileName.split('.').last.toLowerCase();
      final mime = ext == 'pdf'
          ? 'application/pdf'
          : (ext == 'docx'
              ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              : 'application/msword');
      final savedUri = await FilePicker.saveFile(
        dialogTitle: '导出到本地文件夹',
        fileName: _localEntry!.fileName,
        bytes: bytes,
        mimeType: mime,
      );
      if (savedUri != null && mounted) {
        showAppToast(context, '已导出到本地');
      }
    } catch (e) {
      if (mounted) showAppToast(context, '导出失败: $e', isError: true);
    }
  }

  void _openCoverPreview() {
    Navigator.of(context).push(
      CupertinoPageRoute(
        fullscreenDialog: true,
        builder: (_) => Scaffold(
          backgroundColor: Colors.black,
          appBar: AppBar(
            backgroundColor: Colors.black,
            foregroundColor: Colors.white,
            title: Text(
              _file.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 14),
            ),
          ),
          body: Center(
            child: InteractiveViewer(
              minScale: 0.8,
              maxScale: 4.0,
              child: CachedNetworkImage(
                imageUrl: AppConstants.fileCoverUrl(_file.id),
                fit: BoxFit.contain,
                placeholder: (_, _) =>
                    const CupertinoActivityIndicator(color: Colors.white),
                errorWidget: (_, _, _) => const Text(
                  '暂无首页预览图',
                  style: TextStyle(color: Colors.white70),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final isDark = appState.isDark;
    final isLiked = appState.likedIds.contains(_file.id);
    final topPad = MediaQuery.paddingOf(context).top + 54;
    final bottomPad = MediaQuery.paddingOf(context).bottom + 24;
    final screenWidth = MediaQuery.sizeOf(context).width;
    final previewHeight = screenWidth >= 600 ? 440.0 : 340.0;

    return GlassScaffold(
      background: GlassBackdrop(isDark: isDark),
      backgroundColor: AppColors.scaffoldBg(isDark),
      settings: AppColors.glassSettings(isDark),
      statusBarStyle:
          isDark ? GlassStatusBarStyle.light : GlassStatusBarStyle.dark,
      appBar: GlassAppBar(
        leading: Semantics(
          label: '返回',
          child: GlassIconButton(
            size: 36,
            shape: GlassIconButtonShape.circle,
            icon: Icon(
              CupertinoIcons.back,
              color: AppColors.textPrimary(isDark),
              size: 18,
            ),
            onPressed: () => Navigator.pop(context),
          ),
        ),
        title: Text(
          '资料详情',
          style: AppText.headline(isDark),
        ),
      ),
      // Bottom fixed bar with 3 items: 分享者头像 + 下载按钮 + 爱心
      bottomBar: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
          child: Center(
            heightFactor: 1.0,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: Row(
                children: [
                  // 1. 分享者头像 + 昵称
                  GlassButton.custom(
                    onTap: () => showAppToast(
                      context,
                      '分享者：${_file.uploaderName}',
                    ),
                    useOwnLayer: true,
                    settings: AppColors.glassSettings(isDark),
                    height: 48,
                    shape: const LiquidRoundedSuperellipse(borderRadius: 24),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          UserAvatar(
                            avatar: _file.uploaderAvatar,
                            username: _file.uploaderName,
                            size: 28,
                          ),
                          const SizedBox(width: 6),
                          ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 72),
                            child: Text(
                              _file.uploaderName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: AppColors.textPrimary(isDark),
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                decoration: TextDecoration.none,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),

                  // 2. 下载按钮（液态波浪光效进度动画）
                  Expanded(
                    child: _AnimatedDownloadButton(
                      downloading: _downloading,
                      isDownloaded: _localEntry != null,
                      progress: _downloadProgress,
                      receivedBytes: _receivedBytes,
                      stageText: _downloadStage,
                      idleLabel: appState.isLoggedIn
                          ? (appState.publicConfig.freeDownload
                              ? '免费下载'
                              : '下载 (${appState.publicConfig.downloadCost}积分)')
                          : '登录后下载',
                      isDark: isDark,
                      onTap: _handleDownload,
                    ),
                  ),
                  const SizedBox(width: 10),

                  // 2b. 已下载时额外提供导出按钮 (DESIGN.md §6.3)
                  if (_localEntry != null && !_downloading) ...[
                    Semantics(
                      label: '导出到本地',
                      child: GlassIconButton(
                        size: 48,
                        shape: GlassIconButtonShape.circle,
                        useOwnLayer: true,
                        settings: AppColors.glassSettings(isDark),
                        icon: Icon(
                          CupertinoIcons.share,
                          color: AppColors.primaryText(isDark),
                          size: 18,
                        ),
                        onPressed: _exportLocalFile,
                      ),
                    ),
                    const SizedBox(width: 10),
                  ],

                  // 3. 爱心点赞按钮
                  Semantics(
                    label: '点赞收藏',
                    child: GlassButton.custom(
                    onTap: _handleLike,
                    useOwnLayer: true,
                    settings: AppColors.glassSettings(isDark),
                    width: 48,
                    height: 48,
                    shape: const LiquidOval(),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          isLiked
                              ? CupertinoIcons.heart_fill
                              : CupertinoIcons.heart,
                          color: isLiked
                              ? AppColors.rose
                              : AppColors.textPrimary(isDark),
                          size: 17,
                        ),
                        Text(
                          '${_file.likeCount}',
                          style: TextStyle(
                            color: AppColors.textPrimary(isDark),
                            fontWeight: FontWeight.w700,
                            fontSize: 9.5,
                            decoration: TextDecoration.none,
                          ),
                        ),
                      ],
                    ),
                  ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
      body: CustomScrollView(
        physics: const BouncingScrollPhysics(),
        slivers: [
          SliverPadding(
            padding: EdgeInsets.fromLTRB(16, topPad, 16, bottomPad + 78),
            sliver: SliverToBoxAdapter(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 680),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // 1. 介绍在上面
                      Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: AppColors.cardBg(isDark),
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: AppColors.cardBorder(isDark)),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: [
                                _TagBadge(
                                  label: _file.extensionLabel,
                                  color: AppColors.rose,
                                ),
                                if (_file.category != null &&
                                    _file.category!.isNotEmpty)
                                  _TagBadge(
                                    label: _file.category!,
                                    color: AppColors.accent,
                                  ),
                                if (_file.reviewedByAi)
                                  const _TagBadge(
                                    label: 'AI 已核验',
                                    color: AppColors.emerald,
                                  ),
                              ],
                            ),
                            const SizedBox(height: 10),
                            Text(
                              _file.name,
                              style: AppText.title(isDark),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              '${Formatters.fileSize(_file.fileSize)} · 下载 ${_file.downloadCount} · 点赞 ${_file.likeCount}',
                              style: AppText.caption(isDark),
                            ),
                            if (_file.description != null &&
                                _file.description!.trim().isNotEmpty) ...[
                              const SizedBox(height: 12),
                              Divider(
                                height: 1,
                                color: AppColors.textSecondary(isDark)
                                    .withValues(alpha: 0.15),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                '资料简介',
                                style: AppText.caption(
                                  isDark,
                                  color: AppColors.textPrimary(isDark),
                                  weight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(height: 5),
                              Text(
                                _file.description!.trim(),
                                maxLines: _descExpanded ? null : 3,
                                overflow: _descExpanded
                                    ? TextOverflow.visible
                                    : TextOverflow.ellipsis,
                                style: AppText.body(
                                  isDark,
                                  color: AppColors.textSecondary(isDark),
                                ),
                              ),
                              if (_file.description!.trim().length > 60)
                                GestureDetector(
                                  onTap: () => setState(
                                    () => _descExpanded = !_descExpanded,
                                  ),
                                  child: Padding(
                                    padding: const EdgeInsets.only(top: 4),
                                    child: Text(
                                      _descExpanded ? '收起' : '展开全文',
                                      style: AppText.caption(
                                        isDark,
                                        color: AppColors.primaryText(isDark),
                                        weight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ),
                            ],
                          ],
                        ),
                      ),

                      const SizedBox(height: 14),

                      // 2. 中间是试卷预览大图
                      GestureDetector(
                        onTap: _openCoverPreview,
                        child: Container(
                          height: previewHeight,
                          decoration: BoxDecoration(
                            color: AppColors.paperSurface(isDark),
                            borderRadius: BorderRadius.circular(AppRadius.card),
                            border: Border.all(
                              color: AppColors.cardBorder(isDark),
                            ),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(
                                  alpha: isDark ? 0.18 : 0.06,
                                ),
                                blurRadius: 20,
                                offset: const Offset(0, 8),
                              ),
                            ],
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              Padding(
                                padding: const EdgeInsets.all(8),
                                child: CachedNetworkImage(
                                  imageUrl: AppConstants.fileCoverUrl(_file.id),
                                  fit: BoxFit.contain,
                                  placeholder: (_, _) => const Center(
                                    child: CupertinoActivityIndicator(),
                                  ),
                                  errorWidget: (_, _, _) => Center(
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Icon(
                                          CupertinoIcons.doc_text_fill,
                                          size: 48,
                                          color: AppColors.accent
                                              .withValues(alpha: 0.7),
                                        ),
                                        const SizedBox(height: 8),
                                        Text(
                                          '暂无首页预览图',
                                          style: TextStyle(
                                            color:
                                                AppColors.textSecondary(isDark),
                                            fontSize: 12.5,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              Positioned(
                                right: 12,
                                bottom: 12,
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 5,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors.black.withValues(alpha: 0.60),
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: const Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        CupertinoIcons.fullscreen,
                                        color: Colors.white,
                                        size: 12,
                                      ),
                                      SizedBox(width: 4),
                                      Text(
                                        '点击查看大图',
                                        style: TextStyle(
                                          color: Colors.white,
                                          fontSize: 11,
                                          fontWeight: FontWeight.w500,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AnimatedDownloadButton extends StatefulWidget {
  final bool downloading;
  final bool isDownloaded;
  final double progress;
  final int receivedBytes;
  final String stageText;
  final String idleLabel;
  final bool isDark;
  final VoidCallback onTap;

  const _AnimatedDownloadButton({
    required this.downloading,
    required this.isDownloaded,
    required this.progress,
    required this.receivedBytes,
    required this.stageText,
    required this.idleLabel,
    required this.isDark,
    required this.onTap,
  });

  @override
  State<_AnimatedDownloadButton> createState() =>
      _AnimatedDownloadButtonState();
}

class _AnimatedDownloadButtonState extends State<_AnimatedDownloadButton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _waveCtrl;

  @override
  void initState() {
    super.initState();
    _waveCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1600),
    );
    if (widget.downloading) {
      _waveCtrl.repeat();
    }
  }

  @override
  void didUpdateWidget(covariant _AnimatedDownloadButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.downloading && !_waveCtrl.isAnimating) {
      _waveCtrl.repeat();
    } else if (!widget.downloading && _waveCtrl.isAnimating) {
      _waveCtrl.stop();
    }
  }

  @override
  void dispose() {
    _waveCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final targetFraction = widget.progress > 0
        ? widget.progress.clamp(0.06, 1.0)
        : (widget.receivedBytes > 0 ? 0.35 : 0.12);

    return Container(
      height: 48,
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.92),
        borderRadius: BorderRadius.circular(24),
        border: Border.all(
          color: (widget.downloading || widget.isDownloaded)
              ? AppColors.emerald.withValues(alpha: 0.48)
              : const Color(0xFFD1D5DB),
          width: 1.2,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(24),
        child: Stack(
          fit: StackFit.expand,
          children: [
            GlassButton.custom(
              onTap: widget.onTap,
              useOwnLayer: true,
              settings: AppColors.glassSettings(widget.isDark),
              height: 48,
              shape: const LiquidRoundedSuperellipse(borderRadius: 24),
              child: const SizedBox.expand(),
            ),
            if (widget.downloading)
              IgnorePointer(
                child: AnimatedBuilder(
                  animation: _waveCtrl,
                  builder: (context, _) {
                    return CustomPaint(
                      painter: _LiquidProgressPainter(
                        progress: targetFraction,
                        shimmerPos: _waveCtrl.value,
                        isDark: widget.isDark,
                      ),
                    );
                  },
                ),
              ),
            IgnorePointer(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (widget.downloading) ...[
                      SizedBox(
                        width: 17,
                        height: 17,
                        child: Stack(
                          alignment: Alignment.center,
                          children: [
                            CircularProgressIndicator(
                              value:
                                  widget.progress > 0 ? widget.progress : null,
                              strokeWidth: 2.0,
                              color: widget.isDark
                                  ? const Color(0xFF6EE7B7)
                                  : const Color(0xFF059669),
                              backgroundColor: (widget.isDark
                                      ? const Color(0xFF6EE7B7)
                                      : const Color(0xFF059669))
                                  .withValues(alpha: 0.22),
                            ),
                            Icon(
                              CupertinoIcons.arrow_down,
                              size: 9.5,
                              color: widget.isDark
                                  ? const Color(0xFF6EE7B7)
                                  : const Color(0xFF059669),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          widget.stageText.isNotEmpty
                              ? widget.stageText
                              : '下载中...',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: AppColors.textPrimary(widget.isDark),
                            fontWeight: FontWeight.w700,
                            fontSize: 13,
                            decoration: TextDecoration.none,
                          ),
                        ),
                      ),
                    ] else if (widget.isDownloaded) ...[
                      const Icon(
                        CupertinoIcons.checkmark_circle_fill,
                        color: AppColors.emerald,
                        size: 18,
                      ),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          '已下载 · 点击打开',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: AppColors.textPrimary(widget.isDark),
                            fontWeight: FontWeight.w600,
                            fontSize: 13,
                            decoration: TextDecoration.none,
                          ),
                        ),
                      ),
                    ] else ...[
                      const Icon(
                        CupertinoIcons.arrow_down_circle_fill,
                        color: AppColors.accent,
                        size: 18,
                      ),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          widget.idleLabel,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            color: AppColors.textPrimary(widget.isDark),
                            fontWeight: FontWeight.w600,
                            fontSize: 13,
                            decoration: TextDecoration.none,
                          ),
                        ),
                      ),
                    ],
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

class _LiquidProgressPainter extends CustomPainter {
  final double progress;
  final double shimmerPos;
  final bool isDark;

  const _LiquidProgressPainter({
    required this.progress,
    required this.shimmerPos,
    required this.isDark,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final fillWidth = (size.width * progress).clamp(0.0, size.width);
    final fillRect = Rect.fromLTWH(0, 0, fillWidth, size.height);

    final baseAlpha = isDark ? 0.45 : 0.72;
    final gradientPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment.centerLeft,
        end: Alignment.centerRight,
        colors: [
          const Color(0xFF86EFAC).withValues(alpha: baseAlpha),
          const Color(0xFF6EE7B7).withValues(alpha: baseAlpha + 0.06),
          const Color(0xFFA7F3D0).withValues(alpha: baseAlpha + 0.12),
        ],
      ).createShader(Rect.fromLTWH(0, 0, size.width, size.height));

    canvas.drawRect(fillRect, gradientPaint);

    // Glossy shimmer sweep inside the filled area
    canvas.save();
    canvas.clipRect(fillRect);
    final sweepCenter = -0.3 + shimmerPos * 1.6;
    final shimmerPaint = Paint()
      ..shader = LinearGradient(
        begin: Alignment(sweepCenter - 0.25, -0.4),
        end: Alignment(sweepCenter + 0.25, 0.4),
        colors: [
          Colors.white.withValues(alpha: 0.0),
          Colors.white.withValues(alpha: 0.32),
          Colors.white.withValues(alpha: 0.0),
        ],
      ).createShader(Rect.fromLTWH(0, 0, size.width, size.height));
    canvas.drawRect(fillRect, shimmerPaint);
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _LiquidProgressPainter oldDelegate) {
    return oldDelegate.progress != progress ||
        oldDelegate.shimmerPos != shimmerPos ||
        oldDelegate.isDark != isDark;
  }
}

class _TagBadge extends StatelessWidget {
  final String label;
  final Color color;

  const _TagBadge({required this.label, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2.5),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: color,
          fontSize: 10.5,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}
