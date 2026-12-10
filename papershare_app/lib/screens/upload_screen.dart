import 'dart:io';
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import '../core/api_client.dart';
import '../core/formatters.dart';
import '../models/file_item.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';
import 'login_screen.dart';

class UploadScreen extends StatefulWidget {
  final ScrollController scrollController;

  const UploadScreen({super.key, required this.scrollController});

  @override
  State<UploadScreen> createState() => _UploadScreenState();
}

class _UploadScreenState extends State<UploadScreen> {
  final _nameCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _newCatCtrl = TextEditingController();

  PlatformFile? _pickedFile;
  List<CategoryItem> _categories = [];
  int? _selectedCategoryId;
  bool _creatingCategory = false;
  bool _savingCategory = false;
  bool _uploading = false;
  double _uploadProgress = 0;

  int? _quotaRemaining;
  int? _quotaLimit;
  bool _lastLoggedIn = false;

  @override
  void initState() {
    super.initState();
    _fetchCategories();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final loggedIn = AppStateScope.of(context).isLoggedIn;
    if (loggedIn && !_lastLoggedIn) {
      _lastLoggedIn = true;
      _fetchUploadQuota();
    } else if (!loggedIn) {
      _lastLoggedIn = false;
    }
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _descCtrl.dispose();
    _newCatCtrl.dispose();
    super.dispose();
  }

  Future<void> _fetchCategories() async {
    try {
      final resp = await ApiClient.instance.dio.get('/categories/');
      if (resp.data is List && mounted) {
        setState(() {
          _categories = (resp.data as List)
              .whereType<Map<String, dynamic>>()
              .map(CategoryItem.fromJson)
              .toList();
          if (_categories.isNotEmpty && _selectedCategoryId == null) {
            _selectedCategoryId = _categories.first.id;
          }
        });
      }
    } catch (_) {}
  }

  Future<void> _fetchUploadQuota() async {
    try {
      final resp = await ApiClient.instance.dio.get('/files/upload-quota');
      if (resp.data is Map && mounted) {
        setState(() {
          _quotaRemaining = (resp.data['remaining'] as num?)?.toInt();
          _quotaLimit = (resp.data['limit'] as num?)?.toInt();
        });
      }
    } catch (_) {}
  }

  Future<void> _createCategory() async {
    final name = _newCatCtrl.text.trim();
    if (name.isEmpty || _savingCategory) return;
    setState(() => _savingCategory = true);
    try {
      final resp = await ApiClient.instance.dio.post(
        '/categories/',
        data: {'name': name},
      );
      final created =
          CategoryItem.fromJson(resp.data as Map<String, dynamic>);
      if (mounted) {
        setState(() {
          if (!_categories.any((c) => c.id == created.id)) {
            _categories.add(created);
          }
          _selectedCategoryId = created.id;
          _creatingCategory = false;
          _newCatCtrl.clear();
        });
        showAppToast(context, '分类「${created.name}」已添加');
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _savingCategory = false);
    }
  }

  Future<void> _pickFile() async {
    final files = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['pdf', 'doc', 'docx'],
    );
    if (files.isNotEmpty && mounted) {
      final file = files.first;
      setState(() {
        _pickedFile = file;
        if (_nameCtrl.text.trim().isEmpty) {
          _nameCtrl.text = file.name.replaceAll(
            RegExp(r'\.(pdf|docx?)$', caseSensitive: false),
            '',
          );
        }
      });
    }
  }

  Future<void> _submitUpload() async {
    if (_uploading) return;
    if (_pickedFile == null || _pickedFile!.path == null) {
      showAppToast(context, '请先选择 PDF 或 Word 文件', isError: true);
      return;
    }
    if (_nameCtrl.text.trim().isEmpty) {
      showAppToast(context, '请输入资料名称', isError: true);
      return;
    }

    setState(() {
      _uploading = true;
      _uploadProgress = 0;
    });

    try {
      final formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(
          _pickedFile!.path!,
          filename: _pickedFile!.name,
        ),
        'name': _nameCtrl.text.trim(),
        if (_descCtrl.text.trim().isNotEmpty)
          'description': _descCtrl.text.trim(),
        if (_selectedCategoryId != null) 'category_id': _selectedCategoryId,
        'ai_summary': '1',
      });

      await ApiClient.instance.dio.post(
        '/files/upload',
        data: formData,
        options: Options(receiveTimeout: const Duration(seconds: 90)),
        onSendProgress: (sent, total) {
          if (total > 0 && mounted) {
            setState(() => _uploadProgress = sent / total);
          }
        },
      );

      if (mounted) {
        showAppToast(context, '上传成功！审核通过后即可获得积分奖励');
        setState(() {
          _pickedFile = null;
          _nameCtrl.clear();
          _descCtrl.clear();
        });
        _fetchUploadQuota();
      }
    } catch (e) {
      if (mounted) {
        showAppToast(context, ApiClient.extractErrorMessage(e), isError: true);
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final isDark = appState.isDark;
    final topPad = MediaQuery.paddingOf(context).top + 54;
    final bottomPad = MediaQuery.paddingOf(context).bottom + 100;

    if (!appState.isLoggedIn) {
      return Padding(
        padding: EdgeInsets.fromLTRB(20, topPad + 24, 20, bottomPad),
        child: Center(
          child: Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              color: AppColors.cardBg(isDark),
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: AppColors.cardBorder(isDark)),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  CupertinoIcons.cloud_upload_fill,
                  size: 42,
                  color: AppColors.accent,
                ),
                const SizedBox(height: 12),
                Text(
                  '登录后上传资料',
                  style: TextStyle(
                    color: AppColors.textPrimary(isDark),
                    fontSize: 17,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '分享 PDF / Word 学习资料，审核通过即可获得 ${appState.publicConfig.uploadReward} 积分奖励！',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textSecondary(isDark),
                    fontSize: 12.5,
                    height: 1.5,
                  ),
                ),
                const SizedBox(height: 18),
                SizedBox(
                  width: double.infinity,
                  child: CupertinoButton(
                    color: AppColors.loginGreen,
                    borderRadius: BorderRadius.circular(14),
                    onPressed: () {
                      Navigator.of(context).push(
                        CupertinoPageRoute(
                          fullscreenDialog: true,
                          builder: (_) => const LoginScreen(),
                        ),
                      );
                    },
                    child: const Text(
                      '立即登录 / 注册',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return SingleChildScrollView(
      controller: widget.scrollController,
      padding: EdgeInsets.fromLTRB(16, topPad + 6, 16, bottomPad),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                '上传分享资料',
                style: TextStyle(
                  color: AppColors.textPrimary(isDark),
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const Spacer(),
              if (_quotaRemaining != null && _quotaLimit != null)
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.accent.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    '今日剩余 $_quotaRemaining/$_quotaLimit 次',
                    style: const TextStyle(
                      color: AppColors.accent,
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            '仅支持 .pdf / .doc / .docx 格式，审核通过奖励 ${appState.publicConfig.uploadReward} 积分',
            style: TextStyle(
              color: AppColors.textSecondary(isDark),
              fontSize: 12,
            ),
          ),
          const SizedBox(height: 14),

          GestureDetector(
            onTap: _pickFile,
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(vertical: 22, horizontal: 16),
              decoration: BoxDecoration(
                color: AppColors.cardBg(isDark),
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: AppColors.accent.withValues(alpha: 0.45),
                  width: 1.4,
                ),
              ),
              child: Column(
                children: [
                  Icon(
                    _pickedFile != null
                        ? CupertinoIcons.doc_checkmark_fill
                        : CupertinoIcons.cloud_upload,
                    size: 34,
                    color: _pickedFile != null
                        ? AppColors.emerald
                        : AppColors.accent,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    _pickedFile?.name ?? '点击选择 PDF 或 Word 文档',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: AppColors.textPrimary(isDark),
                      fontWeight: FontWeight.w600,
                      fontSize: 13.5,
                    ),
                  ),
                  if (_pickedFile?.path != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      Formatters.fileSize(
                        File(_pickedFile!.path!).lengthSync(),
                      ),
                      style: TextStyle(
                        color: AppColors.textSecondary(isDark),
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),

          Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              color: AppColors.cardBg(isDark),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.cardBorder(isDark)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '资料标题',
                  style: TextStyle(
                    color: AppColors.textPrimary(isDark),
                    fontWeight: FontWeight.w600,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 7),
                CupertinoTextField(
                  controller: _nameCtrl,
                  placeholder: '例如：高数期末复习笔记（含历年真题）',
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: isDark
                        ? Colors.black.withValues(alpha: 0.25)
                        : Colors.white.withValues(alpha: 0.8),
                    borderRadius: BorderRadius.circular(11),
                  ),
                  style: TextStyle(
                    color: AppColors.textPrimary(isDark),
                    fontSize: 13.5,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Text(
                      '所属科目分类',
                      style: TextStyle(
                        color: AppColors.textPrimary(isDark),
                        fontWeight: FontWeight.w600,
                        fontSize: 12.5,
                      ),
                    ),
                    const Spacer(),
                    GestureDetector(
                      onTap: () => setState(
                        () => _creatingCategory = !_creatingCategory,
                      ),
                      child: const Text(
                        '+ 新建分类',
                        style: TextStyle(
                          color: AppColors.accent,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],
                ),
                if (_creatingCategory) ...[
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: CupertinoTextField(
                          controller: _newCatCtrl,
                          placeholder: '输入新科目名称...',
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: isDark
                                ? Colors.black.withValues(alpha: 0.25)
                                : Colors.white.withValues(alpha: 0.8),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          style: TextStyle(
                            color: AppColors.textPrimary(isDark),
                            fontSize: 13,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      CupertinoButton(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        color: AppColors.accent,
                        borderRadius: BorderRadius.circular(10),
                        onPressed: _savingCategory ? null : _createCategory,
                        child: const Text(
                          '保存',
                          style: TextStyle(color: Colors.white, fontSize: 12.5),
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 8),
                if (_categories.isNotEmpty)
                  Wrap(
                    spacing: 7,
                    runSpacing: 7,
                    children: _categories.map((c) {
                      final selected = _selectedCategoryId == c.id;
                      return GestureDetector(
                        onTap: () => setState(() => _selectedCategoryId = c.id),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 11,
                            vertical: 6,
                          ),
                          decoration: BoxDecoration(
                            color: selected
                                ? AppColors.accent
                                : AppColors.accent.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(9),
                          ),
                          child: Text(
                            c.name,
                            style: TextStyle(
                              color: selected
                                  ? Colors.white
                                  : AppColors.textPrimary(isDark),
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                const SizedBox(height: 12),
                Text(
                  '资料简介（可选）',
                  style: TextStyle(
                    color: AppColors.textPrimary(isDark),
                    fontWeight: FontWeight.w600,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 7),
                CupertinoTextField(
                  controller: _descCtrl,
                  placeholder: '简单介绍适用课程、老师或内容亮点...',
                  maxLines: 3,
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: isDark
                        ? Colors.black.withValues(alpha: 0.25)
                        : Colors.white.withValues(alpha: 0.8),
                    borderRadius: BorderRadius.circular(11),
                  ),
                  style: TextStyle(
                    color: AppColors.textPrimary(isDark),
                    fontSize: 13.5,
                  ),
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: CupertinoButton.filled(
              borderRadius: BorderRadius.circular(14),
              padding: const EdgeInsets.symmetric(vertical: 13),
              onPressed: _uploading ? null : _submitUpload,
              child: _uploading
                  ? Text(
                      _uploadProgress >= 0.99
                          ? '服务器处理中，请稍候...'
                          : '上传中 ${(_uploadProgress * 100).toInt()}%...',
                      style: const TextStyle(fontSize: 14),
                    )
                  : const Text(
                      '确认上传并提交审核',
                      style: TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
