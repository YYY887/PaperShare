import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';
import 'package:papershare_app/screens/login_screen.dart';
import 'package:papershare_app/state/app_state.dart';

void main() {
  testWidgets('LoginScreen renders QQ-style brand and login modes', (
    WidgetTester tester,
  ) async {
    final appState = AppState();
    await tester.pumpWidget(
      AppStateScope(
        state: appState,
        child: LiquidGlassWidgets.wrap(
          child: const MaterialApp(
            home: LoginScreen(),
          ),
        ),
      ),
    );
    await tester.pump();
    expect(find.text('PaperShare · 破万卷'), findsOneWidget);
    expect(find.text('密码登录'), findsOneWidget);
    expect(find.text('验证码登录'), findsOneWidget);
    expect(find.text('新用户注册'), findsOneWidget);
  });
}
