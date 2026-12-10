import 'package:flutter/material.dart';
import 'package:liquid_glass_widgets/liquid_glass_widgets.dart';

export '../core/design_tokens.dart';

class GlassBackdrop extends StatelessWidget {
  final bool isDark;

  const GlassBackdrop({super.key, required this.isDark});

  @override
  Widget build(BuildContext context) {
    if (isDark) {
      return Container(
        color: const Color(0xFF1C1D21),
      );
    }

    return Container(
      color: Colors.white,
      child: Stack(
        fit: StackFit.expand,
        children: [
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: 230,
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    const Color(0xFFD6F2FB),
                    const Color(0xFFEAF7FD).withValues(alpha: 0.72),
                    Colors.white.withValues(alpha: 0.0),
                  ],
                  stops: const [0.0, 0.52, 1.0],
                ),
              ),
            ),
          ),
          Positioned(
            top: -50,
            right: -40,
            child: _GlowOrb(
              size: 210,
              color: const Color(0xFF2DD4BF).withValues(alpha: 0.14),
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
