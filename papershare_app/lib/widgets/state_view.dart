import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import '../core/design_tokens.dart';

/// Unified Empty / Error state view (DESIGN.md §5.5)
class StateView extends StatelessWidget {
  final IconData icon;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;
  final bool isDark;

  const StateView({
    super.key,
    required this.icon,
    required this.message,
    this.actionLabel,
    this.onAction,
    required this.isDark,
  });

  factory StateView.empty({
    required bool isDark,
    String message = '暂无资料',
    String? actionLabel,
    VoidCallback? onAction,
  }) {
    return StateView(
      icon: CupertinoIcons.doc_text_search,
      message: message,
      actionLabel: actionLabel,
      onAction: onAction,
      isDark: isDark,
    );
  }

  factory StateView.error({
    required bool isDark,
    required String message,
    VoidCallback? onRetry,
  }) {
    return StateView(
      icon: CupertinoIcons.wifi_exclamationmark,
      message: message,
      actionLabel: onRetry != null ? '重试' : null,
      onAction: onRetry,
      isDark: isDark,
    );
  }

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 48,
              color: AppColors.textTertiary(isDark),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              message,
              textAlign: TextAlign.center,
              style: AppText.body(
                isDark,
                color: AppColors.textSecondary(isDark),
              ),
            ),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: AppSpacing.md),
              CupertinoButton(
                padding: const EdgeInsets.symmetric(
                  horizontal: 20,
                  vertical: 8,
                ),
                color: AppColors.actionPressed,
                borderRadius: BorderRadius.circular(AppRadius.pill),
                onPressed: onAction,
                child: Text(
                  actionLabel!,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// 2-column Skeleton Grid for ForumHomeScreen initial load (DESIGN.md §5.5)
class ForumSkeletonGrid extends StatefulWidget {
  final bool isDark;

  const ForumSkeletonGrid({super.key, required this.isDark});

  @override
  State<ForumSkeletonGrid> createState() => _ForumSkeletonGridState();
}

class _ForumSkeletonGridState extends State<ForumSkeletonGrid>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    )..repeat(reverse: true);
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ctrl,
      builder: (context, _) {
        final pulse = 0.45 + _ctrl.value * 0.35;
        final blockColor = (widget.isDark
                ? Colors.white.withValues(alpha: 0.08)
                : const Color(0xFFE2E8F0))
            .withValues(alpha: pulse);

        return SliverGrid(
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2,
            crossAxisSpacing: AppSpacing.md,
            mainAxisSpacing: AppSpacing.md,
            childAspectRatio: 0.72,
          ),
          delegate: SliverChildBuilderDelegate(
            (_, _) => Container(
              decoration: BoxDecoration(
                color: AppColors.cardBg(widget.isDark),
                borderRadius: BorderRadius.circular(AppRadius.card),
                border: Border.all(color: AppColors.cardBorder(widget.isDark)),
              ),
              padding: const EdgeInsets.all(AppSpacing.sm),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Container(
                      decoration: BoxDecoration(
                        color: blockColor,
                        borderRadius: BorderRadius.circular(AppRadius.input),
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  Container(
                    height: 13,
                    width: double.infinity,
                    decoration: BoxDecoration(
                      color: blockColor,
                      borderRadius: BorderRadius.circular(AppRadius.chip),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Container(
                    height: 11,
                    width: 80,
                    decoration: BoxDecoration(
                      color: blockColor,
                      borderRadius: BorderRadius.circular(AppRadius.chip),
                    ),
                  ),
                ],
              ),
            ),
            childCount: 6,
          ),
        );
      },
    );
  }
}
