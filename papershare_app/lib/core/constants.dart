class AppConstants {
  static const String appVersion = String.fromEnvironment(
    'APP_VERSION',
    defaultValue: '1.0.0',
  );
  static const String appBuildNumber = String.fromEnvironment(
    'APP_BUILD_NUMBER',
    defaultValue: '1',
  );
  static const String updateProxyBaseUrl = 'https://dowload.qianqiu.dev';
  static const String githubReleasesApi = '$updateProxyBaseUrl/releases';
  static const String githubReleasesFallbackApi =
      'https://api.github.com/repos/YYY887/PaperShare/releases';
  static const String baseUrl = 'https://share.qianqiu.dev/api';
  static const String webBaseUrl = 'https://share.qianqiu.dev';
  static const int pageSize = 15;

  static String fileCoverUrl(int fileId) => '$baseUrl/files/$fileId/cover';

  static String filePreviewPdfUrl(int fileId) => '$baseUrl/files/$fileId/preview';

  static String resolveUrl(String? path) {
    if (path == null || path.trim().isEmpty) return '';
    final trimmed = path.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    if (trimmed.startsWith('/')) {
      return '$webBaseUrl$trimmed';
    }
    return '$webBaseUrl/$trimmed';
  }
}
