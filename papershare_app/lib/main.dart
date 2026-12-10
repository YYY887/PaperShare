import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';
import 'screens/splash_screen.dart';
import 'state/app_state.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  final appState = AppState();
  final initFuture = Future.wait<void>([
    LiquidGlassWidgets.initialize(),
    appState.init(),
  ]);

  runApp(
    AppStateScope(
      state: appState,
      child: PaperShareApp(initFuture: initFuture),
    ),
  );
}

class PaperShareApp extends StatelessWidget {
  final Future<void>? initFuture;

  const PaperShareApp({super.key, this.initFuture});

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final isDark = appState.isDark;

    return LiquidGlassWidgets.wrap(
      theme: GlassThemeData(
        light: GlassThemeVariant(
          settings: GlassThemeSettings(
            blur: 14,
            thickness: 24,
            glassColor: const Color(0x66FFFFFF),
          ),
        ),
        dark: GlassThemeVariant(
          settings: GlassThemeSettings(
            blur: 16,
            thickness: 24,
            glassColor: const Color(0x522B2D35),
          ),
        ),
      ),
      child: MaterialApp(
        title: 'PaperShare · 破万卷',
        debugShowCheckedModeBanner: false,
        themeMode: isDark ? ThemeMode.dark : ThemeMode.light,
        theme: ThemeData(
          brightness: Brightness.light,
          colorSchemeSeed: const Color(0xFF0EA5E9),
          cupertinoOverrideTheme: const CupertinoThemeData(
            primaryColor: Color(0xFF0EA5E9),
          ),
          useMaterial3: true,
        ),
        darkTheme: ThemeData(
          brightness: Brightness.dark,
          colorSchemeSeed: const Color(0xFF0EA5E9),
          cupertinoOverrideTheme: const CupertinoThemeData(
            primaryColor: Color(0xFF0EA5E9),
          ),
          scaffoldBackgroundColor: const Color(0xFF1E1F24),
          useMaterial3: true,
        ),
        builder: (context, child) {
          return Material(
            type: MaterialType.transparency,
            child: DefaultTextStyle.merge(
              style: const TextStyle(decoration: TextDecoration.none),
              child: child ?? const SizedBox.shrink(),
            ),
          );
        },
        home: SplashScreen(
          initFuture: initFuture ?? Future<void>.value(),
        ),
      ),
    );
  }
}
