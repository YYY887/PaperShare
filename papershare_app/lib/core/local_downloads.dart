import 'dart:convert';
import 'dart:io';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

class LocalDownloadEntry {
  final int fileId;
  final String fileName;
  final String localPath;
  final int fileSize;
  final DateTime downloadedAt;

  const LocalDownloadEntry({
    required this.fileId,
    required this.fileName,
    required this.localPath,
    required this.fileSize,
    required this.downloadedAt,
  });

  factory LocalDownloadEntry.fromJson(Map<String, dynamic> json) {
    return LocalDownloadEntry(
      fileId: (json['file_id'] as num?)?.toInt() ?? 0,
      fileName: json['file_name']?.toString() ?? '未命名文件',
      localPath: json['local_path']?.toString() ?? '',
      fileSize: (json['file_size'] as num?)?.toInt() ?? 0,
      downloadedAt: DateTime.tryParse(json['downloaded_at']?.toString() ?? '') ??
          DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'file_id': fileId,
        'file_name': fileName,
        'local_path': localPath,
        'file_size': fileSize,
        'downloaded_at': downloadedAt.toIso8601String(),
      };
}

class LocalDownloads {
  static const String _key = 'local_downloads_v1';

  static Future<List<LocalDownloadEntry>> getAll() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_key);
    final entries = <LocalDownloadEntry>[];
    final knownPaths = <String>{};

    if (raw != null && raw.isNotEmpty) {
      try {
        final list = jsonDecode(raw) as List;
        for (final item in list.whereType<Map<String, dynamic>>()) {
          final e = LocalDownloadEntry.fromJson(item);
          if (e.localPath.isNotEmpty && File(e.localPath).existsSync()) {
            entries.add(e);
            knownPaths.add(e.localPath);
          }
        }
      } catch (_) {}
    }

    // Also scan the physical downloads directory so every local file is visible
    try {
      final docsDir = await getApplicationDocumentsDirectory();
      final dlDir =
          Directory('${docsDir.path}${Platform.pathSeparator}downloads');
      if (dlDir.existsSync()) {
        for (final entity in dlDir.listSync()) {
          if (entity is File && !knownPaths.contains(entity.path)) {
            final stat = entity.statSync();
            final name = entity.path.split(Platform.pathSeparator).last;
            entries.add(
              LocalDownloadEntry(
                fileId: 0,
                fileName: name,
                localPath: entity.path,
                fileSize: stat.size,
                downloadedAt: stat.modified,
              ),
            );
          }
        }
      }
    } catch (_) {}

    entries.sort((a, b) => b.downloadedAt.compareTo(a.downloadedAt));
    return entries;
  }

  static Future<LocalDownloadEntry?> findByFileId(int fileId) async {
    if (fileId <= 0) return null;
    final all = await getAll();
    for (final e in all) {
      if (e.fileId == fileId) return e;
    }
    return null;
  }

  static Future<void> save(LocalDownloadEntry entry) async {
    final all = await getAll();
    all.removeWhere(
      (e) =>
          (entry.fileId > 0 && e.fileId == entry.fileId) ||
          e.localPath == entry.localPath,
    );
    all.insert(0, entry);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _key,
      jsonEncode(all.map((e) => e.toJson()).toList()),
    );
  }

  static Future<void> remove(LocalDownloadEntry target) async {
    try {
      final f = File(target.localPath);
      if (f.existsSync()) await f.delete();
    } catch (_) {}

    final all = await getAll();
    all.removeWhere((e) => e.localPath == target.localPath);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _key,
      jsonEncode(all.map((e) => e.toJson()).toList()),
    );
  }
}
