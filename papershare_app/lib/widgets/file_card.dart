import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/cupertino.dart';
import 'package:flutter/material.dart';
import '../core/constants.dart';
import '../core/cover_cache.dart';
import '../core/design_tokens.dart';
import '../models/file_item.dart';

class FileCard extends StatelessWidget {
  final FileItem file;
  final bool isDark;
  final bool isLiked;
  final VoidCallback onTap;

  const FileCard({
    super.key,
    required this.file,
    required this.isDark,
    this.isLiked = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final ext = file.extensionLabel;
    const badgeColor = Color(0xFF374151);

    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          color: AppColors.cardBg(isDark),
          borderRadius: BorderRadius.circular(AppRadius.input),
          border: Border.all(color: AppColors.cardBorder(isDark), width: 1),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: isDark ? 0.14 : 0.03),
              blurRadius: 8,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Edge-to-edge square/rectangular document preview without inner gaps or badges
            Expanded(
              child: SizedBox(
                width: double.infinity,
                child: CachedNetworkImage(
                  imageUrl: AppConstants.fileCoverUrl(file.id),
                  cacheKey: CoverCache.cacheKeyFor(file.id),
                  fit: BoxFit.cover,
                  alignment: Alignment.topCenter,
                  placeholder: (_, _) => _FallbackCover(
                    ext: ext,
                    badgeColor: badgeColor,
                  ),
                  errorWidget: (_, _, _) => _FallbackCover(
                    ext: ext,
                    badgeColor: badgeColor,
                  ),
                ),
              ),
            ),

            // Compact bottom info area
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 8, 10, 9),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    file.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.headline(isDark),
                  ),
                  const SizedBox(height: 5),
                  Row(
                    children: [
                      if (file.category != null && file.category!.isNotEmpty)
                        Flexible(
                          child: Container(
                            margin: const EdgeInsets.only(right: 6),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFFF1F5F9),
                              borderRadius:
                                  BorderRadius.circular(AppRadius.chip),
                            ),
                            child: Text(
                              file.category!,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppText.micro(
                                isDark,
                                color: const Color(0xFF475569),
                              ),
                            ),
                          ),
                        ),
                      const Spacer(),
                      _StatPill(
                        icon: CupertinoIcons.arrow_down_circle,
                        count: file.downloadCount,
                        color: AppColors.textSecondary(isDark),
                        isDark: isDark,
                      ),
                      const SizedBox(width: 6),
                      AnimatedScale(
                        scale: isLiked ? 1.08 : 1.0,
                        duration: const Duration(milliseconds: 180),
                        curve: Curves.easeOutBack,
                        child: _StatPill(
                          icon: isLiked
                              ? CupertinoIcons.heart_fill
                              : CupertinoIcons.heart,
                          count: file.likeCount,
                          color: isLiked
                              ? AppColors.danger
                              : AppColors.textSecondary(isDark),
                          isDark: isDark,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FallbackCover extends StatelessWidget {
  final String ext;
  final Color badgeColor;

  const _FallbackCover({
    required this.ext,
    required this.badgeColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            badgeColor.withValues(alpha: 0.14),
            badgeColor.withValues(alpha: 0.04),
          ],
        ),
      ),
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              CupertinoIcons.doc_text_fill,
              color: badgeColor.withValues(alpha: 0.85),
              size: 30,
            ),
            const SizedBox(height: 4),
            Text(
              ext,
              style: TextStyle(
                color: badgeColor,
                fontSize: 10,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StatPill extends StatelessWidget {
  final IconData icon;
  final int count;
  final Color color;
  final bool isDark;

  const _StatPill({
    required this.icon,
    required this.count,
    required this.color,
    required this.isDark,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 12, color: color),
        const SizedBox(width: 2.5),
        Text(
          '$count',
          style: AppText.micro(isDark, color: color),
        ),
      ],
    );
  }
}
