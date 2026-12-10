import 'package:cached_network_image/cached_network_image.dart';
import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/file_item.dart';
import 'constants.dart';

class CoverCache {
  static final Map<int, int> _versions = {};
  static final Dio _headDio = Dio(
    BaseOptions(
      connectTimeout: const Duration(seconds: 4),
      receiveTimeout: const Duration(seconds: 4),
      followRedirects: true,
      validateStatus: (s) => s != null && s < 500,
    ),
  );

  static String cacheKeyFor(int fileId) {
    final ver = _versions[fileId] ?? 0;
    return 'cover_${fileId}_v$ver';
  }

  /// Evict and bump cache version for a specific fileId.
  static Future<void> invalidate(int fileId) async {
    final url = AppConstants.fileCoverUrl(fileId);
    final oldKey = cacheKeyFor(fileId);
    await CachedNetworkImage.evictFromCache(url, cacheKey: oldKey);
    await CachedNetworkImage.evictFromCache(url);
    _versions[fileId] = (_versions[fileId] ?? 0) + 1;
  }

  /// Compare new items against previous items and revalidate cover headers on pull-to-refresh.
  /// Keeps unchanged cached covers intact and actively evicts+updates changed ones.
  static Future<bool> refreshChangedCovers(
    List<FileItem> newItems,
    List<FileItem> previousItems,
  ) async {
    bool anyChanged = false;
    final prevById = {for (final f in previousItems) f.id: f};
    final prefs = await SharedPreferences.getInstance();

    final toCheck = <FileItem>[];
    for (final item in newItems.take(30)) {
      final prev = prevById[item.id];
      if (prev != null &&
          (prev.coverUrl != item.coverUrl ||
              prev.fileSize != item.fileSize ||
              prev.name != item.name)) {
        await invalidate(item.id);
        anyChanged = true;
      } else {
        toCheck.add(item);
      }
    }

    // Revalidate in small concurrent batches via HEAD (respecting must-revalidate)
    const batchSize = 4;
    for (int i = 0; i < toCheck.length; i += batchSize) {
      final batch = toCheck.sublist(
        i,
        (i + batchSize) > toCheck.length ? toCheck.length : i + batchSize,
      );
      final results = await Future.wait(
        batch.map((item) => _checkSingleCover(item.id, prefs)),
      );
      if (results.any((changed) => changed)) {
        anyChanged = true;
      }
    }

    return anyChanged;
  }

  static Future<bool> _checkSingleCover(
    int fileId,
    SharedPreferences prefs,
  ) async {
    try {
      final url = AppConstants.fileCoverUrl(fileId);
      final resp = await _headDio.head<void>(url);
      if (resp.statusCode != 200) return false;

      final etag = resp.headers.value('etag') ?? '';
      final lastMod = resp.headers.value('last-modified') ?? '';
      final len = resp.headers.value('content-length') ?? '';
      final sig = '$etag|$lastMod|$len';
      if (sig == '||') return false;

      final prefKey = 'cover_sig_$fileId';
      final prevSig = prefs.getString(prefKey);
      if (prevSig == null) {
        await prefs.setString(prefKey, sig);
        return false;
      }
      if (prevSig != sig) {
        await prefs.setString(prefKey, sig);
        await invalidate(fileId);
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }
}
