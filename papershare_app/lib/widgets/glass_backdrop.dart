import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';

class GlassBackdrop extends StatelessWidget {
  final bool isDark;

  const GlassBackdrop({super.key, required this.isDark});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: isDark
              ? const [
                  Color(0xFF1C1D21),
                  Color(0xFF232429),
                  Color(0xFF1E1F24),
                ]
              : const [
                  Color(0xFFF2F6FC),
                  Color(0xFFEDF3FB),
                  Color(0xFFF4F7FC),
                ],
        ),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          Positioned(
            top: -90,
            left: -70,
            child: _GlowOrb(
              size: 290,
              color: isDark
                  ? const Color(0xFF52525B).withValues(alpha: 0.22)
                  : const Color(0xFF38BDF8).withValues(alpha: 0.22),
            ),
          ),
          Positioned(
            top: 240,
            right: -80,
            child: _GlowOrb(
              size: 250,
              color: isDark
                  ? const Color(0xFF3F3F46).withValues(alpha: 0.28)
                  : const Color(0xFFA78BFA).withValues(alpha: 0.16),
            ),
          ),
          Positioned(
            bottom: -60,
            left: 40,
            child: _GlowOrb(
              size: 260,
              color: isDark
                  ? const Color(0xFF52525B).withValues(alpha: 0.18)
                  : const Color(0xFF34D399).withValues(alpha: 0.16),
            ),
          ),
        ],
      ),
    );
  }
}

class _GlowOrb extends StatelessWidget {
  final double size;
  final Color color;

  const _GlowOrb({required this.size, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        gradient: RadialGradient(
          colors: [color, color.withValues(alpha: 0)],
        ),
      ),
    );
  }
}

class AppColors {
  static Color textPrimary(bool isDark) =>
      isDark ? const Color(0xFFF4F4F5) : const Color(0xFF0F172A);

  static Color textSecondary(bool isDark) =>
      isDark ? const Color(0xFFA1A1AA) : const Color(0xFF64748B);

  static Color cardBg(bool isDark) => isDark
      ? const Color(0xFF2A2C34).withValues(alpha: 0.86)
      : Colors.white.withValues(alpha: 0.86);

  static Color cardBorder(bool isDark) => isDark
      ? Colors.white.withValues(alpha: 0.10)
      : const Color(0xFFE2E8F0).withValues(alpha: 0.90);

  static const Color accent = Color(0xFF0EA5E9);
  static const Color loginGreen = Color(0xFF10B981);
  static const Color accentPurple = Color(0xFF38BDF8);
  static const Color emerald = Color(0xFF10B981);
  static const Color rose = Color(0xFFF43F5E);
  static const Color amber = Color(0xFFF59E0B);

  static LiquidGlassSettings glassSettings(bool isDark) => LiquidGlassSettings(
        thickness: 24,
        blur: 14,
        glassColor: isDark
            ? const Color(0x552A2C34)
            : const Color(0x78FFFFFF),
      );
}

void showAppToast(
  BuildContext context,
  String message, {
  bool isError = false,
}) {
  GlassToast.show(
    context,
    message: message,
    type: isError ? GlassToastType.error : GlassToastType.success,
    position: GlassToastPosition.top,
    duration: const Duration(seconds: 3),
  );
}
