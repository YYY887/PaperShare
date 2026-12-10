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
            height: 200,
            child: DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  colors: [
                    const Color(0xFFF3F4F6),
                    Colors.white.withValues(alpha: 0.0),
                  ],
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
