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
            height: 220,
            child: ShaderMask(
              shaderCallback: (rect) => const LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Colors.white,
                  Color(0x99FFFFFF),
                  Colors.transparent,
                ],
                stops: [0.0, 0.55, 1.0],
              ).createShader(rect),
              blendMode: BlendMode.dstIn,
              child: Container(
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [
                      Color(0xFFC7EBFF), // iridescent sky cyan
                      Color(0xFFE0D7FF), // soft prism lavender
                      Color(0xFFCFF7E8), // fresh mint glow
                      Color(0xFFFDE4EC), // subtle warm rose highlight
                    ],
                    stops: [0.0, 0.36, 0.72, 1.0],
                  ),
                ),
              ),
            ),
          ),
        ],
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
