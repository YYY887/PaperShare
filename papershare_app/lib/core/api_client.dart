import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'constants.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;

  ApiException(this.message, {this.statusCode});

  @override
  String toString() => message;
}

class ApiClient {
  ApiClient._internal() {
    _dio = Dio(
      BaseOptions(
        baseUrl: AppConstants.baseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 30),
        headers: {'Content-Type': 'application/json'},
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await getAccessToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          if (options.data is FormData) {
            options.headers.remove('Content-Type');
          }
          handler.next(options);
        },
        onError: (error, handler) async {
          final status = error.response?.statusCode;
          final requestOptions = error.requestOptions;

          if (status == 401 && requestOptions.extra['retried'] != true) {
            requestOptions.extra['retried'] = true;
            final refreshed = await _tryRefreshToken();
            if (refreshed != null) {
              requestOptions.headers['Authorization'] = 'Bearer $refreshed';
              try {
                final retryResponse = await _dio.fetch(requestOptions);
                return handler.resolve(retryResponse);
              } catch (_) {
                return handler.next(error);
              }
            }
          }
          handler.next(error);
        },
      ),
    );
  }

  static final ApiClient instance = ApiClient._internal();
  late final Dio _dio;

  String? _accessToken;
  String? _refreshToken;

  Dio get dio => _dio;

  void Function()? onUnauthorized;

  Future<void> loadTokens() async {
    final prefs = await SharedPreferences.getInstance();
    _accessToken = prefs.getString('access_token');
    _refreshToken = prefs.getString('refresh_token');
  }

  Future<void> setTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    _accessToken = accessToken;
    _refreshToken = refreshToken;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('access_token', accessToken);
    await prefs.setString('refresh_token', refreshToken);
  }

  Future<void> clearTokens() async {
    _accessToken = null;
    _refreshToken = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('access_token');
    await prefs.remove('refresh_token');
    await prefs.remove('cached_user');
  }

  Future<String?> getAccessToken() async {
    if (_accessToken != null && _accessToken!.isNotEmpty) {
      return _accessToken;
    }
    final prefs = await SharedPreferences.getInstance();
    _accessToken = prefs.getString('access_token');
    return _accessToken;
  }

  Future<String?> _tryRefreshToken() async {
    final prefs = await SharedPreferences.getInstance();
    final refresh = _refreshToken ?? prefs.getString('refresh_token');
    if (refresh == null || refresh.isEmpty) {
      return null;
    }

    try {
      final refreshDio = Dio(BaseOptions(baseUrl: AppConstants.baseUrl));
      final resp = await refreshDio.post(
        '/auth/refresh',
        queryParameters: {'refresh_token': refresh},
      );
      final newAccess = resp.data['access_token'] as String?;
      if (newAccess != null && newAccess.isNotEmpty) {
        _accessToken = newAccess;
        await prefs.setString('access_token', newAccess);
        return newAccess;
      }
    } catch (_) {
      await clearTokens();
      onUnauthorized?.call();
    }
    return null;
  }

  static String extractErrorMessage(Object error) {
    if (error is ApiException) return error.message;
    if (error is DioException) {
      final data = error.response?.data;
      if (data is Map && data['detail'] != null) {
        return data['detail'].toString();
      }
      if (data is Map && data['message'] != null) {
        return data['message'].toString();
      }
      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return '网络连接超时，请稍后重试';
        case DioExceptionType.connectionError:
          return '无法连接到服务器，请检查网络';
        default:
          return error.message ?? '请求失败，请稍后重试';
      }
    }
    return error.toString();
  }
}
