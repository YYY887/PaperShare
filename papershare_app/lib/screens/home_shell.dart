import 'package:flutter/cupertino.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';
import 'forum_home_screen.dart';
import 'login_screen.dart';
import 'profile_screen.dart';
import 'upload_screen.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _selectedIndex = 0;

  final List<ScrollController> _scrollControllers = List.generate(
    3,
    (_) => ScrollController(),
  );

  @override
  void dispose() {
    for (final c in _scrollControllers) {
      c.dispose();
    }
    super.dispose();
  }

  String get _title {
    switch (_selectedIndex) {
      case 0:
        return 'PaperShare · 破万卷';
      case 1:
        return '上传资料';
      case 2:
        return '个人中心';
      default:
        return 'PaperShare';
    }
  }

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final isDark = appState.isDark;

    return GlassScaffold(
      resizeToAvoidBottomInset: false,
      edgeFade: false,
      background: GlassBackdrop(isDark: isDark),
      backgroundColor:
          isDark ? const Color(0xFF1E1F24) : const Color(0xFFFFFFFF),
      settings: AppColors.glassSettings(isDark),
      statusBarStyle:
          isDark ? GlassStatusBarStyle.light : GlassStatusBarStyle.dark,
      appBar: GlassAppBar(
        centerTitle: false,
        title: _selectedIndex == 0
            ? Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(8),
                    child: Image.asset(
                      'assets/logo.png',
                      width: 28,
                      height: 28,
                      fit: BoxFit.cover,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    '破万卷',
                    style: TextStyle(
                      color: AppColors.textPrimary(isDark),
                      fontWeight: FontWeight.w700,
                      fontSize: 16,
                    ),
                  ),
                ],
              )
            : Text(
                _title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: AppColors.textPrimary(isDark),
                  fontWeight: FontWeight.w700,
                  fontSize: 15.5,
                ),
              ),
        actions: [
          if (!appState.isLoggedIn)
            GlassButton.custom(
              onTap: () {
                Navigator.of(context).push(
                  CupertinoPageRoute(
                    fullscreenDialog: true,
                    builder: (_) => const LoginScreen(),
                  ),
                );
              },
              width: 62,
              height: 34,
              shape: const LiquidRoundedSuperellipse(borderRadius: 17),
              child: const Text(
                '登录',
                style: TextStyle(
                  color: Color(0xFF111827),
                  fontWeight: FontWeight.w700,
                  fontSize: 12.5,
                ),
              ),
            )
          else
            GlassButton.custom(
              onTap: () => setState(() => _selectedIndex = 2),
              width: 78,
              height: 34,
              shape: const LiquidRoundedSuperellipse(borderRadius: 17),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(
                    CupertinoIcons.sparkles,
                    size: 13,
                    color: Color(0xFF111827),
                  ),
                  const SizedBox(width: 4),
                  Text(
                    '${appState.user?.points ?? 0}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      color: AppColors.textPrimary(isDark),
                      fontWeight: FontWeight.w700,
                      fontSize: 12.5,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
      bottomBar: GlassTabBar.bottom(
        selectedIndex: _selectedIndex,
        onTabSelected: (index) => setState(() => _selectedIndex = index),
        scrollController:
            _selectedIndex == 0 ? _scrollControllers[0] : null,
        selectedIconColor: const Color(0xFF111827),
        selectedLabelColor: const Color(0xFF111827),
        unselectedIconColor: const Color(0xFF6B7280),
        unselectedLabelColor: const Color(0xFF6B7280),
        tabs: const [
          GlassTab(
            icon: Icon(CupertinoIcons.book),
            label: '资料库',
          ),
          GlassTab(
            icon: Icon(CupertinoIcons.cloud_upload),
            label: '上传',
          ),
          GlassTab(
            icon: Icon(CupertinoIcons.person),
            label: '我的',
          ),
        ],
      ),
      body: SizedBox.expand(
        child: AnimatedSwitcher(
          duration: const Duration(milliseconds: 220),
          switchInCurve: Curves.easeOutCubic,
          switchOutCurve: Curves.easeInCubic,
          child: switch (_selectedIndex) {
            0 => ForumHomeScreen(
                key: const ValueKey('tab_forum'),
                scrollController: _scrollControllers[0],
              ),
            1 => UploadScreen(
                key: const ValueKey('tab_upload'),
                scrollController: _scrollControllers[1],
              ),
            _ => ProfileScreen(
                key: const ValueKey('tab_profile'),
                scrollController: _scrollControllers[2],
              ),
          },
        ),
      ),
    );
  }
}
