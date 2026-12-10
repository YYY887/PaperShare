import 'dart:async';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/api_client.dart';
import '../core/constants.dart';
import '../core/cover_cache.dart';
import '../models/file_item.dart';
import '../state/app_state.dart';
import '../widgets/file_card.dart';
import '../widgets/glass_backdrop.dart';
import '../widgets/state_view.dart';
import 'file_detail_screen.dart';

class ForumHomeScreen extends StatefulWidget {
  final ScrollController scrollController;

  const ForumHomeScreen({super.key, required this.scrollController});

  @override
  State<ForumHomeScreen> createState() => _ForumHomeScreenState();
}

class _ForumHomeScreenState extends State<ForumHomeScreen> {
  static const int _recommendId = -1;
  static const int _allId = 0;
  static const String _historyPrefsKey = 'forum_search_history';

  final TextEditingController _searchController = TextEditingController();
  final ScrollController _categoryScrollController = ScrollController();
  Timer? _debounce;

  List<CategoryItem> _categories = [];
  List<AnnouncementItem> _announcements = [];
  List<FileItem> _files = [];
  List<String> _searchHistory = [];

  int _selectedCategoryId = _recommendId;
  int _slideDirection = 1;
  int _sortMode = 0; // 0: 默认, 1: 最多下载, 2: 最多点赞
  String _searchQuery = '';
  bool _searchFocused = false;
  bool _loading = true;
  bool _loadingMore = false;
  bool _hasMore = true;
  bool _announcementDismissed = false;
  String? _error;

  bool _initializedFromCache = false;

  @override
  void initState() {
    super.initState();
    widget.scrollController.addListener(_onScroll);
    _loadSearchHistory();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initializedFromCache) {
      _initializedFromCache = true;
      final appState = AppStateScope.of(context);
      _categories = List.of(appState.cachedCategories);
      _announcements = List.of(appState.cachedAnnouncements);
      final cachedFiles = appState.getCachedFiles(_selectedCategoryId);
      if (cachedFiles != null && cachedFiles.isNotEmpty) {
        _files = List.of(cachedFiles);
        _loading = false;
      }
      _initialLoad(silent: _files.isNotEmpty);
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    _categoryScrollController.dispose();
    widget.scrollController.removeListener(_onScroll);
    super.dispose();
  }

  Future<void> _loadSearchHistory() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getStringList(_historyPrefsKey);
    if (saved != null && mounted) {
      setState(() => _searchHistory = saved);
    }
  }

  Future<void> _saveSearchHistory(String raw) async {
    final q = raw.trim();
    if (q.isEmpty) return;
    final updated = [q, ..._searchHistory.where((e) => e != q)];
    if (updated.length > 10) updated.removeRange(10, updated.length);
    setState(() => _searchHistory = updated);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setStringList(_historyPrefsKey, updated);
  }

  Future<void> _clearSearchHistory() async {
    setState(() => _searchHistory = []);
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_historyPrefsKey);
  }

  void _applyHistoryQuery(String q) {
    _debounce?.cancel();
    _searchController.text = q;
    _searchController.selection = TextSelection.fromPosition(
      TextPosition(offset: q.length),
    );
    FocusScope.of(context).unfocus();
    setState(() {
      _searchFocused = false;
      _searchQuery = q;
      if (_selectedCategoryId == _recommendId) {
        _selectedCategoryId = _allId;
      }
    });
    _saveSearchHistory(q);
    _fetchFiles(refresh: true);
  }

  List<int> get _orderedCategoryIds => [
        _recommendId,
        _allId,
        ..._categories.map((c) => c.id),
      ];

  void _switchCategoryBySwipe(DragEndDetails details) {
    final velocity = details.primaryVelocity ?? 0;
    if (velocity.abs() < 260) return;
    final ids = _orderedCategoryIds;
    final currentIndex = ids.indexOf(_selectedCategoryId);
    if (currentIndex < 0) return;
    final nextIndex = velocity < 0 ? currentIndex + 1 : currentIndex - 1;
    if (nextIndex < 0 || nextIndex >= ids.length) return;
    _selectCategory(ids[nextIndex]);
  }

  void _onScroll() {
    if (_selectedCategoryId == _recommendId || _loadingMore || !_hasMore) {
      return;
    }
    final pos = widget.scrollController.position;
    if (pos.pixels >= pos.maxScrollExtent - 260) {
      _loadMore();
    }
  }

  Future<void> _initialLoad({bool silent = false}) async {
    await Future.wait([
      _fetchCategories(),
      _fetchAnnouncements(),
      _fetchFiles(refresh: true, silent: silent),
    ]);
  }

  Future<void> _fetchCategories() async {
    try {
      final resp = await ApiClient.instance.dio.get('/categories/');
      if (resp.data is List && mounted) {
        final raw = resp.data as List;
        final parsed = raw
            .whereType<Map<String, dynamic>>()
            .map(CategoryItem.fromJson)
            .toList();
        AppStateScope.of(context).saveCategoriesCache(raw, parsed);
        setState(() => _categories = parsed);
      }
    } catch (_) {}
  }

  Future<void> _fetchAnnouncements() async {
    try {
      final resp = await ApiClient.instance.dio.get('/admin/announcements/public');
      if (resp.data is List && mounted) {
        final raw = resp.data as List;
        final parsed = raw
            .whereType<Map<String, dynamic>>()
            .map(AnnouncementItem.fromJson)
            .toList();
        AppStateScope.of(context).saveAnnouncementsCache(raw, parsed);
        setState(() => _announcements = parsed);
      }
    } catch (_) {}
  }

  Future<void> _fetchFiles({
    bool refresh = false,
    bool silent = false,
    bool checkCovers = false,
  }) async {
    final previousFiles = List<FileItem>.of(_files);
    if (refresh && !silent) {
      setState(() {
        _loading = true;
        _error = null;
        _hasMore = true;
      });
    }

    try {
      List<dynamic> rawList = [];
      List<FileItem> items = [];
      if (_selectedCategoryId == _recommendId && _searchQuery.trim().isEmpty) {
        final resp = await ApiClient.instance.dio.get(
          '/recommendations/files',
          queryParameters: {'top_k': 20},
        );
        if (resp.data is List) {
          rawList = resp.data as List;
          items = rawList
              .whereType<Map<String, dynamic>>()
              .map(FileItem.fromJson)
              .toList();
        }
        _hasMore = false;
      } else {
        final query = <String, dynamic>{
          'skip': refresh ? 0 : _files.length,
          'limit': _searchQuery.trim().isNotEmpty ? 50 : AppConstants.pageSize,
          'status': 'approved',
        };
        if (_selectedCategoryId > 0) {
          query['category_id'] = _selectedCategoryId;
        }
        final trimmedSearch = _searchQuery.trim();
        // Send first keyword to backend when single-word, or fetch broader pool for multi-token/fuzzy matching
        if (trimmedSearch.isNotEmpty && !trimmedSearch.contains(' ') && trimmedSearch.length <= 4) {
          query['search'] = trimmedSearch;
        }
        final resp = await ApiClient.instance.dio.get(
          '/files/',
          queryParameters: query,
        );
        if (resp.data is List) {
          rawList = resp.data as List;
          items = rawList
              .whereType<Map<String, dynamic>>()
              .map(FileItem.fromJson)
              .toList();
        }
        if (trimmedSearch.isNotEmpty) {
          items = _applyFuzzyFilter(items, trimmedSearch);
          _hasMore = false;
        } else {
          _hasMore = items.length >= AppConstants.pageSize;
        }
      }

      if (mounted) {
        if (refresh && _searchQuery.trim().isEmpty) {
          AppStateScope.of(context).saveFilesCache(
            _selectedCategoryId,
            rawList,
            items,
          );
        }
        setState(() {
          if (refresh) {
            _files = items;
          } else {
            _files.addAll(items);
          }
          _loading = false;
          _loadingMore = false;
          _error = null;
        });

        if (refresh && checkCovers && items.isNotEmpty) {
          final coverUpdated =
              await CoverCache.refreshChangedCovers(items, previousFiles);
          if (coverUpdated && mounted) {
            setState(() {});
          }
        }
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          if (_files.isEmpty) {
            _error = ApiClient.extractErrorMessage(e);
          }
          _loading = false;
          _loadingMore = false;
        });
      }
    }
  }

  void _selectCategory(int categoryId) {
    final ids = _orderedCategoryIds;
    final oldIdx = ids.indexOf(_selectedCategoryId);
    final newIdx = ids.indexOf(categoryId);
    final cached = AppStateScope.of(context).getCachedFiles(categoryId);
    setState(() {
      if (oldIdx >= 0 && newIdx >= 0 && newIdx != oldIdx) {
        _slideDirection = newIdx > oldIdx ? 1 : -1;
      }
      _selectedCategoryId = categoryId;
      if (cached != null && _searchQuery.trim().isEmpty) {
        _files = List.of(cached);
        _loading = false;
      }
    });
    if (newIdx >= 0 && _categoryScrollController.hasClients) {
      final targetOffset = (newIdx * 76.0 - 60.0).clamp(
        0.0,
        _categoryScrollController.position.maxScrollExtent,
      );
      _categoryScrollController.animateTo(
        targetOffset,
        duration: const Duration(milliseconds: 240),
        curve: Curves.easeOut,
      );
    }
    _fetchFiles(
      refresh: true,
      silent: cached != null && _searchQuery.trim().isEmpty,
    );
  }

  List<FileItem> _applyFuzzyFilter(List<FileItem> source, String query) {
    final q = query.toLowerCase().trim();
    if (q.isEmpty) return source;
    final tokens = q.split(RegExp(r'\s+')).where((t) => t.isNotEmpty).toList();

    int scoreItem(FileItem f) {
      final name = f.name.toLowerCase();
      final desc = (f.description ?? '').toLowerCase();
      final cat = (f.category ?? '').toLowerCase();
      final uploader = f.uploaderName.toLowerCase();
      final combined = '$name $cat $desc $uploader';

      if (name.contains(q)) return 100;
      if (tokens.length > 1 && tokens.every((t) => combined.contains(t))) {
        return 80;
      }
      if (combined.contains(q)) return 60;
      if (_isSubsequence(q.replaceAll(' ', ''), name)) return 40;
      if (_isSubsequence(q.replaceAll(' ', ''), combined)) return 20;
      return 0;
    }

    final scored = <({FileItem item, int score})>[];
    for (final f in source) {
      final s = scoreItem(f);
      if (s > 0) scored.add((item: f, score: s));
    }
    scored.sort((a, b) => b.score.compareTo(a.score));
    return scored.map((e) => e.item).toList();
  }

  bool _isSubsequence(String needle, String haystack) {
    if (needle.isEmpty) return true;
    int i = 0;
    for (int j = 0; j < haystack.length && i < needle.length; j++) {
      if (haystack[j] == needle[i]) i++;
    }
    return i == needle.length;
  }

  List<FileItem> get _displayFiles {
    if (_sortMode == 0) return _files;
    final copy = List<FileItem>.of(_files);
    if (_sortMode == 1) {
      copy.sort((a, b) => b.downloadCount.compareTo(a.downloadCount));
    } else if (_sortMode == 2) {
      copy.sort((a, b) => b.likeCount.compareTo(a.likeCount));
    }
    return copy;
  }

  Future<void> _loadMore() async {
    setState(() => _loadingMore = true);
    await _fetchFiles(refresh: false);
  }

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (!mounted) return;
      setState(() {
        _searchQuery = value;
        if (value.trim().isNotEmpty && _selectedCategoryId == _recommendId) {
          _selectedCategoryId = _allId;
        }
      });
      _fetchFiles(refresh: true);
    });
  }

  void _showAnnouncementSheet(AnnouncementItem item, bool isDark) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => Container(
        margin: const EdgeInsets.all(14),
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          color: isDark ? const Color(0xFF1E293B) : Colors.white,
          borderRadius: BorderRadius.circular(24),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(
                  CupertinoIcons.speaker_2_fill,
                  color: AppColors.accent,
                  size: 20,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    item.title,
                    style: TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary(isDark),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              item.content,
              style: TextStyle(
                fontSize: 14,
                height: 1.55,
                color: AppColors.textSecondary(isDark),
              ),
            ),
            if (item.copyableText.isNotEmpty) ...[
              const SizedBox(height: 14),
              GestureDetector(
                onTap: () {
                  Clipboard.setData(ClipboardData(text: item.copyableText));
                  Navigator.pop(ctx);
                  showAppToast(context, '已复制: ${item.copyableText}');
                },
                child: Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.accent.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          item.copyableText,
                          style: const TextStyle(
                            color: AppColors.accent,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const Icon(
                        CupertinoIcons.doc_on_doc,
                        color: AppColors.accent,
                        size: 18,
                      ),
                    ],
                  ),
                ),
              ),
            ],
            const SizedBox(height: 16),
            SizedBox(
              width: double.infinity,
              child: CupertinoButton.filled(
                borderRadius: BorderRadius.circular(14),
                onPressed: () => Navigator.pop(ctx),
                child: const Text('知道了'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final isDark = appState.isDark;
    final topPad = MediaQuery.paddingOf(context).top + 56;
    final bottomPad = MediaQuery.paddingOf(context).bottom + 96;

    final showHistory = _searchFocused && _searchHistory.isNotEmpty;
    final headerHeight = topPad + 98 + (showHistory ? 36.0 : 0.0);

    return GestureDetector(
      behavior: HitTestBehavior.translucent,
      onHorizontalDragEnd: _switchCategoryBySwipe,
      child: RefreshIndicator(
        onRefresh: () => _fetchFiles(
          refresh: true,
          silent: _files.isNotEmpty,
          checkCovers: true,
        ),
        edgeOffset: topPad,
        child: CustomScrollView(
          controller: widget.scrollController,
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          physics: const AlwaysScrollableScrollPhysics(
            parent: BouncingScrollPhysics(),
          ),
          slivers: [
            SliverPersistentHeader(
              pinned: true,
              delegate: _PinnedSearchHeaderDelegate(
                height: headerHeight,
                topPad: topPad,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Focus(
                      onFocusChange: (hasFocus) {
                        if (mounted && _searchFocused != hasFocus) {
                          setState(() => _searchFocused = hasFocus);
                        }
                      },
                      child: GlassSearchBar(
                        controller: _searchController,
                        placeholder: '搜索课程资料、试卷、笔记...',
                        useOwnLayer: true,
                        settings: AppColors.glassSettings(isDark),
                        onChanged: _onSearchChanged,
                        onSubmitted: (v) {
                          _saveSearchHistory(v);
                          _onSearchChanged(v);
                          FocusScope.of(context).unfocus();
                        },
                      ),
                    ),
                    if (showHistory)
                      Padding(
                        padding: const EdgeInsets.only(top: 8),
                        child: SizedBox(
                          height: 28,
                          child: Row(
                            children: [
                              Icon(
                                CupertinoIcons.clock,
                                size: 13,
                                color: AppColors.textSecondary(isDark),
                              ),
                              const SizedBox(width: 4),
                              Expanded(
                                child: ListView.separated(
                                  scrollDirection: Axis.horizontal,
                                  itemCount: _searchHistory.length,
                                  separatorBuilder: (_, _) =>
                                      const SizedBox(width: 6),
                                  itemBuilder: (context, idx) {
                                    final item = _searchHistory[idx];
                                    return GestureDetector(
                                      onTap: () => _applyHistoryQuery(item),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 10,
                                          vertical: 4,
                                        ),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFFF3F4F6),
                                          borderRadius: BorderRadius.circular(
                                            AppRadius.pill,
                                          ),
                                        ),
                                        alignment: Alignment.center,
                                        child: Text(
                                          item,
                                          style: AppText.caption(
                                            isDark,
                                            color: AppColors.textPrimary(isDark),
                                          ),
                                        ),
                                      ),
                                    );
                                  },
                                ),
                              ),
                              GestureDetector(
                                onTap: _clearSearchHistory,
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 6,
                                  ),
                                  child: Text(
                                    '清空',
                                    style: AppText.caption(
                                      isDark,
                                      color: AppColors.textSecondary(isDark),
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 34,
                      child: ShaderMask(
                        shaderCallback: (Rect bounds) {
                          return const LinearGradient(
                            begin: Alignment.centerLeft,
                            end: Alignment.centerRight,
                            colors: [
                              Colors.white,
                              Colors.white,
                              Colors.transparent,
                            ],
                            stops: [0.0, 0.90, 1.0],
                          ).createShader(bounds);
                        },
                        blendMode: BlendMode.dstIn,
                        child: ListView(
                          controller: _categoryScrollController,
                          scrollDirection: Axis.horizontal,
                          padding: const EdgeInsets.only(right: 18),
                          children: [
                            _CategoryPill(
                              label: '推荐',
                              icon: CupertinoIcons.sparkles,
                              selected: _selectedCategoryId == _recommendId,
                              isDark: isDark,
                              onTap: () => _selectCategory(_recommendId),
                            ),
                            const SizedBox(width: AppSpacing.sm),
                            _CategoryPill(
                              label: '全部',
                              icon: CupertinoIcons.square_grid_2x2,
                              selected: _selectedCategoryId == _allId,
                              isDark: isDark,
                              onTap: () => _selectCategory(_allId),
                            ),
                            ..._categories.map(
                              (cat) => Padding(
                                padding: const EdgeInsets.only(
                                  left: AppSpacing.sm,
                                ),
                                child: _CategoryPill(
                                  label: cat.name,
                                  selected: _selectedCategoryId == cat.id,
                                  isDark: isDark,
                                  onTap: () => _selectCategory(cat.id),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
              sliver: SliverToBoxAdapter(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                          if (_announcements.isNotEmpty &&
                              !_announcementDismissed) ...[
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: AppSpacing.md,
                                vertical: 9,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(0xFFF6F7F9),
                                borderRadius:
                                    BorderRadius.circular(AppRadius.input),
                                border: Border.all(
                                  color: const Color(0xFFE5E7EB),
                                ),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    CupertinoIcons.speaker_2,
                                    color: Color(0xFF111827),
                                    size: 15,
                                  ),
                                  const SizedBox(width: AppSpacing.sm),
                                  Expanded(
                                    child: GestureDetector(
                                      onTap: () => _showAnnouncementSheet(
                                        _announcements.first,
                                        isDark,
                                      ),
                                      child: Text(
                                        '${_announcements.first.title}：${_announcements.first.content}',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: AppText.caption(
                                          isDark,
                                          color: AppColors.textPrimary(isDark),
                                        ),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 6),
                                  GestureDetector(
                                    onTap: () => setState(
                                      () => _announcementDismissed = true,
                                    ),
                                    child: Icon(
                                      CupertinoIcons.xmark,
                                      size: 13,
                                      color: AppColors.textSecondary(isDark),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: AppSpacing.md),
                          ],
                          Row(
                            children: [
                              Text(
                                '共 ${_displayFiles.length} 份资料',
                                style: AppText.caption(isDark),
                              ),
                              const Spacer(),
                              _SortChip(
                                label: '默认',
                                active: _sortMode == 0,
                                isDark: isDark,
                                onTap: () => setState(() => _sortMode = 0),
                              ),
                              const SizedBox(width: 6),
                              _SortChip(
                                label: '热门下载',
                                active: _sortMode == 1,
                                isDark: isDark,
                                onTap: () => setState(() => _sortMode = 1),
                              ),
                              const SizedBox(width: 6),
                              _SortChip(
                                label: '最多点赞',
                                active: _sortMode == 2,
                                isDark: isDark,
                                onTap: () => setState(() => _sortMode = 2),
                              ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.md),
                        ],
                      ),
                    ),
                  ),

          // Body list (Skeleton / Error / Empty / Animated 2-Col Grid)
          if (_loading)
            SliverPadding(
              padding: EdgeInsets.fromLTRB(16, 0, 16, bottomPad),
              sliver: ForumSkeletonGrid(isDark: isDark),
            )
          else
            SliverToBoxAdapter(
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 260),
                switchInCurve: Curves.easeOutCubic,
                switchOutCurve: Curves.easeInCubic,
                transitionBuilder: (child, anim) {
                  final offsetAnim = Tween<Offset>(
                    begin: Offset(_slideDirection * 0.14, 0),
                    end: Offset.zero,
                  ).animate(anim);
                  return FadeTransition(
                    opacity: anim,
                    child: SlideTransition(
                      position: offsetAnim,
                      child: child,
                    ),
                  );
                },
                child: KeyedSubtree(
                  key: ValueKey('cat_$_selectedCategoryId'),
                  child: _error != null
                      ? Padding(
                          padding: EdgeInsets.fromLTRB(16, 40, 16, bottomPad),
                          child: StateView.error(
                            isDark: isDark,
                            message: _error!,
                            onRetry: () => _fetchFiles(refresh: true),
                          ),
                        )
                      : _files.isEmpty
                          ? Padding(
                              padding:
                                  EdgeInsets.fromLTRB(16, 40, 16, bottomPad),
                              child: StateView.empty(
                                isDark: isDark,
                                message: '暂无匹配的资料',
                              ),
                            )
                          : Padding(
                              padding: EdgeInsets.fromLTRB(16, 0, 16, bottomPad),
                              child: GridView.builder(
                                shrinkWrap: true,
                                physics: const NeverScrollableScrollPhysics(),
                                padding: EdgeInsets.zero,
                                gridDelegate:
                                    const SliverGridDelegateWithFixedCrossAxisCount(
                                  crossAxisCount: 2,
                                  crossAxisSpacing: 12,
                                  mainAxisSpacing: 12,
                                  childAspectRatio: 0.72,
                                ),
                                itemCount: _displayFiles.length,
                                itemBuilder: (context, index) {
                                  final file = _displayFiles[index];
                                  return FileCard(
                                    file: file,
                                    isDark: isDark,
                                    isLiked: appState.likedIds.contains(file.id),
                                    onTap: () async {
                                      if (_searchQuery.trim().isNotEmpty) {
                                        _saveSearchHistory(_searchQuery);
                                      }
                                      await Navigator.of(context).push(
                                        CupertinoPageRoute(
                                          builder: (_) => FileDetailScreen(
                                            initialFile: file,
                                          ),
                                        ),
                                      );
                                      if (mounted) setState(() {});
                                    },
                                  );
                                },
                              ),
                            ),
                ),
              ),
            ),
          if (_loadingMore)
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.only(bottom: 96),
                child: Center(child: CupertinoActivityIndicator()),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PinnedSearchHeaderDelegate extends SliverPersistentHeaderDelegate {
  final double height;
  final double topPad;
  final Widget child;

  _PinnedSearchHeaderDelegate({
    required this.height,
    required this.topPad,
    required this.child,
  });

  @override
  double get minExtent => height;

  @override
  double get maxExtent => height;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) {
    final isPinned = shrinkOffset > 2 || overlapsContent;
    return Container(
      height: height,
      padding: EdgeInsets.fromLTRB(16, topPad + 4, 16, 6),
      decoration: BoxDecoration(
        color: isPinned
            ? Colors.white.withValues(alpha: 0.94)
            : Colors.transparent,
      ),
      child: child,
    );
  }

  @override
  bool shouldRebuild(covariant _PinnedSearchHeaderDelegate oldDelegate) {
    return oldDelegate.height != height ||
        oldDelegate.topPad != topPad ||
        oldDelegate.child != child;
  }
}

class _SortChip extends StatelessWidget {
  final String label;
  final bool active;
  final bool isDark;
  final VoidCallback onTap;

  const _SortChip({
    required this.label,
    required this.active,
    required this.isDark,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
        decoration: BoxDecoration(
          color: active
              ? const Color(0xFFF3F4F6)
              : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
        ),
        child: Text(
          label,
          style: AppText.caption(
            isDark,
            color: active
                ? const Color(0xFF111827)
                : const Color(0xFF6B7280),
            weight: active ? FontWeight.w700 : FontWeight.w500,
          ),
        ),
      ),
    );
  }
}

class _CategoryPill extends StatelessWidget {
  final String label;
  final IconData? icon;
  final bool selected;
  final bool isDark;
  final VoidCallback onTap;

  const _CategoryPill({
    required this.label,
    this.icon,
    required this.selected,
    required this.isDark,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final textColor = selected
        ? AppColors.textPrimary(isDark)
        : AppColors.textSecondary(isDark);

    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (icon != null) ...[
                  Icon(
                    icon,
                    size: 13.5,
                    color: selected
                        ? const Color(0xFF111827)
                        : const Color(0xFF9CA3AF),
                  ),
                  const SizedBox(width: 4),
                ],
                Text(
                  label,
                  style: TextStyle(
                    color: textColor,
                    fontSize: selected ? 14.5 : 13.5,
                    fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                    decoration: TextDecoration.none,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              curve: Curves.easeOutCubic,
              height: 2.5,
              width: selected ? 18 : 0,
              decoration: BoxDecoration(
                color: const Color(0xFF111827),
                borderRadius: BorderRadius.circular(AppRadius.pill),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
