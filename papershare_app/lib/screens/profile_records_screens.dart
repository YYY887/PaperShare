import 'dart:io';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';
import 'package:open_filex/open_filex.dart';
import '../core/api_client.dart';
import '../core/constants.dart';
import '../core/formatters.dart';
import '../core/local_downloads.dart';
import '../models/file_item.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';
import '../widgets/state_view.dart';
import 'file_detail_screen.dart';

enum ProfileRecordKind { downloads, uploads, favorites, points }

class ProfileRecordsScreen extends StatefulWidget {
  final ProfileRecordKind kind;

  const ProfileRecordsScreen({super.key, required this.kind});

  @override
  State<ProfileRecordsScreen> createState() => _ProfileRecordsScreenState();
}

class _ProfileRecordsScreenState extends State<ProfileRecordsScreen> {
  bool _loading = true;
  String? _error;

  List<LocalDownloadEntry> _localDownloads = [];
  List<FileItem> _files = [];
  List<PointRecordItem> _points = [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  String get _title {
    switch (widget.kind) {
      case ProfileRecordKind.downloads:
        return '我的下载';
      case ProfileRecordKind.uploads:
        return '我的上传';
      case ProfileRecordKind.favorites:
        return '我的收藏';
      case ProfileRecordKind.points:
        return '积分明细';
    }
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      switch (widget.kind) {
        case ProfileRecordKind.downloads:
          _localDownloads = await LocalDownloads.getAll();
          break;
        case ProfileRecordKind.uploads:
          final resp = await ApiClient.instance.dio.get('/files/my');
          if (resp.data is List && mounted) {
            _files = (resp.data as List)
                .whereType<Map<String, dynamic>>()
                .map(FileItem.fromJson)
                .toList();
          }
          break;
        case ProfileRecordKind.favorites:
          final resp = await ApiClient.instance.dio.get('/files/favorites');
          if (resp.data is List && mounted) {
            _files = (resp.data as List)
                .whereType<Map<String, dynamic>>()
                .map(FileItem.fromJson)
                .toList();
          }
          break;
        case ProfileRecordKind.points:
          final resp = await ApiClient.instance.dio.get('/points/records');
          if (resp.data is List && mounted) {
            _points = (resp.data as List)
                .whereType<Map<String, dynamic>>()
                .map(PointRecordItem.fromJson)
                .toList();
          }
          break;
      }
    } catch (e) {
      _error = ApiClient.extractErrorMessage(e);
    }

    if (mounted) setState(() => _loading = false);
  }

  Future<void> _openLocalFile(LocalDownloadEntry entry) async {
    final res = await OpenFilex.open(entry.localPath);
    if (res.type != ResultType.done && mounted) {
      showAppToast(context, '未找到可打开该文件的应用，请尝试导出到本地', isError: true);
    }
  }

  Future<void> _exportLocalFile(LocalDownloadEntry entry) async {
    try {
      final file = File(entry.localPath);
      if (!file.existsSync()) {
        if (mounted) showAppToast(context, '本地文件不存在', isError: true);
        return;
      }
      final bytes = await file.readAsBytes();
      final ext = entry.fileName.split('.').last.toLowerCase();
      final mime = ext == 'pdf'
          ? 'application/pdf'
          : (ext == 'docx'
              ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
              : 'application/msword');

      final savedUri = await FilePicker.saveFile(
        dialogTitle: '导出到本地文件夹',
        fileName: entry.fileName,
        bytes: bytes,
        mimeType: mime,
      );
      if (savedUri != null && mounted) {
        showAppToast(context, '已导出「${entry.fileName}」到本地');
      }
    } catch (e) {
      if (mounted) showAppToast(context, '导出失败: $e', isError: true);
    }
  }

  Future<void> _deleteLocalFile(LocalDownloadEntry entry) async {
    await LocalDownloads.remove(entry);
    if (mounted) {
      showAppToast(context, '已删除本地缓存');
      _loadData();
    }
  }

  Future<void> _clearAllLocalFiles() async {
    final confirm = await showCupertinoDialog<bool>(
      context: context,
      builder: (ctx) => CupertinoAlertDialog(
        title: const Text('清理本地下载缓存'),
        content: const Text('确定清空所有本地已下载文件吗？云端下载记录不受影响。'),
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
    for (final entry in List<LocalDownloadEntry>.of(_localDownloads)) {
      await LocalDownloads.remove(entry);
    }
    if (mounted) {
      showAppToast(context, '已清空本地下载缓存');
      _loadData();
    }
  }

  void _showFileActions(LocalDownloadEntry entry) {
    showCupertinoModalPopup<void>(
      context: context,
      builder: (ctx) => CupertinoActionSheet(
        title: Text(entry.fileName),
        actions: [
          CupertinoActionSheetAction(
            onPressed: () {
              Navigator.pop(ctx);
              _openLocalFile(entry);
            },
            child: const Text('预览打开'),
          ),
          CupertinoActionSheetAction(
            onPressed: () {
              Navigator.pop(ctx);
              _exportLocalFile(entry);
            },
            child: const Text('导出到本地文件夹'),
          ),
          CupertinoActionSheetAction(
            isDestructiveAction: true,
            onPressed: () {
              Navigator.pop(ctx);
              _deleteLocalFile(entry);
            },
            child: const Text('删除本地缓存'),
          ),
        ],
        cancelButton: CupertinoActionSheetAction(
          onPressed: () => Navigator.pop(ctx),
          child: const Text('取消'),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = AppStateScope.of(context).isDark;
    final topPad = MediaQuery.paddingOf(context).top + 54;
    final bottomPad = MediaQuery.paddingOf(context).bottom + 24;

    return GlassScaffold(
      background: Container(color: const Color(0xFFF6F7F9)),
      backgroundColor: const Color(0xFFF6F7F9),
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
        title: Text(_title, style: AppText.headline(isDark)),
      ),
      body: RefreshIndicator(
        onRefresh: _loadData,
        edgeOffset: topPad,
        child: _buildBody(isDark, topPad, bottomPad),
      ),
    );
  }

  Widget _buildBody(bool isDark, double topPad, double bottomPad) {
    if (_loading) {
      return const Center(child: CupertinoActivityIndicator(radius: 14));
    }
    if (_error != null && _localDownloads.isEmpty) {
      return StateView.error(
        isDark: isDark,
        message: _error!,
        onRetry: _loadData,
      );
    }

    if (widget.kind == ProfileRecordKind.downloads) {
      if (_localDownloads.isEmpty) {
        return ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            SizedBox(
              height: 420,
              child: StateView.empty(isDark: isDark, message: '暂无本地下载文件'),
            ),
          ],
        );
      }
      final totalBytes = _localDownloads.fold<int>(
        0,
        (sum, e) => sum + e.fileSize,
      );
      return ListView(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.lg,
          topPad + AppSpacing.sm,
          AppSpacing.lg,
          bottomPad,
        ),
        children: [
          Row(
            children: [
              Text(
                '共 ${_localDownloads.length} 个本地文件 · ${Formatters.fileSize(totalBytes)}',
                style: AppText.caption(isDark),
              ),
              const Spacer(),
              GestureDetector(
                onTap: _clearAllLocalFiles,
                child: Text(
                  '清理',
                  style: AppText.caption(
                    isDark,
                    color: AppColors.danger,
                    weight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            padding: EdgeInsets.zero,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              crossAxisSpacing: 12,
              mainAxisSpacing: 12,
              childAspectRatio: 0.72,
            ),
            itemCount: _localDownloads.length,
            itemBuilder: (context, index) {
              final entry = _localDownloads[index];
              return _LocalDownloadGridCard(
                entry: entry,
                isDark: isDark,
                onTap: () {
                  if (entry.fileId > 0) {
                    Navigator.of(context).push(
                      CupertinoPageRoute(
                        builder: (_) => FileDetailScreen(
                          initialFile: FileItem(
                            id: entry.fileId,
                            name: entry.fileName,
                            fileSize: entry.fileSize,
                          ),
                        ),
                      ),
                    );
                  } else {
                    _openLocalFile(entry);
                  }
                },
                onMore: () => _showFileActions(entry),
              );
            },
          ),
        ],
      );
    }

    if (widget.kind == ProfileRecordKind.points) {
      if (_points.isEmpty) {
        return ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            SizedBox(
              height: 420,
              child: StateView.empty(isDark: isDark, message: '暂无积分明细'),
            ),
          ],
        );
      }
      return ListView.builder(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.lg,
          topPad + AppSpacing.sm,
          AppSpacing.lg,
          bottomPad,
        ),
        itemCount: _points.length,
        itemBuilder: (_, i) {
          final r = _points[i];
          final sign = r.points >= 0 ? '+' : '';
          return _RecordCard(
            title: r.description,
            subtitle:
                '余额 ${r.balance} · ${Formatters.relativeDate(r.createdAt)}',
            trailing: '$sign${r.points}',
            trailingColor: r.points >= 0 ? AppColors.success : AppColors.danger,
            isDark: isDark,
          );
        },
      );
    }

    if (_files.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          SizedBox(
            height: 420,
            child: StateView.empty(
              isDark: isDark,
              message: widget.kind == ProfileRecordKind.uploads
                  ? '暂无上传资料'
                  : '暂无收藏资料',
            ),
          ),
        ],
      );
    }

    return ListView.builder(
      padding: EdgeInsets.fromLTRB(
        AppSpacing.lg,
        topPad + AppSpacing.sm,
        AppSpacing.lg,
        bottomPad,
      ),
      itemCount: _files.length,
      itemBuilder: (_, i) {
        final f = _files[i];
        final isUpload = widget.kind == ProfileRecordKind.uploads;
        final trailing = isUpload
            ? (f.status == 'approved'
                ? '已通过'
                : (f.status == 'rejected' ? '未通过' : '审核中'))
            : '查看';
        final trailingColor = isUpload
            ? (f.status == 'approved'
                ? AppColors.success
                : (f.status == 'rejected'
                    ? AppColors.danger
                    : AppColors.warning))
            : AppColors.primaryText(isDark);

        return GestureDetector(
          onTap: f.status == 'approved'
              ? () => Navigator.of(context).push(
                    CupertinoPageRoute(
                      builder: (_) => FileDetailScreen(initialFile: f),
                    ),
                  )
              : null,
          child: _RecordCard(
            title: f.name,
            subtitle: isUpload
                ? '${f.category ?? '未分类'} · 下载 ${f.downloadCount} · 点赞 ${f.likeCount}'
                : '${f.uploaderName} · ${Formatters.fileSize(f.fileSize)}',
            trailing: trailing,
            trailingColor: trailingColor,
            isDark: isDark,
          ),
        );
      },
    );
  }
}

class _LocalDownloadGridCard extends StatelessWidget {
  final LocalDownloadEntry entry;
  final bool isDark;
  final VoidCallback onTap;
  final VoidCallback onMore;

  const _LocalDownloadGridCard({
    required this.entry,
    required this.isDark,
    required this.onTap,
    required this.onMore,
  });

  @override
  Widget build(BuildContext context) {
    final ext = entry.fileName.contains('.')
        ? entry.fileName.split('.').last.toUpperCase()
        : 'FILE';

    return GestureDetector(
      onTap: onTap,
      onLongPress: onMore,
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(AppRadius.input),
          border: Border.all(color: AppColors.cardBorder(isDark), width: 1),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.03),
              blurRadius: 8,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: SizedBox(
                width: double.infinity,
                child: entry.fileId > 0
                    ? CachedNetworkImage(
                        imageUrl: AppConstants.fileCoverUrl(entry.fileId),
                        fit: BoxFit.cover,
                        alignment: Alignment.topCenter,
                        placeholder: (_, _) => _LocalFallbackCover(ext: ext),
                        errorWidget: (_, _, _) => _LocalFallbackCover(ext: ext),
                      )
                    : _LocalFallbackCover(ext: ext),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 8, 6, 9),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    entry.fileName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.headline(isDark),
                  ),
                  const SizedBox(height: 5),
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: const Color(0xFFF1F5F9),
                          borderRadius: BorderRadius.circular(AppRadius.chip),
                        ),
                        child: Text(
                          Formatters.fileSize(entry.fileSize),
                          style: AppText.micro(
                            isDark,
                            color: const Color(0xFF475569),
                          ),
                        ),
                      ),
                      const Spacer(),
                      GestureDetector(
                        onTap: onMore,
                        behavior: HitTestBehavior.opaque,
                        child: const Padding(
                          padding: EdgeInsets.symmetric(
                            horizontal: 4,
                            vertical: 2,
                          ),
                          child: Icon(
                            CupertinoIcons.ellipsis,
                            size: 16,
                            color: Color(0xFF6B7280),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LocalFallbackCover extends StatelessWidget {
  final String ext;

  const _LocalFallbackCover({required this.ext});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFFF8FAFC),
            Color(0xFFF1F5F9),
          ],
        ),
      ),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              CupertinoIcons.doc_text_fill,
              color: Color(0xFF475569),
              size: 30,
            ),
            const SizedBox(height: 4),
            Text(
              ext,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: Color(0xFF475569),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RecordCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final String trailing;
  final Color? trailingColor;
  final bool isDark;

  const _RecordCard({
    required this.title,
    required this.subtitle,
    required this.trailing,
    this.trailingColor,
    required this.isDark,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.cardBg(isDark),
        borderRadius: BorderRadius.circular(AppRadius.card),
        border: Border.all(color: AppColors.cardBorder(isDark)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: AppText.headline(isDark),
                ),
                const SizedBox(height: 4),
                Text(subtitle, style: AppText.caption(isDark)),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Text(
            trailing,
            style: AppText.caption(
              isDark,
              color: trailingColor ?? AppColors.primaryText(isDark),
              weight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}
