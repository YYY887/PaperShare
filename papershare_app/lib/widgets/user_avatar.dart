import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import '../core/constants.dart';
import 'glass_backdrop.dart';

class UserAvatar extends StatelessWidget {
  final String avatar;
  final String username;
  final double size;

  const UserAvatar({
    super.key,
    required this.avatar,
    required this.username,
    this.size = 52,
  });

  @override
  Widget build(BuildContext context) {
    final customUrl = AppConstants.resolveUrl(avatar);
    final url = customUrl.isNotEmpty
        ? customUrl
        : 'https://api.dicebear.com/7.x/avataaars/png?seed=${Uri.encodeComponent(username)}';

    final initial =
        username.isNotEmpty ? username.characters.first.toUpperCase() : 'U';

    Widget fallback() => Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: AppColors.accent.withValues(alpha: 0.16),
          ),
          alignment: Alignment.center,
          child: Text(
            initial,
            style: TextStyle(
              color: AppColors.accent,
              fontSize: size * 0.38,
              fontWeight: FontWeight.w800,
              decoration: TextDecoration.none,
            ),
          ),
        );

    return ClipOval(
      child: SizedBox(
        width: size,
        height: size,
        child: CachedNetworkImage(
          imageUrl: url,
          fit: BoxFit.cover,
          placeholder: (_, _) => fallback(),
          errorWidget: (_, _, _) => fallback(),
        ),
      ),
    );
  }
}
