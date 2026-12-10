import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import '../state/app_state.dart';
import '../widgets/glass_backdrop.dart';

class PointsRulesScreen extends StatelessWidget {
  const PointsRulesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final config = appState.publicConfig;

    return Stack(
      children: [
        const Positioned.fill(child: GlassBackdrop(isDark: false)),
        Scaffold(
          backgroundColor: Colors.transparent,
          appBar: AppBar(
            backgroundColor: Colors.transparent,
            elevation: 0,
            scrolledUnderElevation: 0,
            centerTitle: true,
            leading: CupertinoButton(
              padding: EdgeInsets.zero,
              onPressed: () => Navigator.of(context).pop(),
              child: Icon(
                CupertinoIcons.back,
                color: AppColors.textPrimary(false),
              ),
            ),
            title: Text('积分规则', style: AppText.title(false)),
          ),
        body: ListView(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.lg,
            AppSpacing.md,
            AppSpacing.lg,
            32,
          ),
          children: [
            Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 560),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(AppSpacing.lg),
                      decoration: BoxDecoration(
                        color: AppColors.cardBg(false),
                        borderRadius: BorderRadius.circular(AppRadius.card),
                        border: Border.all(color: AppColors.cardBorder(false)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Container(
                                width: 34,
                                height: 34,
                                decoration: BoxDecoration(
                                  color: AppColors.warning.withValues(alpha: 0.14),
                                  borderRadius:
                                      BorderRadius.circular(AppRadius.chip),
                                ),
                                child: const Icon(
                                  CupertinoIcons.sparkles,
                                  color: AppColors.warning,
                                  size: 18,
                                ),
                              ),
                              const SizedBox(width: AppSpacing.md),
                              Text(
                                '平台积分规则',
                                style: AppText.headline(false),
                              ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.md),
                          _RuleRow(
                            title: '每日签到奖励',
                            subtitle: '每天在「我的」页面签到即可领取',
                            value: '+${config.signInPoints} 积分',
                            valueColor: AppColors.actionPressed,
                          ),
                          _RuleDivider(),
                          _RuleRow(
                            title: '上传资料通过审核',
                            subtitle: '分享高质量 PDF / Word 资料并过审',
                            value: '+${config.uploadReward} 积分',
                            valueColor: AppColors.actionPressed,
                          ),
                          _RuleDivider(),
                          _RuleRow(
                            title: '下载资料消耗',
                            subtitle: '已下载过的同一资料重复下载不扣分',
                            value: config.freeDownload
                                ? '限时免费'
                                : '-${config.downloadCost} 积分',
                            valueColor: config.freeDownload
                                ? AppColors.actionPressed
                                : AppColors.danger,
                          ),
                          _RuleDivider(),
                          _RuleRow(
                            title: '资料被他人下载奖励',
                            subtitle: '每次被其他同学下载时自动发放',
                            value: '+${config.downloadReward} 积分',
                            valueColor: AppColors.actionPressed,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.lg),
                    Container(
                      padding: const EdgeInsets.all(AppSpacing.lg),
                      decoration: BoxDecoration(
                        color: AppColors.cardBg(false),
                        borderRadius: BorderRadius.circular(AppRadius.card),
                        border: Border.all(color: AppColors.cardBorder(false)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('温馨提示', style: AppText.headline(false)),
                          const SizedBox(height: AppSpacing.sm),
                          Text(
                            '• 上传重复、模糊或与学习无关的文件将被审核退回，退回不发放积分。\n'
                            '• 积分仅用于站内资料下载与激励，不可提现或转让。',
                            style: AppText.body(
                              false,
                              color: AppColors.textSecondary(false),
                            ).copyWith(height: 1.55),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
        ),
      ],
    );
  }
}

class _RuleRow extends StatelessWidget {
  final String title;
  final String subtitle;
  final String value;
  final Color valueColor;

  const _RuleRow({
    required this.title,
    required this.subtitle,
    required this.value,
    required this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: AppText.body(false, weight: FontWeight.w600)),
                const SizedBox(height: 2),
                Text(subtitle, style: AppText.caption(false)),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              color: valueColor.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(AppRadius.chip),
            ),
            child: Text(
              value,
              style: AppText.caption(
                false,
                color: valueColor,
                weight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _RuleDivider extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Divider(
      height: 1,
      color: AppColors.textSecondary(false).withValues(alpha: 0.12),
    );
  }
}
