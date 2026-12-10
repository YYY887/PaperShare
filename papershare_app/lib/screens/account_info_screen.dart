import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import '../core/api_client.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';
import '../widgets/user_avatar.dart';

class AccountInfoScreen extends StatefulWidget {
  const AccountInfoScreen({super.key});

  @override
  State<AccountInfoScreen> createState() => _AccountInfoScreenState();
}

class _AccountInfoScreenState extends State<AccountInfoScreen> {
  final _usernameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _newPwdCtrl = TextEditingController();
  final _confirmPwdCtrl = TextEditingController();

  bool _savingProfile = false;
  bool _savingPassword = false;
  bool _uploadingAvatar = false;
  bool _obscureNewPwd = true;
  bool _obscureConfirmPwd = true;
  bool _initializedFields = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initializedFields) {
      final user = AppStateScope.of(context).user;
      if (user != null) {
        _usernameCtrl.text = user.username;
        _emailCtrl.text = user.email;
        _initializedFields = true;
      }
    }
  }

  @override
  void dispose() {
    _usernameCtrl.dispose();
    _emailCtrl.dispose();
    _newPwdCtrl.dispose();
    _confirmPwdCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickAndUploadAvatar() async {
    if (_uploadingAvatar) return;
    final files = await FilePicker.pickFiles(type: FileType.image);
    if (files.isEmpty || files.first.path == null) return;

    final file = files.first;
    setState(() => _uploadingAvatar = true);
    try {
      final formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(
          file.path!,
          filename: file.name,
        ),
      });
      await ApiClient.instance.dio.post('/users/avatar', data: formData);
      if (!mounted) return;
      await AppStateScope.of(context).refreshMe();
      if (mounted) {
        showAppToast(context, '头像更新成功');
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _uploadingAvatar = false);
    }
  }

  Future<void> _saveProfile() async {
    if (_savingProfile) return;
    final appState = AppStateScope.of(context);
    final current = appState.user;
    if (current == null) return;

    final username = _usernameCtrl.text.trim();
    final email = _emailCtrl.text.trim();

    if (username.isEmpty) {
      showAppToast(context, '用户名不能为空', isError: true);
      return;
    }
    if (email.isEmpty || !email.contains('@')) {
      showAppToast(context, '请输入有效的邮箱地址', isError: true);
      return;
    }

    final payload = <String, dynamic>{};
    if (username != current.username) payload['username'] = username;
    if (email != current.email) payload['email'] = email;

    if (payload.isEmpty) {
      showAppToast(context, '信息未发生变化');
      return;
    }

    setState(() => _savingProfile = true);
    try {
      await ApiClient.instance.dio.put('/users/me', data: payload);
      if (!mounted) return;
      await appState.refreshMe();
      if (mounted) {
        showAppToast(context, '个人信息已更新');
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _savingProfile = false);
    }
  }

  Future<void> _changePassword() async {
    if (_savingPassword) return;
    final newPwd = _newPwdCtrl.text;
    final confirmPwd = _confirmPwdCtrl.text;

    if (newPwd.length < 6) {
      showAppToast(context, '新密码长度不能少于 6 位', isError: true);
      return;
    }
    if (newPwd != confirmPwd) {
      showAppToast(context, '两次输入的密码不一致', isError: true);
      return;
    }

    setState(() => _savingPassword = true);
    try {
      await ApiClient.instance.dio.put(
        '/users/me',
        data: {'password': newPwd},
      );
      if (mounted) {
        _newPwdCtrl.clear();
        _confirmPwdCtrl.clear();
        FocusScope.of(context).unfocus();
        showAppToast(context, '密码修改成功');
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _savingPassword = false);
    }
  }

  BoxDecoration _inputDecoration() {
    return BoxDecoration(
      color: const Color(0xFFF8FAFC),
      borderRadius: BorderRadius.circular(AppRadius.input),
      border: Border.all(
        color: AppColors.primary.withValues(alpha: 0.24),
        width: 1.2,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final user = appState.user;

    return Stack(
      children: [
        const Positioned.fill(child: GlassBackdrop(isDark: false)),
        Scaffold(
          backgroundColor: Colors.transparent,
          appBar: AppBar(
            backgroundColor: Colors.transparent,
            elevation: 0,
            scrolledUnderElevation: 0,
            centerTitle: true,
            leading: CupertinoButton(
              padding: EdgeInsets.zero,
              onPressed: () => Navigator.of(context).pop(),
              child: Icon(
                CupertinoIcons.back,
                color: AppColors.textPrimary(false),
              ),
            ),
            title: Text('我的信息', style: AppText.title(false)),
          ),
        body: user == null
            ? Center(child: Text('请先登录', style: AppText.body(false)))
            : ListView(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.lg,
                  AppSpacing.md,
                  AppSpacing.lg,
                  36,
                ),
                children: [
                  Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 560),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          // Avatar card
                          Container(
                            padding: const EdgeInsets.all(AppSpacing.lg),
                            decoration: BoxDecoration(
                              color: AppColors.cardBg(false),
                              borderRadius:
                                  BorderRadius.circular(AppRadius.card),
                              border: Border.all(
                                color: AppColors.cardBorder(false),
                              ),
                            ),
                            child: Row(
                              children: [
                                UserAvatar(
                                  avatar: user.avatar,
                                  username: user.username,
                                  size: 58,
                                ),
                                const SizedBox(width: AppSpacing.md),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        user.username,
                                        style: AppText.headline(false),
                                      ),
                                      const SizedBox(height: 3),
                                      Text(
                                        'ID: ${user.id} · ${user.role == "admin" ? "管理员" : "普通用户"}',
                                        style: AppText.caption(false),
                                      ),
                                    ],
                                  ),
                                ),
                                CupertinoButton(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 8,
                                  ),
                                  color: AppColors.primary
                                      .withValues(alpha: 0.12),
                                  borderRadius:
                                      BorderRadius.circular(AppRadius.pill),
                                  onPressed: _uploadingAvatar
                                      ? null
                                      : _pickAndUploadAvatar,
                                  child: Text(
                                    _uploadingAvatar ? '上传中...' : '更换头像',
                                    style: AppText.caption(
                                      false,
                                      color: AppColors.primary,
                                      weight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),

                          const SizedBox(height: AppSpacing.lg),

                          // Basic profile card
                          Container(
                            padding: const EdgeInsets.all(AppSpacing.lg),
                            decoration: BoxDecoration(
                              color: AppColors.cardBg(false),
                              borderRadius:
                                  BorderRadius.circular(AppRadius.card),
                              border: Border.all(
                                color: AppColors.cardBorder(false),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '基本资料',
                                  style: AppText.headline(false),
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Text(
                                  '用户名',
                                  style: AppText.caption(
                                    false,
                                    weight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                CupertinoTextField(
                                  controller: _usernameCtrl,
                                  placeholder: '请输入用户名',
                                  placeholderStyle: const TextStyle(
                                    color: Color(0xFF94A3B8),
                                    fontSize: 14,
                                  ),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 12,
                                  ),
                                  decoration: _inputDecoration(),
                                  style: AppText.body(false),
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Text(
                                  '绑定邮箱',
                                  style: AppText.caption(
                                    false,
                                    weight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                CupertinoTextField(
                                  controller: _emailCtrl,
                                  keyboardType: TextInputType.emailAddress,
                                  placeholder: '请输入邮箱地址',
                                  placeholderStyle: const TextStyle(
                                    color: Color(0xFF94A3B8),
                                    fontSize: 14,
                                  ),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 12,
                                  ),
                                  decoration: _inputDecoration(),
                                  style: AppText.body(false),
                                ),
                                const SizedBox(height: AppSpacing.lg),
                                SizedBox(
                                  width: double.infinity,
                                  height: 46,
                                  child: CupertinoButton(
                                    padding: EdgeInsets.zero,
                                    color: AppColors.primary,
                                    borderRadius:
                                        BorderRadius.circular(AppRadius.pill),
                                    onPressed:
                                        _savingProfile ? null : _saveProfile,
                                    child: Text(
                                      _savingProfile ? '保存中...' : '保存基本资料',
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),

                          const SizedBox(height: AppSpacing.lg),

                          // Change password card
                          Container(
                            padding: const EdgeInsets.all(AppSpacing.lg),
                            decoration: BoxDecoration(
                              color: AppColors.cardBg(false),
                              borderRadius:
                                  BorderRadius.circular(AppRadius.card),
                              border: Border.all(
                                color: AppColors.cardBorder(false),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '修改密码',
                                  style: AppText.headline(false),
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Text(
                                  '新密码',
                                  style: AppText.caption(
                                    false,
                                    weight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                CupertinoTextField(
                                  controller: _newPwdCtrl,
                                  obscureText: _obscureNewPwd,
                                  placeholder: '至少 6 位字符',
                                  placeholderStyle: const TextStyle(
                                    color: Color(0xFF94A3B8),
                                    fontSize: 14,
                                  ),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 12,
                                  ),
                                  decoration: _inputDecoration(),
                                  style: AppText.body(false),
                                  suffix: Padding(
                                    padding: const EdgeInsets.only(right: 8),
                                    child: GestureDetector(
                                      onTap: () => setState(
                                        () => _obscureNewPwd = !_obscureNewPwd,
                                      ),
                                      child: Icon(
                                        _obscureNewPwd
                                            ? CupertinoIcons.eye_slash
                                            : CupertinoIcons.eye,
                                        size: 18,
                                        color: AppColors.textSecondary(false),
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Text(
                                  '确认新密码',
                                  style: AppText.caption(
                                    false,
                                    weight: FontWeight.w600,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                CupertinoTextField(
                                  controller: _confirmPwdCtrl,
                                  obscureText: _obscureConfirmPwd,
                                  placeholder: '再次输入新密码',
                                  placeholderStyle: const TextStyle(
                                    color: Color(0xFF94A3B8),
                                    fontSize: 14,
                                  ),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 14,
                                    vertical: 12,
                                  ),
                                  decoration: _inputDecoration(),
                                  style: AppText.body(false),
                                  suffix: Padding(
                                    padding: const EdgeInsets.only(right: 8),
                                    child: GestureDetector(
                                      onTap: () => setState(
                                        () => _obscureConfirmPwd =
                                            !_obscureConfirmPwd,
                                      ),
                                      child: Icon(
                                        _obscureConfirmPwd
                                            ? CupertinoIcons.eye_slash
                                            : CupertinoIcons.eye,
                                        size: 18,
                                        color: AppColors.textSecondary(false),
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.lg),
                                SizedBox(
                                  width: double.infinity,
                                  height: 46,
                                  child: CupertinoButton(
                                    padding: EdgeInsets.zero,
                                    color: AppColors.actionPressed,
                                    borderRadius:
                                        BorderRadius.circular(AppRadius.pill),
                                    onPressed: _savingPassword
                                        ? null
                                        : _changePassword,
                                    child: Text(
                                      _savingPassword ? '提交中...' : '确认修改密码',
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
        ),
      ],
    );
  }
}
