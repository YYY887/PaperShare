import 'dart:async';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';
import '../core/api_client.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';

class LoginScreen extends StatefulWidget {
  final String? promptMessage;

  const LoginScreen({super.key, this.promptMessage});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  // 0: 密码登录, 1: 验证码登录, 2: 注册账号, 3: 重置密码
  int _mode = 0;
  bool _loading = false;
  int _countdown = 0;
  Timer? _timer;

  final _usernameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _codeCtrl = TextEditingController();

  @override
  void dispose() {
    _timer?.cancel();
    _usernameCtrl.dispose();
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _codeCtrl.dispose();
    super.dispose();
  }

  Future<void> _sendCode() async {
    final email = _emailCtrl.text.trim();
    if (email.isEmpty || !email.contains('@')) {
      showAppToast(context, '请输入有效的邮箱地址', isError: true);
      return;
    }
    if (_countdown > 0) return;

    try {
      await AppStateScope.of(context).sendCode(email);
      if (!mounted) return;
      showAppToast(context, '验证码已发送至邮箱');
      setState(() => _countdown = 60);
      _timer?.cancel();
      _timer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted) {
          t.cancel();
          return;
        }
        setState(() {
          _countdown--;
          if (_countdown <= 0) t.cancel();
        });
      });
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    }
  }

  Future<void> _submit() async {
    if (_loading) return;
    final appState = AppStateScope.of(context);
    setState(() => _loading = true);

    try {
      if (_mode == 0) {
        if (_usernameCtrl.text.trim().isEmpty || _passwordCtrl.text.isEmpty) {
          throw ApiException('请输入账号和密码');
        }
        await appState.login(_usernameCtrl.text.trim(), _passwordCtrl.text);
      } else if (_mode == 1) {
        if (_emailCtrl.text.trim().isEmpty || _codeCtrl.text.trim().isEmpty) {
          throw ApiException('请输入邮箱和验证码');
        }
        await appState.loginByCode(_emailCtrl.text.trim(), _codeCtrl.text.trim());
      } else if (_mode == 2) {
        if (_usernameCtrl.text.trim().isEmpty ||
            _emailCtrl.text.trim().isEmpty ||
            _passwordCtrl.text.isEmpty ||
            _codeCtrl.text.trim().isEmpty) {
          throw ApiException('请填写完整注册信息');
        }
        await appState.register(
          username: _usernameCtrl.text.trim(),
          email: _emailCtrl.text.trim(),
          password: _passwordCtrl.text,
          code: _codeCtrl.text.trim(),
        );
      } else {
        if (_emailCtrl.text.trim().isEmpty ||
            _codeCtrl.text.trim().isEmpty ||
            _passwordCtrl.text.isEmpty) {
          throw ApiException('请填写邮箱、验证码与新密码');
        }
        await appState.resetPassword(
          email: _emailCtrl.text.trim(),
          code: _codeCtrl.text.trim(),
          newPassword: _passwordCtrl.text,
        );
      }
      if (mounted) {
        final msg = _mode == 2
            ? '注册成功，已赠送初始积分！'
            : (_mode == 3 ? '密码已重置并自动登录！' : '欢迎回来！');
        showAppToast(context, msg);
        Navigator.of(context).pop(true);
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = AppStateScope.of(context).isDark;
    final topPad = MediaQuery.paddingOf(context).top + 56;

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
            CupertinoIcons.xmark,
            color: AppColors.textPrimary(isDark),
            size: 17,
          ),
          onPressed: () => Navigator.pop(context, false),
        ),
        title: const SizedBox.shrink(),
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(24, topPad, 24, 32),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 400),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // QQ / Boss直聘 style centered brand header
                Center(
                  child: Container(
                    width: 68,
                    height: 68,
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(20),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(
                            alpha: isDark ? 0.35 : 0.10,
                          ),
                          blurRadius: 20,
                          offset: const Offset(0, 8),
                        ),
                      ],
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: Image.asset(
                      'assets/logo.png',
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => Container(
                        color: AppColors.accent,
                        child: const Icon(
                          CupertinoIcons.book_fill,
                          color: Colors.white,
                          size: 32,
                        ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  _mode == 2
                      ? '注册破万卷账号'
                      : (_mode == 3 ? '重置登录密码' : 'PaperShare · 破万卷'),
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textPrimary(isDark),
                    fontSize: 20,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 5),
                Text(
                  widget.promptMessage ?? '高校学习资料共享社区',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textSecondary(isDark),
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 28),

                // Clean pill inputs (QQ / Boss style)
                if (_mode == 0 || _mode == 2) ...[
                  _PillField(
                    controller: _usernameCtrl,
                    placeholder: _mode == 0 ? '请输入用户名或邮箱' : '设置用户名（社区展示）',
                    icon: CupertinoIcons.person,
                    isDark: isDark,
                  ),
                  const SizedBox(height: 12),
                ],
                if (_mode == 1 || _mode == 2 || _mode == 3) ...[
                  _PillField(
                    controller: _emailCtrl,
                    placeholder: '请输入邮箱地址',
                    icon: CupertinoIcons.mail,
                    keyboardType: TextInputType.emailAddress,
                    isDark: isDark,
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: _PillField(
                          controller: _codeCtrl,
                          placeholder: '邮箱验证码',
                          icon: CupertinoIcons.shield_lefthalf_fill,
                          keyboardType: TextInputType.number,
                          isDark: isDark,
                        ),
                      ),
                      const SizedBox(width: 10),
                      SizedBox(
                        height: 48,
                        child: CupertinoButton(
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          color: _countdown > 0
                              ? AppColors.textSecondary(isDark)
                                  .withValues(alpha: 0.25)
                              : AppColors.accent.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(24),
                          onPressed: _countdown > 0 ? null : _sendCode,
                          child: Text(
                            _countdown > 0 ? '${_countdown}s' : '获取验证码',
                            style: TextStyle(
                              color: _countdown > 0
                                  ? AppColors.textSecondary(isDark)
                                  : AppColors.accent,
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                ],
                if (_mode == 0 || _mode == 2 || _mode == 3)
                  _PillField(
                    controller: _passwordCtrl,
                    placeholder: _mode == 3
                        ? '设置新密码（至少6位）'
                        : (_mode == 2 ? '设置密码（至少6位）' : '请输入登录密码'),
                    icon: CupertinoIcons.lock,
                    obscureText: true,
                    isDark: isDark,
                  ),

                const SizedBox(height: 22),

                // Primary CTA Pill Button (Green)
                SizedBox(
                  height: 48,
                  child: CupertinoButton(
                    color: AppColors.loginGreen,
                    borderRadius: BorderRadius.circular(24),
                    padding: EdgeInsets.zero,
                    onPressed: _loading ? null : _submit,
                    child: _loading
                        ? const CupertinoActivityIndicator(color: Colors.white)
                        : Text(
                            _mode == 2
                                ? '立即注册'
                                : (_mode == 3 ? '重置并登录' : '登 录'),
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                  ),
                ),

                const SizedBox(height: 20),

                // Bottom mode switch links (QQ / Boss style)
                Wrap(
                  alignment: WrapAlignment.center,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    _ModeLink(
                      label: '密码登录',
                      active: _mode == 0,
                      isDark: isDark,
                      onTap: () => setState(() => _mode = 0),
                    ),
                    _DividerDot(isDark: isDark),
                    _ModeLink(
                      label: '验证码登录',
                      active: _mode == 1,
                      isDark: isDark,
                      onTap: () => setState(() => _mode = 1),
                    ),
                    _DividerDot(isDark: isDark),
                    _ModeLink(
                      label: '新用户注册',
                      active: _mode == 2,
                      isDark: isDark,
                      onTap: () => setState(() => _mode = 2),
                    ),
                    _DividerDot(isDark: isDark),
                    _ModeLink(
                      label: '忘记密码',
                      active: _mode == 3,
                      isDark: isDark,
                      onTap: () => setState(() => _mode = 3),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PillField extends StatelessWidget {
  final TextEditingController controller;
  final String placeholder;
  final IconData icon;
  final bool obscureText;
  final TextInputType? keyboardType;
  final bool isDark;

  const _PillField({
    required this.controller,
    required this.placeholder,
    required this.icon,
    this.obscureText = false,
    this.keyboardType,
    required this.isDark,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 48,
      child: CupertinoTextField(
        controller: controller,
        placeholder: placeholder,
        obscureText: obscureText,
        keyboardType: keyboardType,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        prefix: Padding(
          padding: const EdgeInsets.only(left: 16),
          child: Icon(icon, size: 17, color: AppColors.textSecondary(isDark)),
        ),
        decoration: BoxDecoration(
          color: AppColors.cardBg(isDark),
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: AppColors.cardBorder(isDark)),
        ),
        style: TextStyle(color: AppColors.textPrimary(isDark), fontSize: 14),
      ),
    );
  }
}

class _ModeLink extends StatelessWidget {
  final String label;
  final bool active;
  final bool isDark;
  final VoidCallback onTap;

  const _ModeLink({
    required this.label,
    required this.active,
    required this.isDark,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
        child: Text(
          label,
          style: TextStyle(
            color: active ? AppColors.accent : AppColors.textSecondary(isDark),
            fontSize: 12.5,
            fontWeight: active ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
      ),
    );
  }
}

class _DividerDot extends StatelessWidget {
  final bool isDark;

  const _DividerDot({required this.isDark});

  @override
  Widget build(BuildContext context) {
    return Text(
      '·',
      style: TextStyle(
        color: AppColors.textSecondary(isDark).withValues(alpha: 0.5),
        fontSize: 14,
      ),
    );
  }
}
