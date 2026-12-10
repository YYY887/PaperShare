import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';
import 'package:open_filex/open_filex.dart';
import '../core/api_client.dart';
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
  List<DownloadRecordItem> _downloads = [];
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
          final resp = await ApiClient.instance.dio.get('/files/downloads');
          if (resp.data is List && mounted) {
            _downloads = (resp.data as List)
                .whereType<Map<String, dynamic>>()
                .map(DownloadRecordItem.fromJson)
                .toList();
          }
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
      if (_localDownloads.isEmpty && _downloads.isEmpty) {
        return ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            SizedBox(
              height: 420,
              child: StateView.empty(isDark: isDark, message: '暂无下载记录'),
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
          if (_localDownloads.isNotEmpty) ...[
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
            const SizedBox(height: AppSpacing.sm),
            ..._localDownloads.map(
              (entry) => Dismissible(
                key: ValueKey(entry.localPath),
                direction: DismissDirection.endToStart,
                background: Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.only(right: 18),
                  alignment: Alignment.centerRight,
                  decoration: BoxDecoration(
                    color: AppColors.danger,
                    borderRadius: BorderRadius.circular(AppRadius.card),
                  ),
                  child: const Icon(
                    CupertinoIcons.trash,
                    color: Colors.white,
                  ),
                ),
                onDismissed: (_) => _deleteLocalFile(entry),
                child: _LocalDownloadCard(
                  entry: entry,
                  isDark: isDark,
                  onOpen: () => _openLocalFile(entry),
                  onMore: () => _showFileActions(entry),
                ),
              ),
            ),
            const SizedBox(height: AppSpacing.md),
          ],
          if (_downloads.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: Text('云端下载记录', style: AppText.caption(isDark)),
            ),
            ..._downloads.map(
              (d) => GestureDetector(
                onTap: () => Navigator.of(context).push(
                  CupertinoPageRoute(
                    builder: (_) => FileDetailScreen(
                      initialFile: FileItem(
                        id: d.fileId,
                        name: d.fileName,
                        fileType: d.fileType,
                        category: d.category,
                      ),
                    ),
                  ),
                ),
                child: _RecordCard(
                  title: d.fileName,
                  subtitle:
                      '${d.category ?? '未分类'} · ${Formatters.relativeDate(d.createdAt)}',
                  trailing: d.pointsCost > 0 ? '-${d.pointsCost} 积分' : '免费',
                  isDark: isDark,
                ),
              ),
            ),
          ],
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

class _LocalDownloadCard extends StatelessWidget {
  final LocalDownloadEntry entry;
  final bool isDark;
  final VoidCallback onOpen;
  final VoidCallback onMore;

  const _LocalDownloadCard({
    required this.entry,
    required this.isDark,
    required this.onOpen,
    required this.onMore,
  });

  @override
  Widget build(BuildContext context) {
    final isPdf = entry.fileName.toLowerCase().endsWith('.pdf');
    final formatColor = isPdf ? AppColors.danger : AppColors.primary;

    return GestureDetector(
      onTap: onOpen,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: AppSpacing.md,
        ),
        decoration: BoxDecoration(
          color: AppColors.cardBg(isDark),
          borderRadius: BorderRadius.circular(AppRadius.card),
          border: Border.all(color: AppColors.cardBorder(isDark)),
        ),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: formatColor.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(AppRadius.input),
              ),
              child: Icon(
                CupertinoIcons.doc_text_fill,
                size: 19,
                color: formatColor,
              ),
            ),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    entry.fileName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.headline(isDark),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    '${Formatters.fileSize(entry.fileSize)} · ${Formatters.relativeDate(entry.downloadedAt)}',
                    style: AppText.caption(isDark),
                  ),
                ],
              ),
            ),
            Semantics(
              label: '更多操作',
              child: CupertinoButton(
                padding: const EdgeInsets.all(8),
                onPressed: onMore,
                child: Icon(
                  CupertinoIcons.ellipsis,
                  size: 18,
                  color: AppColors.textSecondary(isDark),
                ),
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
