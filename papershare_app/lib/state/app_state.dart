import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/api_client.dart';
import '../models/file_item.dart';
import '../models/user.dart';

class AppState extends ChangeNotifier {
  UserModel? _user;
  bool _initialized = false;
  ThemeMode _themeMode = ThemeMode.system;
  bool _signedToday = false;
  Set<int> _likedIds = {};
  PublicConfig _publicConfig = const PublicConfig();

  List<CategoryItem> _cachedCategories = [];
  List<AnnouncementItem> _cachedAnnouncements = [];
  final Map<int, List<FileItem>> _cachedFilesByCategory = {};

  UserModel? get user => _user;
  bool get isLoggedIn => _user != null;
  bool get initialized => _initialized;
  ThemeMode get themeMode => _themeMode;
  bool get isDark {
    if (_themeMode == ThemeMode.dark) return true;
    if (_themeMode == ThemeMode.light) return false;
    return WidgetsBinding.instance.platformDispatcher.platformBrightness ==
        Brightness.dark;
  }
  bool get signedToday => _signedToday;
  Set<int> get likedIds => _likedIds;
  PublicConfig get publicConfig => _publicConfig;

  List<CategoryItem> get cachedCategories => _cachedCategories;
  List<AnnouncementItem> get cachedAnnouncements => _cachedAnnouncements;
  List<FileItem>? getCachedFiles(int categoryId) =>
      _cachedFilesByCategory[categoryId];

  Future<void> init() async {
    ApiClient.instance.onUnauthorized = () {
      _user = null;
      _likedIds = {};
      _signedToday = false;
      notifyListeners();
    };

    await ApiClient.instance.loadTokens();
    final prefs = await SharedPreferences.getInstance();
    final savedMode = prefs.getString('theme_mode');
    if (savedMode == 'dark') {
      _themeMode = ThemeMode.dark;
    } else if (savedMode == 'light') {
      _themeMode = ThemeMode.light;
    } else if (prefs.containsKey('is_dark')) {
      _themeMode =
          (prefs.getBool('is_dark') ?? false) ? ThemeMode.dark : ThemeMode.light;
    } else {
      _themeMode = ThemeMode.system;
    }

    final token = await ApiClient.instance.getAccessToken();
    final cachedUserJson = prefs.getString('cached_user');
    if (token != null && token.isNotEmpty && cachedUserJson != null) {
      try {
        _user = UserModel.fromJson(
          jsonDecode(cachedUserJson) as Map<String, dynamic>,
        );
      } catch (_) {}
    }

    _loadForumCacheFromPrefs(prefs);

    _initialized = true;
    notifyListeners();

    // Fetch public config & refresh user in background without blocking startup
    fetchPublicConfig();
    if (token != null && token.isNotEmpty) {
      refreshMe();
    }
  }

  Future<void> toggleTheme() async {
    await setThemeMode(isDark ? ThemeMode.light : ThemeMode.dark);
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    _themeMode = mode;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('theme_mode', mode.name);
  }

  Future<void> fetchPublicConfig() async {
    try {
      final resp = await ApiClient.instance.dio.get('/admin/configs/public');
      if (resp.data is Map<String, dynamic>) {
        _publicConfig = PublicConfig.fromJson(
          resp.data as Map<String, dynamic>,
        );
        notifyListeners();
      }
    } catch (_) {}
  }

  Future<void> refreshMe() async {
    try {
      final resp = await ApiClient.instance.dio.get('/users/me');
      _user = UserModel.fromJson(resp.data as Map<String, dynamic>);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('cached_user', jsonEncode(_user!.toJson()));
      await Future.wait([fetchLikedIds(), fetchSignInStatus()]);
      notifyListeners();
    } catch (_) {
      // Token invalid/expired
    }
  }

  Future<void> fetchLikedIds() async {
    if (!isLoggedIn) return;
    try {
      final resp = await ApiClient.instance.dio.get('/files/liked-ids');
      if (resp.data is List) {
        _likedIds = (resp.data as List)
            .map((e) => (e as num).toInt())
            .toSet();
        notifyListeners();
      }
    } catch (_) {}
  }

  Future<void> fetchSignInStatus() async {
    if (!isLoggedIn) return;
    try {
      final resp = await ApiClient.instance.dio.get('/points/sign-in/status');
      if (resp.data is Map) {
        _signedToday = resp.data['signed_today'] as bool? ?? false;
        final pts = (resp.data['current_points'] as num?)?.toInt();
        if (pts != null && _user != null) {
          _user = _user!.copyWith(points: pts);
        }
        notifyListeners();
      }
    } catch (_) {}
  }

  Future<void> _saveAuthSession(Map<String, dynamic> data) async {
    final accessToken = data['access_token']?.toString() ?? '';
    final refreshToken = data['refresh_token']?.toString() ?? '';
    await ApiClient.instance.setTokens(
      accessToken: accessToken,
      refreshToken: refreshToken,
    );

    final prefs = await SharedPreferences.getInstance();
    if (data['user'] is Map<String, dynamic>) {
      _user = UserModel.fromJson(data['user'] as Map<String, dynamic>);
      await prefs.setString('cached_user', jsonEncode(_user!.toJson()));
    }
    notifyListeners();
    await Future.wait([fetchLikedIds(), fetchSignInStatus()]);
  }

  Future<void> login(String usernameOrEmail, String password) async {
    final resp = await ApiClient.instance.dio.post(
      '/auth/login',
      data: {'username': usernameOrEmail.trim(), 'password': password},
    );
    await _saveAuthSession(resp.data as Map<String, dynamic>);
  }

  Future<void> loginByCode(String email, String code) async {
    final resp = await ApiClient.instance.dio.post(
      '/auth/login-by-code',
      data: {'email': email.trim(), 'code': code.trim()},
    );
    await _saveAuthSession(resp.data as Map<String, dynamic>);
  }

  Future<void> register({
    required String username,
    required String email,
    required String password,
    required String code,
  }) async {
    final resp = await ApiClient.instance.dio.post(
      '/auth/register',
      data: {
        'username': username.trim(),
        'email': email.trim(),
        'password': password,
        'code': code.trim(),
      },
    );
    await _saveAuthSession(resp.data as Map<String, dynamic>);
  }

  Future<void> sendCode(String email) async {
    await ApiClient.instance.dio.post(
      '/auth/send-code',
      data: {'email': email.trim()},
    );
  }

  Future<void> resetPassword({
    required String email,
    required String code,
    required String newPassword,
  }) async {
    final resp = await ApiClient.instance.dio.post(
      '/auth/reset-password',
      data: {
        'email': email.trim(),
        'code': code.trim(),
        'new_password': newPassword,
      },
    );
    await _saveAuthSession(resp.data as Map<String, dynamic>);
  }

  Future<void> logout() async {
    await ApiClient.instance.clearTokens();
    _user = null;
    _likedIds = {};
    _signedToday = false;
    notifyListeners();
  }

  Future<Map<String, dynamic>> signIn() async {
    final resp = await ApiClient.instance.dio.post('/points/sign-in');
    final data = resp.data as Map<String, dynamic>;
    _signedToday = true;
    final totalPoints = (data['total_points'] as num?)?.toInt();
    if (totalPoints != null && _user != null) {
      _user = _user!.copyWith(points: totalPoints);
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('cached_user', jsonEncode(_user!.toJson()));
    }
    notifyListeners();
    return data;
  }

  Future<({bool liked, int likeCount})> toggleLike(int fileId) async {
    final resp = await ApiClient.instance.dio.post('/files/$fileId/like');
    final data = resp.data as Map<String, dynamic>;
    final liked = data['liked'] as bool? ?? false;
    final count = (data['like_count'] as num?)?.toInt() ?? 0;
    if (liked) {
      _likedIds.add(fileId);
    } else {
      _likedIds.remove(fileId);
    }
    notifyListeners();
    return (liked: liked, likeCount: count);
  }

  void updatePoints(int newPoints) {
    if (_user == null) return;
    _user = _user!.copyWith(points: newPoints);
    notifyListeners();
  }

  void _loadForumCacheFromPrefs(SharedPreferences prefs) {
    try {
      final catsJson = prefs.getString('cache_categories');
      if (catsJson != null) {
        final list = jsonDecode(catsJson) as List;
        _cachedCategories = list
            .whereType<Map<String, dynamic>>()
            .map(CategoryItem.fromJson)
            .toList();
      }
    } catch (_) {}

    try {
      final annJson = prefs.getString('cache_announcements');
      if (annJson != null) {
        final list = jsonDecode(annJson) as List;
        _cachedAnnouncements = list
            .whereType<Map<String, dynamic>>()
            .map(AnnouncementItem.fromJson)
            .toList();
      }
    } catch (_) {}

    try {
      final filesJson = prefs.getString('cache_files_recommend');
      if (filesJson != null) {
        final list = jsonDecode(filesJson) as List;
        _cachedFilesByCategory[-1] = list
            .whereType<Map<String, dynamic>>()
            .map(FileItem.fromJson)
            .toList();
      }
    } catch (_) {}
  }

  Future<void> saveCategoriesCache(
    List<dynamic> rawList,
    List<CategoryItem> parsed,
  ) async {
    _cachedCategories = parsed;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('cache_categories', jsonEncode(rawList));
    } catch (_) {}
  }

  Future<void> saveAnnouncementsCache(
    List<dynamic> rawList,
    List<AnnouncementItem> parsed,
  ) async {
    _cachedAnnouncements = parsed;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('cache_announcements', jsonEncode(rawList));
    } catch (_) {}
  }

  Future<void> saveFilesCache(
    int categoryId,
    List<dynamic> rawList,
    List<FileItem> parsed,
  ) async {
    _cachedFilesByCategory[categoryId] = parsed;
    if (categoryId == -1) {
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString('cache_files_recommend', jsonEncode(rawList));
      } catch (_) {}
    }
  }
}

class AppStateScope extends InheritedNotifier<AppState> {
  const AppStateScope({
    super.key,
    required AppState state,
    required super.child,
  }) : super(notifier: state);

  static AppState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppStateScope>();
    assert(scope != null, 'AppStateScope not found in widget tree');
    return scope!.notifier!;
  }
}
