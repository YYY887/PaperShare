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

  @override
  Widget build(BuildContext context) {
    final isDark = AppStateScope.of(context).isDark;
    final topPad = MediaQuery.paddingOf(context).top + 54;
    final bottomPad = MediaQuery.paddingOf(context).bottom + 24;

    return GlassScaffold(
      background: GlassBackdrop(isDark: isDark),
      backgroundColor:
          isDark ? const Color(0xFF1E1F24) : const Color(0xFFEEF4FF),
      settings: AppColors.glassSettings(isDark),
      statusBarStyle:
          isDark ? GlassStatusBarStyle.light : GlassStatusBarStyle.dark,
      appBar: GlassAppBar(
        leading: GlassIconButton(
          size: 36,
          shape: GlassIconButtonShape.circle,
          icon: Icon(
            CupertinoIcons.back,
            color: AppColors.textPrimary(isDark),
            size: 18,
          ),
          onPressed: () => Navigator.pop(context),
        ),
        title: Text(
          _title,
          style: TextStyle(
            color: AppColors.textPrimary(isDark),
            fontWeight: FontWeight.w700,
            fontSize: 15.5,
          ),
        ),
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
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              _error!,
              style: TextStyle(color: AppColors.textSecondary(isDark)),
            ),
            const SizedBox(height: 12),
            CupertinoButton.filled(
              onPressed: _loadData,
              child: const Text('重试'),
            ),
          ],
        ),
      );
    }

    if (widget.kind == ProfileRecordKind.downloads) {
      if (_localDownloads.isEmpty && _downloads.isEmpty) {
        return _EmptyState(text: '暂无下载记录', isDark: isDark);
      }
      return ListView(
        padding: EdgeInsets.fromLTRB(16, topPad + 6, 16, bottomPad),
        children: [
          if (_localDownloads.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                '本地已下载文件 (${_localDownloads.length})',
                style: TextStyle(
                  color: AppColors.textPrimary(isDark),
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            ..._localDownloads.map(
              (entry) => _LocalDownloadCard(
                entry: entry,
                isDark: isDark,
                onOpen: () => _openLocalFile(entry),
                onExport: () => _exportLocalFile(entry),
                onDelete: () => _deleteLocalFile(entry),
              ),
            ),
            const SizedBox(height: 12),
          ],
          if (_downloads.isNotEmpty) ...[
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                '云端下载记录',
                style: TextStyle(
                  color: AppColors.textSecondary(isDark),
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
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
        return _EmptyState(text: '暂无积分明细', isDark: isDark);
      }
      return ListView.builder(
        padding: EdgeInsets.fromLTRB(16, topPad + 6, 16, bottomPad),
        itemCount: _points.length,
        itemBuilder: (_, i) {
          final r = _points[i];
          final sign = r.points >= 0 ? '+' : '';
          return _RecordCard(
            title: r.description,
            subtitle:
                '余额 ${r.balance} · ${Formatters.relativeDate(r.createdAt)}',
            trailing: '$sign${r.points}',
            trailingColor: r.points >= 0 ? AppColors.emerald : AppColors.rose,
            isDark: isDark,
          );
        },
      );
    }

    if (_files.isEmpty) {
      return _EmptyState(
        text: widget.kind == ProfileRecordKind.uploads
            ? '暂无上传资料'
            : '暂无收藏资料',
        isDark: isDark,
      );
    }

    return ListView.builder(
      padding: EdgeInsets.fromLTRB(16, topPad + 6, 16, bottomPad),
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
                ? AppColors.emerald
                : (f.status == 'rejected' ? AppColors.rose : AppColors.amber))
            : AppColors.accent;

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
  final VoidCallback onExport;
  final VoidCallback onDelete;

  const _LocalDownloadCard({
    required this.entry,
    required this.isDark,
    required this.onOpen,
    required this.onExport,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.cardBg(isDark),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.cardBorder(isDark)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GestureDetector(
            onTap: onOpen,
            child: Row(
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: AppColors.accent.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Icon(
                    CupertinoIcons.doc_text_fill,
                    size: 18,
                    color: AppColors.accent,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        entry.fileName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: AppColors.textPrimary(isDark),
                          fontWeight: FontWeight.w600,
                          fontSize: 13.5,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        '${Formatters.fileSize(entry.fileSize)} · ${Formatters.relativeDate(entry.downloadedAt)}',
                        style: TextStyle(
                          color: AppColors.textSecondary(isDark),
                          fontSize: 11.5,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _ActionPill(
                  icon: CupertinoIcons.eye,
                  label: '预览打开',
                  color: AppColors.accent,
                  onTap: onOpen,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _ActionPill(
                  icon: CupertinoIcons.share,
                  label: '导出到本地',
                  color: AppColors.emerald,
                  onTap: onExport,
                ),
              ),
              const SizedBox(width: 8),
              _ActionPill(
                icon: CupertinoIcons.trash,
                label: '删除',
                color: AppColors.rose,
                onTap: onDelete,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _ActionPill extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  const _ActionPill({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.13),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 13.5, color: color),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                color: color,
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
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
        borderRadius: BorderRadius.circular(18),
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
                  style: TextStyle(
                    color: AppColors.textPrimary(isDark),
                    fontWeight: FontWeight.w600,
                    fontSize: 13.5,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  subtitle,
                  style: TextStyle(
                    color: AppColors.textSecondary(isDark),
                    fontSize: 11.5,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          Text(
            trailing,
            style: TextStyle(
              color: trailingColor ?? AppColors.accent,
              fontWeight: FontWeight.w700,
              fontSize: 12.5,
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  final String text;
  final bool isDark;

  const _EmptyState({required this.text, required this.isDark});

  @override
  Widget build(BuildContext context) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      children: [
        const SizedBox(height: 180),
        Center(
          child: Text(
            text,
            style: TextStyle(
              color: AppColors.textSecondary(isDark),
              fontSize: 13.5,
            ),
          ),
        ),
      ],
    );
  }
}
