import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';

/// Unified corner radius tokens (4-tier system per DESIGN.md §4)
class AppRadius {
  static const double chip = 8.0;
  static const double input = 12.0;
  static const double card = 20.0;
  static const double pill = 999.0;
}

/// Unified spacing tokens (4px grid per DESIGN.md §4)
class AppSpacing {
  static const double xs = 4.0;
  static const double sm = 8.0;
  static const double md = 12.0;
  static const double lg = 16.0;
  static const double xl = 24.0;
}

/// Unified color palette with WCAG contrast fixes (DESIGN.md §2)
class AppColors {
  // Brand & semantic colors
  static const Color primary = Color(0xFF0EA5E9);
  static const Color primaryDark = Color(0xFF38BDF8);

  static Color primaryText(bool isDark) =>
      isDark ? const Color(0xFF7DD3FC) : const Color(0xFF0284C7);

  static const Color action = Color(0xFF10B981);
  static const Color actionPressed = Color(0xFF059669);
  static const Color loginGreen = actionPressed;

  static const Color danger = Color(0xFFF43F5E);
  static const Color dangerDark = Color(0xFFFB7185);
  static const Color warning = Color(0xFFF59E0B);
  static const Color success = Color(0xFF10B981);

  // Backwards-compatible aliases
  static const Color accent = primary;
  static const Color emerald = success;
  static const Color rose = danger;
  static const Color amber = warning;

  // Neutrals & surfaces
  static Color scaffoldBg(bool isDark) =>
      isDark ? const Color(0xFF1C1D21) : const Color(0xFFF2F6FC);

  static Color cardBg(bool isDark) => isDark
      ? const Color(0xFF2A2C34).withValues(alpha: 0.86)
      : Colors.white.withValues(alpha: 0.86);

  static Color cardBorder(bool isDark) => isDark
      ? Colors.white.withValues(alpha: 0.10)
      : const Color(0xFFE2E8F0).withValues(alpha: 0.90);

  static Color paperSurface(bool isDark) =>
      isDark ? const Color(0xFFF5F5F7) : const Color(0xFFF8FAFC);

  static Color textPrimary(bool isDark) =>
      isDark ? const Color(0xFFF4F4F5) : const Color(0xFF0F172A);

  static Color textSecondary(bool isDark) =>
      isDark ? const Color(0xFFA1A1AA) : const Color(0xFF64748B);

  static Color textTertiary(bool isDark) =>
      isDark ? const Color(0xFF71717A) : const Color(0xFF94A3B8);

  static LiquidGlassSettings glassSettings(bool isDark) => LiquidGlassSettings(
        thickness: 24,
        blur: 14,
        glassColor: isDark
            ? const Color(0x552A2C34)
            : const Color(0x78FFFFFF),
      );
}

/// Unified 6-tier typography scale (DESIGN.md §3)
class AppText {
  static TextStyle display(bool isDark, {Color? color}) => TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w800,
        height: 1.3,
        color: color ?? AppColors.textPrimary(isDark),
        decoration: TextDecoration.none,
      );

  static TextStyle title(bool isDark, {Color? color}) => TextStyle(
        fontSize: 17,
        fontWeight: FontWeight.w700,
        height: 1.3,
        color: color ?? AppColors.textPrimary(isDark),
        decoration: TextDecoration.none,
      );

  static TextStyle headline(bool isDark, {Color? color}) => TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w600,
        height: 1.35,
        color: color ?? AppColors.textPrimary(isDark),
        decoration: TextDecoration.none,
      );

  static TextStyle body(bool isDark, {Color? color, FontWeight? weight}) =>
      TextStyle(
        fontSize: 13,
        fontWeight: weight ?? FontWeight.w400,
        height: 1.5,
        color: color ?? AppColors.textPrimary(isDark),
        decoration: TextDecoration.none,
      );

  static TextStyle caption(bool isDark, {Color? color, FontWeight? weight}) =>
      TextStyle(
        fontSize: 11.5,
        fontWeight: weight ?? FontWeight.w500,
        height: 1.4,
        color: color ?? AppColors.textSecondary(isDark),
        decoration: TextDecoration.none,
      );

  static TextStyle micro(bool isDark, {Color? color}) => TextStyle(
        fontSize: 10,
        fontWeight: FontWeight.w600,
        height: 1.2,
        color: color ?? AppColors.textSecondary(isDark),
        decoration: TextDecoration.none,
      );
}
