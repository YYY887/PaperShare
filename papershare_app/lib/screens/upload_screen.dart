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
            padding: const EdgeInsets.all(AppSpacing.xl),
            decoration: BoxDecoration(
              color: AppColors.cardBg(isDark),
              borderRadius: BorderRadius.circular(AppRadius.card),
              border: Border.all(color: AppColors.cardBorder(isDark)),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  CupertinoIcons.cloud_upload_fill,
                  size: 42,
                  color: AppColors.primary,
                ),
                const SizedBox(height: AppSpacing.md),
                Text('登录后上传资料', style: AppText.title(isDark)),
                const SizedBox(height: 6),
                Text(
                  '分享 PDF / Word 学习资料，审核通过即可获得 ${appState.publicConfig.uploadReward} 积分奖励！',
                  textAlign: TextAlign.center,
                  style: AppText.body(
                    isDark,
                    color: AppColors.textSecondary(isDark),
                  ),
                ),
                const SizedBox(height: AppSpacing.lg),
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: CupertinoButton(
                    color: AppColors.actionPressed,
                    borderRadius: BorderRadius.circular(AppRadius.pill),
                    padding: EdgeInsets.zero,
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
                        fontSize: 15,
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

    final isPdf =
        (_pickedFile?.name.toLowerCase().endsWith('.pdf') ?? false);
    final fileColor = isPdf ? AppColors.danger : AppColors.primary;

    return SingleChildScrollView(
      controller: widget.scrollController,
      padding: EdgeInsets.fromLTRB(
        AppSpacing.lg,
        topPad + 6,
        AppSpacing.lg,
        bottomPad,
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 560),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Text('上传分享资料', style: AppText.title(isDark)),
                  const Spacer(),
                  if (_quotaRemaining != null && _quotaLimit != null)
                    Text(
                      '今日额度 $_quotaRemaining/$_quotaLimit',
                      style: AppText.caption(
                        isDark,
                        color: AppColors.primaryText(isDark),
                        weight: FontWeight.w600,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 6),
              if (_quotaRemaining != null &&
                  _quotaLimit != null &&
                  _quotaLimit! > 0) ...[
                ClipRRect(
                  borderRadius: BorderRadius.circular(AppRadius.chip),
                  child: LinearProgressIndicator(
                    value: (_quotaRemaining! / _quotaLimit!).clamp(0.0, 1.0),
                    minHeight: 4,
                    color: AppColors.primary,
                    backgroundColor: AppColors.primary.withValues(alpha: 0.15),
                  ),
                ),
                const SizedBox(height: 8),
              ],
              Text(
                '仅支持 .pdf / .doc / .docx 格式，审核通过奖励 ${appState.publicConfig.uploadReward} 积分',
                style: AppText.caption(isDark),
              ),
              const SizedBox(height: AppSpacing.md),

              // Selected file card or picker dropzone (DESIGN.md §6.4)
              if (_pickedFile != null && _pickedFile!.path != null)
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.cardBg(isDark),
                    borderRadius: BorderRadius.circular(AppRadius.card),
                    border: Border.all(
                      color: AppColors.action.withValues(alpha: 0.45),
                    ),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 42,
                        height: 42,
                        decoration: BoxDecoration(
                          color: fileColor.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(AppRadius.input),
                        ),
                        child: Icon(
                          CupertinoIcons.doc_text_fill,
                          color: fileColor,
                          size: 22,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _pickedFile!.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppText.headline(isDark),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              Formatters.fileSize(
                                File(_pickedFile!.path!).lengthSync(),
                              ),
                              style: AppText.caption(isDark),
                            ),
                          ],
                        ),
                      ),
                      CupertinoButton(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 6,
                        ),
                        onPressed: _pickFile,
                        child: Text(
                          '更换',
                          style: AppText.caption(
                            isDark,
                            color: AppColors.primaryText(isDark),
                            weight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                )
              else
                GestureDetector(
                  onTap: _pickFile,
                  child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.symmetric(
                      vertical: 24,
                      horizontal: AppSpacing.lg,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.cardBg(isDark),
                      borderRadius: BorderRadius.circular(AppRadius.card),
                      border: Border.all(
                        color: AppColors.primary.withValues(alpha: 0.42),
                        width: 1.4,
                      ),
                    ),
                    child: Column(
                      children: [
                        const Icon(
                          CupertinoIcons.cloud_upload,
                          size: 34,
                          color: AppColors.primary,
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        Text(
                          '点击选择 PDF 或 Word 文档',
                          textAlign: TextAlign.center,
                          style: AppText.headline(isDark),
                        ),
                      ],
                    ),
                  ),
                ),

              const SizedBox(height: AppSpacing.md),

              Container(
                padding: const EdgeInsets.all(AppSpacing.lg),
                decoration: BoxDecoration(
                  color: AppColors.cardBg(isDark),
                  borderRadius: BorderRadius.circular(AppRadius.card),
                  border: Border.all(color: AppColors.cardBorder(isDark)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '资料标题',
                      style: AppText.body(isDark, weight: FontWeight.w600),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    CupertinoTextField(
                      controller: _nameCtrl,
                      placeholder: '例如：高数期末复习笔记（含历年真题）',
                      placeholderStyle: const TextStyle(
                        color: Color(0xFF94A3B8),
                        fontSize: 14,
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 13,
                      ),
                      prefix: Padding(
                        padding: const EdgeInsets.only(left: 12),
                        child: Icon(
                          CupertinoIcons.textformat,
                          size: 17,
                          color: AppColors.primary.withValues(alpha: 0.75),
                        ),
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF6F9FC),
                        borderRadius: BorderRadius.circular(AppRadius.input),
                        border: Border.all(
                          color: AppColors.primary.withValues(alpha: 0.28),
                          width: 1.2,
                        ),
                      ),
                      style: AppText.body(isDark),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      '所属科目分类',
                      style: AppText.body(isDark, weight: FontWeight.w600),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    // Horizontal pills + "+ 新建" at the end (DESIGN.md §6.4)
                    SizedBox(
                      height: 34,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        children: [
                          ..._categories.map((c) {
                            final selected = _selectedCategoryId == c.id;
                            return Padding(
                              padding: const EdgeInsets.only(right: 8),
                              child: GestureDetector(
                                onTap: () =>
                                    setState(() => _selectedCategoryId = c.id),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    color: selected
                                        ? AppColors.primary
                                        : AppColors.primary
                                            .withValues(alpha: 0.11),
                                    borderRadius:
                                        BorderRadius.circular(AppRadius.pill),
                                  ),
                                  alignment: Alignment.center,
                                  child: Text(
                                    c.name,
                                    style: AppText.caption(
                                      isDark,
                                      color: selected
                                          ? Colors.white
                                          : AppColors.textPrimary(isDark),
                                      weight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                              ),
                            );
                          }),
                          GestureDetector(
                            onTap: () => setState(
                              () => _creatingCategory = !_creatingCategory,
                            ),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 6,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.action.withValues(alpha: 0.12),
                                borderRadius:
                                    BorderRadius.circular(AppRadius.pill),
                              ),
                              alignment: Alignment.center,
                              child: Text(
                                '+ 新建',
                                style: AppText.caption(
                                  isDark,
                                  color: AppColors.actionPressed,
                                  weight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (_creatingCategory) ...[
                      const SizedBox(height: AppSpacing.sm),
                      Row(
                        children: [
                          Expanded(
                            child: CupertinoTextField(
                              controller: _newCatCtrl,
                              placeholder: '输入新科目名称...',
                              placeholderStyle: const TextStyle(
                                color: Color(0xFF94A3B8),
                                fontSize: 13.5,
                              ),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 10,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(0xFFF6F9FC),
                                borderRadius:
                                    BorderRadius.circular(AppRadius.input),
                                border: Border.all(
                                  color:
                                      AppColors.primary.withValues(alpha: 0.28),
                                  width: 1.2,
                                ),
                              ),
                              style: AppText.body(isDark),
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          CupertinoButton(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 8,
                            ),
                            color: AppColors.actionPressed,
                            borderRadius:
                                BorderRadius.circular(AppRadius.input),
                            onPressed: _savingCategory ? null : _createCategory,
                            child: const Text(
                              '保存',
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                    const SizedBox(height: AppSpacing.md),
                    Text(
                      '资料简介（可选）',
                      style: AppText.body(isDark, weight: FontWeight.w600),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    CupertinoTextField(
                      controller: _descCtrl,
                      placeholder: '简单介绍适用课程、老师或内容亮点...',
                      placeholderStyle: const TextStyle(
                        color: Color(0xFF94A3B8),
                        fontSize: 14,
                      ),
                      minLines: 4,
                      maxLines: 6,
                      textAlignVertical: TextAlignVertical.top,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFFF6F9FC),
                        borderRadius: BorderRadius.circular(AppRadius.input),
                        border: Border.all(
                          color: AppColors.primary.withValues(alpha: 0.28),
                          width: 1.2,
                        ),
                      ),
                      style: AppText.body(isDark),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: AppSpacing.lg),
              SizedBox(
                width: double.infinity,
                height: 48,
                child: CupertinoButton(
                  color: AppColors.actionPressed,
                  borderRadius: BorderRadius.circular(AppRadius.pill),
                  padding: EdgeInsets.zero,
                  onPressed: _uploading ? null : _submitUpload,
                  child: _uploading
                      ? Text(
                          _uploadProgress >= 0.99
                              ? '服务器处理中，请稍候...'
                              : '上传中 ${(_uploadProgress * 100).toInt()}%...',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                          ),
                        )
                      : const Text(
                          '确认上传并提交审核',
                          style: TextStyle(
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
      ),
    );
  }
}
