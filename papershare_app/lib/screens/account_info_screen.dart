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
  bool _uploadingAvatar = false;

  void _showAvatarActionSheet() {
    if (_uploadingAvatar) return;
    showCupertinoModalPopup<void>(
      context: context,
      builder: (ctx) => CupertinoActionSheet(
        actions: [
          CupertinoActionSheetAction(
            onPressed: () {
              Navigator.pop(ctx);
              _pickAndUploadAvatar();
            },
            child: const Text(
              '从相册选择',
              style: TextStyle(color: Color(0xFF111827)),
            ),
          ),
        ],
        cancelButton: CupertinoActionSheetAction(
          onPressed: () => Navigator.pop(ctx),
          child: const Text(
            '取消',
            style: TextStyle(color: Color(0xFF111827)),
          ),
        ),
      ),
    );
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
        showAppToast(context, '头像已更新');
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _uploadingAvatar = false);
    }
  }

  Future<void> _editSingleField({
    required String title,
    required String initialValue,
    required String placeholder,
    required String fieldKey,
    TextInputType keyboardType = TextInputType.text,
  }) async {
    final ctrl = TextEditingController(text: initialValue);
    bool saving = false;

    await showCupertinoDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => CupertinoAlertDialog(
          title: Text(title),
          content: Padding(
            padding: const EdgeInsets.only(top: 12),
            child: CupertinoTextField(
              controller: ctrl,
              autofocus: true,
              keyboardType: keyboardType,
              placeholder: placeholder,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: const Color(0xFFE5E7EB)),
              ),
            ),
          ),
          actions: [
            CupertinoDialogAction(
              onPressed: saving ? null : () => Navigator.pop(ctx),
              child: const Text('取消'),
            ),
            CupertinoDialogAction(
              isDefaultAction: true,
              onPressed: saving
                  ? null
                  : () async {
                      final val = ctrl.text.trim();
                      if (val.isEmpty) {
                        showAppToast(context, '内容不能为空', isError: true);
                        return;
                      }
                      if (fieldKey == 'email' && !val.contains('@')) {
                        showAppToast(context, '请输入有效的邮箱地址', isError: true);
                        return;
                      }
                      if (val == initialValue) {
                        Navigator.pop(ctx);
                        return;
                      }
                      setDialogState(() => saving = true);
                      try {
                        await ApiClient.instance.dio.put(
                          '/users/me',
                          data: {fieldKey: val},
                        );
                        if (!mounted) return;
                        await AppStateScope.of(context).refreshMe();
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (mounted) showAppToast(context, '已保存');
                      } catch (e) {
                        setDialogState(() => saving = false);
                        if (mounted) {
                          showAppToast(
                            context,
                            ApiClient.extractErrorMessage(e),
                            isError: true,
                          );
                        }
                      }
                    },
              child: Text(saving ? '保存中...' : '保存'),
            ),
          ],
        ),
      ),
    );
    ctrl.dispose();
  }

  Future<void> _showPasswordDialog() async {
    final newPwdCtrl = TextEditingController();
    final confirmPwdCtrl = TextEditingController();
    bool saving = false;

    await showCupertinoDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => CupertinoAlertDialog(
          title: const Text('修改登录密码'),
          content: Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Column(
              children: [
                CupertinoTextField(
                  controller: newPwdCtrl,
                  obscureText: true,
                  placeholder: '新密码（至少 6 位）',
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: const Color(0xFFE5E7EB)),
                  ),
                ),
                const SizedBox(height: 8),
                CupertinoTextField(
                  controller: confirmPwdCtrl,
                  obscureText: true,
                  placeholder: '再次输入新密码',
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: const Color(0xFFE5E7EB)),
                  ),
                ),
              ],
            ),
          ),
          actions: [
            CupertinoDialogAction(
              onPressed: saving ? null : () => Navigator.pop(ctx),
              child: const Text('取消'),
            ),
            CupertinoDialogAction(
              isDefaultAction: true,
              onPressed: saving
                  ? null
                  : () async {
                      final pwd = newPwdCtrl.text;
                      final confirm = confirmPwdCtrl.text;
                      if (pwd.length < 6) {
                        showAppToast(context, '密码长度不能少于 6 位', isError: true);
                        return;
                      }
                      if (pwd != confirm) {
                        showAppToast(context, '两次输入的密码不一致', isError: true);
                        return;
                      }
                      setDialogState(() => saving = true);
                      try {
                        await ApiClient.instance.dio.put(
                          '/users/me',
                          data: {'password': pwd},
                        );
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (mounted) showAppToast(context, '密码修改成功');
                      } catch (e) {
                        setDialogState(() => saving = false);
                        if (mounted) {
                          showAppToast(
                            context,
                            ApiClient.extractErrorMessage(e),
                            isError: true,
                          );
                        }
                      }
                    },
              child: Text(saving ? '提交中...' : '确认修改'),
            ),
          ],
        ),
      ),
    );
    newPwdCtrl.dispose();
    confirmPwdCtrl.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final user = AppStateScope.of(context).user;

    return Scaffold(
      backgroundColor: const Color(0xFFF6F7F9),
      appBar: AppBar(
        backgroundColor: const Color(0xFFF6F7F9),
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        leading: CupertinoButton(
          padding: EdgeInsets.zero,
          onPressed: () => Navigator.of(context).pop(),
          child: const Icon(
            CupertinoIcons.back,
            color: Color(0xFF111827),
          ),
        ),
        title: const Text(
          '基本信息',
          style: TextStyle(
            fontSize: 17,
            fontWeight: FontWeight.w600,
            color: Color(0xFF111827),
          ),
        ),
      ),
      body: user == null
          ? const Center(
              child: Text(
                '请先登录',
                style: TextStyle(color: Color(0xFF6B7280)),
              ),
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 36),
              children: [
                Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 560),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Padding(
                          padding: EdgeInsets.only(left: 4, bottom: 8),
                          child: Text(
                            '基本信息',
                            style: TextStyle(
                              fontSize: 13,
                              color: Color(0xFF6B7280),
                            ),
                          ),
                        ),
                        _MinimalCard(
                          child: Column(
                            children: [
                              _InfoRow(
                                label: '头像',
                                onTap: _showAvatarActionSheet,
                                trailing: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    if (_uploadingAvatar)
                                      const CupertinoActivityIndicator(
                                        radius: 10,
                                      )
                                    else
                                      UserAvatar(
                                        avatar: user.avatar,
                                        username: user.username,
                                        size: 36,
                                      ),
                                    const SizedBox(width: 8),
                                    const Icon(
                                      CupertinoIcons.chevron_right,
                                      size: 14,
                                      color: Color(0xFF9CA3AF),
                                    ),
                                  ],
                                ),
                              ),
                              const _MinimalDivider(),
                              _InfoRow(
                                label: '昵称',
                                value: user.username,
                                onTap: () => _editSingleField(
                                  title: '修改昵称',
                                  initialValue: user.username,
                                  placeholder: '请输入新昵称',
                                  fieldKey: 'username',
                                ),
                              ),
                              const _MinimalDivider(),
                              _InfoRow(
                                label: '邮箱',
                                value: user.email,
                                onTap: () => _editSingleField(
                                  title: '修改绑定邮箱',
                                  initialValue: user.email,
                                  placeholder: '请输入新邮箱',
                                  fieldKey: 'email',
                                  keyboardType: TextInputType.emailAddress,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 20),
                        const Padding(
                          padding: EdgeInsets.only(left: 4, bottom: 8),
                          child: Text(
                            '账号与安全',
                            style: TextStyle(
                              fontSize: 13,
                              color: Color(0xFF6B7280),
                            ),
                          ),
                        ),
                        _MinimalCard(
                          child: Column(
                            children: [
                              _InfoRow(
                                label: '用户 ID',
                                value: '${user.id}',
                                showChevron: false,
                              ),
                              const _MinimalDivider(),
                              _InfoRow(
                                label: '账号身份',
                                value: user.role == 'admin' ? '管理员' : '普通用户',
                                showChevron: false,
                              ),
                              const _MinimalDivider(),
                              _InfoRow(
                                label: '登录密码',
                                actionText: '去修改',
                                showChevron: false,
                                onTap: _showPasswordDialog,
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
    );
  }
}

class _MinimalCard extends StatelessWidget {
  final Widget child;

  const _MinimalCard({required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
      ),
      child: child,
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label;
  final String? value;
  final String? actionText;
  final Widget? trailing;
  final bool showChevron;
  final VoidCallback? onTap;

  const _InfoRow({
    required this.label,
    this.value,
    this.actionText,
    this.trailing,
    this.showChevron = true,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final content = Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
      child: Row(
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w400,
              color: Color(0xFF111827),
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Align(
              alignment: Alignment.centerRight,
              child: trailing ??
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (actionText != null)
                        Text(
                          actionText!,
                          style: const TextStyle(
                            fontSize: 14,
                            color: Color(0xFF2563EB),
                            fontWeight: FontWeight.w500,
                          ),
                        )
                      else if (value != null)
                        Flexible(
                          child: Text(
                            value!,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 14,
                              color: Color(0xFF6B7280),
                            ),
                          ),
                        ),
                      if (showChevron && onTap != null) ...[
                        const SizedBox(width: 6),
                        const Icon(
                          CupertinoIcons.chevron_right,
                          size: 14,
                          color: Color(0xFF9CA3AF),
                        ),
                      ],
                    ],
                  ),
            ),
          ),
        ],
      ),
    );

    if (onTap == null) return content;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: content,
    );
  }
}

class _MinimalDivider extends StatelessWidget {
  const _MinimalDivider();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.symmetric(horizontal: 16),
      child: Divider(
        height: 1,
        color: Color(0xFFF1F5F9),
      ),
    );
  }
}
