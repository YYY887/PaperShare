import 'dart:async';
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

    FocusScope.of(context).unfocus();
    setState(() {
      _uploading = true;
    });

    final dialogCtrl = _UploadDialogController();
    final rewardPoints = AppStateScope.of(context).publicConfig.uploadReward;
    bool dialogOpen = true;

    showGeneralDialog<void>(
      context: context,
      barrierDismissible: false,
      barrierLabel: 'upload_progress',
      barrierColor: Colors.black.withValues(alpha: 0.42),
      transitionDuration: const Duration(milliseconds: 220),
      pageBuilder: (ctx, _, _) => _UploadProgressDialog(
        controller: dialogCtrl,
        rewardPoints: rewardPoints,
        onDone: () {
          dialogOpen = false;
          Navigator.of(ctx).pop();
        },
      ),
      transitionBuilder: (ctx, anim, _, child) {
        final curved = CurvedAnimation(parent: anim, curve: Curves.easeOutBack);
        return FadeTransition(
          opacity: anim,
          child: ScaleTransition(
            scale: Tween<double>(begin: 0.92, end: 1.0).animate(curved),
            child: child,
          ),
        );
      },
    ).whenComplete(() {
      dialogOpen = false;
      dialogCtrl.dispose();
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
            final ratio = (sent / total).clamp(0.0, 1.0);
            dialogCtrl.updateNetworkProgress(ratio);
          }
        },
      );

      dialogCtrl.markCompleted();

      if (mounted) {
        setState(() {
          _pickedFile = null;
          _nameCtrl.clear();
          _descCtrl.clear();
        });
        _fetchUploadQuota();
      }
    } catch (e) {
      if (dialogOpen && mounted) {
        Navigator.of(context, rootNavigator: true).pop();
      }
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
    final topPad = MediaQuery.paddingOf(context).top + 48;
    final bottomPad = MediaQuery.paddingOf(context).bottom + 96;

    if (!appState.isLoggedIn) {
      return Padding(
        padding: EdgeInsets.fromLTRB(20, topPad + 24, 20, bottomPad),
        child: Center(
          child: Container(
            padding: const EdgeInsets.all(28),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: const Color(0xFFE5E7EB).withValues(alpha: 0.9),
              ),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.03),
                  blurRadius: 10,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 56,
                  height: 56,
                  decoration: const BoxDecoration(
                    color: Color(0xFFF3F4F6),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    CupertinoIcons.cloud_upload,
                    size: 26,
                    color: Color(0xFF111827),
                  ),
                ),
                const SizedBox(height: 14),
                const Text(
                  '登录后分享资料',
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF111827),
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  '上传 PDF 或 Word 学习资料，审核通过即可获得 ${appState.publicConfig.uploadReward} 积分',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 13.5,
                    height: 1.5,
                    color: Color(0xFF6B7280),
                  ),
                ),
                const SizedBox(height: 20),
                SizedBox(
                  width: double.infinity,
                  height: 46,
                  child: CupertinoButton(
                    color: const Color(0xFF111827),
                    borderRadius: BorderRadius.circular(12),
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

    return RepaintBoundary(
      child: RefreshIndicator(
        edgeOffset: topPad,
        onRefresh: () => Future.wait([
          _fetchCategories(),
          _fetchUploadQuota(),
        ]),
        child: SingleChildScrollView(
          controller: widget.scrollController,
          physics: const AlwaysScrollableScrollPhysics(
            parent: BouncingScrollPhysics(),
          ),
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          padding: EdgeInsets.fromLTRB(16, topPad + 6, 16, bottomPad),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Minimalist header row
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  child: Row(
                    children: [
                      const Text(
                        '分享资料',
                        style: TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                          color: Color(0xFF111827),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        '过审 +${appState.publicConfig.uploadReward} 积分',
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: Color(0xFF6B7280),
                        ),
                      ),
                      const Spacer(),
                      if (_quotaRemaining != null && _quotaLimit != null)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.9),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: const Color(0xFFE5E7EB),
                            ),
                          ),
                          child: Text(
                            '今日剩余 $_quotaRemaining/$_quotaLimit',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF374151),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),

                const SizedBox(height: 14),

                // 1. Clean File Picker Card
                GestureDetector(
                  onTap: _pickFile,
                  child: Container(
                    padding: EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: _pickedFile != null ? 14 : 24,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: const Color(0xFFE5E7EB).withValues(alpha: 0.9),
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.03),
                          blurRadius: 10,
                          offset: const Offset(0, 2),
                        ),
                      ],
                    ),
                    child: (_pickedFile != null && _pickedFile!.path != null)
                        ? Row(
                            children: [
                              Container(
                                width: 44,
                                height: 44,
                                decoration: BoxDecoration(
                                  color: isPdf
                                      ? const Color(0xFFFEF2F2)
                                      : const Color(0xFFEFF6FF),
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                alignment: Alignment.center,
                                child: Text(
                                  isPdf ? 'PDF' : 'DOC',
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                    color: isPdf
                                        ? const Color(0xFFEF4444)
                                        : const Color(0xFF2563EB),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      _pickedFile!.name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 14.5,
                                        fontWeight: FontWeight.w600,
                                        color: Color(0xFF111827),
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      Formatters.fileSize(
                                        File(_pickedFile!.path!).lengthSync(),
                                      ),
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        color: Color(0xFF6B7280),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 6,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFF3F4F6),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: const Text(
                                  '重选',
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w600,
                                    color: Color(0xFF374151),
                                  ),
                                ),
                              ),
                            ],
                          )
                        : Column(
                            children: [
                              Container(
                                width: 48,
                                height: 48,
                                decoration: const BoxDecoration(
                                  color: Color(0xFFF3F4F6),
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  CupertinoIcons.arrow_up_doc,
                                  size: 22,
                                  color: Color(0xFF111827),
                                ),
                              ),
                              const SizedBox(height: 10),
                              const Text(
                                '选择要分享的文件',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w600,
                                  color: Color(0xFF111827),
                                ),
                              ),
                              const SizedBox(height: 4),
                              const Text(
                                '支持 PDF · DOC · DOCX',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: Color(0xFF9CA3AF),
                                ),
                              ),
                            ],
                          ),
                  ),
                ),

                const SizedBox(height: 12),

                // 2. Minimalist Grouped Form Card
                Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: const Color(0xFFE5E7EB).withValues(alpha: 0.9),
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: 0.03),
                        blurRadius: 10,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 14, 16, 10),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              '资料标题',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF6B7280),
                              ),
                            ),
                            const SizedBox(height: 6),
                            CupertinoTextField(
                              controller: _nameCtrl,
                              placeholder: '例如：高数期末复习笔记（含历年真题）',
                              placeholderStyle: const TextStyle(
                                color: Color(0xFF9CA3AF),
                                fontSize: 14.5,
                              ),
                              padding: const EdgeInsets.symmetric(vertical: 6),
                              scrollPadding: const EdgeInsets.only(bottom: 140),
                              decoration: null,
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w500,
                                color: Color(0xFF111827),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const Padding(
                        padding: EdgeInsets.symmetric(horizontal: 16),
                        child: Divider(height: 1, color: Color(0xFFF1F5F9)),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              '科目分类',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF6B7280),
                              ),
                            ),
                            const SizedBox(height: 10),
                            SizedBox(
                              height: 32,
                              child: ListView(
                                scrollDirection: Axis.horizontal,
                                children: [
                                  ..._categories.map((c) {
                                    final selected =
                                        _selectedCategoryId == c.id;
                                    return Padding(
                                      padding: const EdgeInsets.only(right: 8),
                                      child: GestureDetector(
                                        onTap: () => setState(
                                          () => _selectedCategoryId = c.id,
                                        ),
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 12,
                                            vertical: 6,
                                          ),
                                          decoration: BoxDecoration(
                                            color: selected
                                                ? const Color(0xFF111827)
                                                : const Color(0xFFF3F4F6),
                                            borderRadius: BorderRadius.circular(
                                              AppRadius.pill,
                                            ),
                                          ),
                                          alignment: Alignment.center,
                                          child: Text(
                                            c.name,
                                            style: TextStyle(
                                              fontSize: 12.5,
                                              fontWeight: FontWeight.w600,
                                              color: selected
                                                  ? Colors.white
                                                  : const Color(0xFF374151),
                                            ),
                                          ),
                                        ),
                                      ),
                                    );
                                  }),
                                  GestureDetector(
                                    onTap: () => setState(
                                      () => _creatingCategory =
                                          !_creatingCategory,
                                    ),
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                        vertical: 6,
                                      ),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFF3F4F6),
                                        borderRadius: BorderRadius.circular(
                                          AppRadius.pill,
                                        ),
                                      ),
                                      alignment: Alignment.center,
                                      child: const Text(
                                        '+ 新建',
                                        style: TextStyle(
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w600,
                                          color: Color(0xFF2563EB),
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (_creatingCategory) ...[
                              const SizedBox(height: 10),
                              Row(
                                children: [
                                  Expanded(
                                    child: CupertinoTextField(
                                      controller: _newCatCtrl,
                                      placeholder: '输入新科目名称...',
                                      placeholderStyle: const TextStyle(
                                        color: Color(0xFF9CA3AF),
                                        fontSize: 13.5,
                                      ),
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                        vertical: 9,
                                      ),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFF8FAFC),
                                        borderRadius: BorderRadius.circular(10),
                                        border: Border.all(
                                          color: const Color(0xFFE5E7EB),
                                        ),
                                      ),
                                      style: AppText.body(isDark),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  CupertinoButton(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 14,
                                      vertical: 9,
                                    ),
                                    color: const Color(0xFF111827),
                                    borderRadius: BorderRadius.circular(10),
                                    onPressed: _savingCategory
                                        ? null
                                        : _createCategory,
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
                          ],
                        ),
                      ),
                      const Padding(
                        padding: EdgeInsets.symmetric(horizontal: 16),
                        child: Divider(height: 1, color: Color(0xFFF1F5F9)),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              '资料简介（可选）',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: Color(0xFF6B7280),
                              ),
                            ),
                            const SizedBox(height: 6),
                            CupertinoTextField(
                              controller: _descCtrl,
                              placeholder: '补充适用课程、老师或内容亮点...',
                              placeholderStyle: const TextStyle(
                                color: Color(0xFF9CA3AF),
                                fontSize: 14,
                              ),
                              minLines: 3,
                              maxLines: 5,
                              textAlignVertical: TextAlignVertical.top,
                              padding: const EdgeInsets.symmetric(vertical: 6),
                              scrollPadding: const EdgeInsets.only(bottom: 180),
                              decoration: null,
                              style: const TextStyle(
                                fontSize: 14.5,
                                color: Color(0xFF111827),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 18),

                // 3. Clean Submit Button
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: CupertinoButton(
                    color: const Color(0xFF111827),
                    borderRadius: BorderRadius.circular(14),
                    padding: EdgeInsets.zero,
                    onPressed: _uploading ? null : _submitUpload,
                    child: _uploading
                        ? const Text(
                            '正在上传...',
                            style: TextStyle(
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
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                  ),
                ),
                // Isolated keyboard spacer so typing/keyboard never gets covered or rebuilds form
                Builder(
                  builder: (ctx) => SizedBox(
                    height: MediaQuery.viewInsetsOf(ctx).bottom,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
    );
  }
}

class _UploadDialogController extends ChangeNotifier {
  double _networkRatio = 0;
  bool _completed = false;
  bool _disposed = false;

  double get networkRatio => _networkRatio;
  bool get completed => _completed;

  void updateNetworkProgress(double ratio) {
    if (_disposed) return;
    _networkRatio = ratio;
    notifyListeners();
  }

  void markCompleted() {
    if (_disposed) return;
    _completed = true;
    notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

class _UploadProgressDialog extends StatefulWidget {
  final _UploadDialogController controller;
  final int rewardPoints;
  final VoidCallback onDone;

  const _UploadProgressDialog({
    required this.controller,
    required this.rewardPoints,
    required this.onDone,
  });

  @override
  State<_UploadProgressDialog> createState() => _UploadProgressDialogState();
}

class _UploadProgressDialogState extends State<_UploadProgressDialog> {
  Timer? _timer;
  double _displayProgress = 0.02;
  bool _showThankYou = false;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onControllerChanged);
    _timer = Timer.periodic(const Duration(milliseconds: 100), (_) {
      if (!mounted) return;
      if (widget.controller.completed) {
        if (!_showThankYou) {
          setState(() => _displayProgress = 1.0);
          Future.delayed(const Duration(milliseconds: 280), () {
            if (mounted) {
              setState(() => _showThankYou = true);
            }
          });
        }
        _timer?.cancel();
        return;
      }

      // Map real network upload to 0..0.55, then creep smoothly toward 0.95
      final netTarget = (widget.controller.networkRatio * 0.55).clamp(0.02, 0.55);
      setState(() {
        if (widget.controller.networkRatio < 0.98) {
          _displayProgress += (netTarget - _displayProgress) * 0.25;
        } else {
          final target = _displayProgress < 0.55 ? 0.55 : 0.95;
          _displayProgress += (target - _displayProgress) * 0.035;
        }
      });
    });
  }

  void _onControllerChanged() {
    if (widget.controller.completed && mounted && !_showThankYou) {
      setState(() => _displayProgress = 1.0);
      Future.delayed(const Duration(milliseconds: 260), () {
        if (mounted) setState(() => _showThankYou = true);
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    widget.controller.removeListener(_onControllerChanged);
    super.dispose();
  }

  String get _stageText {
    if (_displayProgress < 0.55) return '正在上传资料...';
    if (_displayProgress < 0.80) return '服务器正在解析与校验文件...';
    return '正在生成内容摘要，即将完成...';
  }

  @override
  Widget build(BuildContext context) {
    final pct = (_displayProgress * 100).clamp(1, 100).toInt();

    return Center(
      child: Material(
        color: Colors.transparent,
        child: Container(
          width: 300,
          padding: const EdgeInsets.fromLTRB(24, 26, 24, 22),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(20),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.12),
                blurRadius: 24,
                offset: const Offset(0, 10),
              ),
            ],
          ),
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 260),
            switchInCurve: Curves.easeOutCubic,
            child: _showThankYou
                ? Column(
                    key: const ValueKey('done'),
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 56,
                        height: 56,
                        decoration: const BoxDecoration(
                          color: Color(0xFFECFDF5),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          CupertinoIcons.checkmark_alt_circle_fill,
                          size: 34,
                          color: Color(0xFF10B981),
                        ),
                      ),
                      const SizedBox(height: 14),
                      const Text(
                        '感谢你的分享！',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w700,
                          color: Color(0xFF111827),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        '资料已提交审核，审核通过后将自动奖励 ${widget.rewardPoints} 积分',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 13.5,
                          height: 1.5,
                          color: Color(0xFF6B7280),
                        ),
                      ),
                      const SizedBox(height: 20),
                      SizedBox(
                        width: double.infinity,
                        height: 44,
                        child: CupertinoButton(
                          padding: EdgeInsets.zero,
                          color: const Color(0xFF111827),
                          borderRadius: BorderRadius.circular(12),
                          onPressed: widget.onDone,
                          child: const Text(
                            '完成',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 14.5,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ),
                    ],
                  )
                : Column(
                    key: const ValueKey('uploading'),
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      SizedBox(
                        width: 64,
                        height: 64,
                        child: Stack(
                          alignment: Alignment.center,
                          children: [
                            CircularProgressIndicator(
                              value: _displayProgress,
                              strokeWidth: 4.5,
                              color: const Color(0xFF111827),
                              backgroundColor: const Color(0xFFF3F4F6),
                            ),
                            Text(
                              '$pct%',
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: Color(0xFF111827),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        _stageText,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF111827),
                        ),
                      ),
                      const SizedBox(height: 12),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(999),
                        child: LinearProgressIndicator(
                          value: _displayProgress,
                          minHeight: 5,
                          color: const Color(0xFF111827),
                          backgroundColor: const Color(0xFFF3F4F6),
                        ),
                      ),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}
