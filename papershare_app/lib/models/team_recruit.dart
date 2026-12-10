class TeamRecruitItem {
  final int id;
  final int userId;
  final String username;
  final String avatar;
  final String title;
  final String description;
  final String? teamAdvantage;
  final String? qrCodeUrl;
  final String status;
  final String recruitStatus;
  final int expireDays;
  final DateTime? expiredAt;
  final int viewCount;
  final DateTime? createdAt;
  final bool isExpired;
  final bool canView;
  final bool isMine;

  const TeamRecruitItem({
    required this.id,
    required this.userId,
    required this.username,
    this.avatar = '',
    required this.title,
    required this.description,
    this.teamAdvantage,
    this.qrCodeUrl,
    this.status = 'approved',
    this.recruitStatus = 'searching',
    this.expireDays = 7,
    this.expiredAt,
    this.viewCount = 0,
    this.createdAt,
    this.isExpired = false,
    this.canView = false,
    this.isMine = false,
  });

  factory TeamRecruitItem.fromJson(Map<String, dynamic> json) {
    return TeamRecruitItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      userId: (json['user_id'] as num?)?.toInt() ?? 0,
      username: json['username']?.toString() ?? '同学',
      avatar: json['avatar']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      description: json['description']?.toString() ?? '',
      teamAdvantage: json['team_advantage']?.toString(),
      qrCodeUrl: json['qr_code_url']?.toString(),
      status: json['status']?.toString() ?? 'approved',
      recruitStatus: json['recruit_status']?.toString() ?? 'searching',
      expireDays: (json['expire_days'] as num?)?.toInt() ?? 7,
      expiredAt: json['expired_at'] != null
          ? DateTime.tryParse(json['expired_at'].toString())
          : null,
      viewCount: (json['view_count'] as num?)?.toInt() ?? 0,
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
      isExpired: json['is_expired'] as bool? ?? false,
      canView: json['can_view'] as bool? ?? false,
      isMine: json['is_mine'] as bool? ?? false,
    );
  }
}
