class CategoryItem {
  final int id;
  final String name;
  final String icon;
  final int sortOrder;

  const CategoryItem({
    required this.id,
    required this.name,
    this.icon = '',
    this.sortOrder = 0,
  });

  factory CategoryItem.fromJson(Map<String, dynamic> json) {
    return CategoryItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      name: json['name']?.toString() ?? '',
      icon: json['icon']?.toString() ?? '',
      sortOrder: (json['sort_order'] as num?)?.toInt() ?? 0,
    );
  }
}

class FileItem {
  final int id;
  final String name;
  final String? description;
  final int? categoryId;
  final String? category;
  final String icon;
  final int fileSize;
  final String? fileType;
  final int uploaderId;
  final String uploaderName;
  final String uploaderAvatar;
  final String status;
  final String? rejectReason;
  final int downloadCount;
  final int likeCount;
  final int commentCount;
  final DateTime? createdAt;
  final bool reviewedByAi;
  final String? aiReason;
  final String? coverUrl;

  const FileItem({
    required this.id,
    required this.name,
    this.description,
    this.categoryId,
    this.category,
    this.icon = '📄',
    this.fileSize = 0,
    this.fileType,
    this.uploaderId = 0,
    this.uploaderName = '匿名同学',
    this.uploaderAvatar = '',
    this.status = 'approved',
    this.rejectReason,
    this.downloadCount = 0,
    this.likeCount = 0,
    this.commentCount = 0,
    this.createdAt,
    this.reviewedByAi = false,
    this.aiReason,
    this.coverUrl,
  });

  factory FileItem.fromJson(Map<String, dynamic> json) {
    return FileItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      name: json['name']?.toString() ?? '未命名资料',
      description: json['description']?.toString(),
      categoryId: (json['category_id'] as num?)?.toInt(),
      category: json['category']?.toString(),
      icon: json['icon']?.toString() ?? '📄',
      fileSize: (json['file_size'] as num?)?.toInt() ?? 0,
      fileType: json['file_type']?.toString(),
      uploaderId: (json['uploader_id'] as num?)?.toInt() ?? 0,
      uploaderName: json['uploader_name']?.toString() ?? '匿名同学',
      uploaderAvatar: json['uploader_avatar']?.toString() ?? '',
      status: json['status']?.toString() ?? 'approved',
      rejectReason: json['reject_reason']?.toString(),
      downloadCount: (json['download_count'] as num?)?.toInt() ?? 0,
      likeCount: (json['like_count'] as num?)?.toInt() ?? 0,
      commentCount: (json['comment_count'] as num?)?.toInt() ?? 0,
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
      reviewedByAi: json['reviewed_by_ai'] as bool? ?? false,
      aiReason: json['ai_reason']?.toString(),
      coverUrl: json['cover_url']?.toString(),
    );
  }

  String get extensionLabel {
    final lowerName = name.toLowerCase();
    final lowerType = (fileType ?? '').toLowerCase();
    if (lowerName.endsWith('.pdf') || lowerType.contains('pdf')) return 'PDF';
    if (lowerName.endsWith('.docx') || lowerType.contains('wordprocessingml')) {
      return 'DOCX';
    }
    if (lowerName.endsWith('.doc') || lowerType.contains('msword')) {
      return 'DOC';
    }
    return 'DOC';
  }

  FileItem copyWith({int? likeCount, int? downloadCount, int? commentCount}) {
    return FileItem(
      id: id,
      name: name,
      description: description,
      categoryId: categoryId,
      category: category,
      icon: icon,
      fileSize: fileSize,
      fileType: fileType,
      uploaderId: uploaderId,
      uploaderName: uploaderName,
      uploaderAvatar: uploaderAvatar,
      status: status,
      rejectReason: rejectReason,
      downloadCount: downloadCount ?? this.downloadCount,
      likeCount: likeCount ?? this.likeCount,
      commentCount: commentCount ?? this.commentCount,
      createdAt: createdAt,
      reviewedByAi: reviewedByAi,
      aiReason: aiReason,
      coverUrl: coverUrl,
    );
  }
}

class AnnouncementItem {
  final int id;
  final String title;
  final String content;
  final String copyableText;
  final String imageUrl;
  final DateTime? createdAt;

  const AnnouncementItem({
    required this.id,
    required this.title,
    required this.content,
    this.copyableText = '',
    this.imageUrl = '',
    this.createdAt,
  });

  factory AnnouncementItem.fromJson(Map<String, dynamic> json) {
    return AnnouncementItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      title: json['title']?.toString() ?? '系统公告',
      content: json['content']?.toString() ?? '',
      copyableText: json['copyable_text']?.toString() ?? '',
      imageUrl: json['image_url']?.toString() ?? '',
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
    );
  }
}

class CommentItem {
  final int id;
  final int fileId;
  final int userId;
  final String username;
  final String? avatar;
  final String content;
  final bool isReport;
  final int? parentId;
  final int? replyToUserId;
  final String? replyToUsername;
  final DateTime? createdAt;
  final List<CommentItem> replies;

  const CommentItem({
    required this.id,
    required this.fileId,
    required this.userId,
    required this.username,
    this.avatar,
    required this.content,
    this.isReport = false,
    this.parentId,
    this.replyToUserId,
    this.replyToUsername,
    this.createdAt,
    this.replies = const [],
  });

  factory CommentItem.fromJson(Map<String, dynamic> json) {
    final rawReplies = json['replies'] as List? ?? [];
    return CommentItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      fileId: (json['file_id'] as num?)?.toInt() ?? 0,
      userId: (json['user_id'] as num?)?.toInt() ?? 0,
      username: json['username']?.toString() ?? '同学',
      avatar: json['avatar']?.toString(),
      content: json['content']?.toString() ?? '',
      isReport: json['is_report'] as bool? ?? false,
      parentId: (json['parent_id'] as num?)?.toInt(),
      replyToUserId: (json['reply_to_user_id'] as num?)?.toInt(),
      replyToUsername: json['reply_to_username']?.toString(),
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
      replies: rawReplies
          .whereType<Map<String, dynamic>>()
          .map(CommentItem.fromJson)
          .toList(),
    );
  }
}

class PublicConfig {
  final int signInPoints;
  final int downloadCost;
  final bool freeDownload;
  final int uploadReward;
  final int downloadReward;

  const PublicConfig({
    this.signInPoints = 10,
    this.downloadCost = 5,
    this.freeDownload = false,
    this.uploadReward = 5,
    this.downloadReward = 1,
  });

  factory PublicConfig.fromJson(Map<String, dynamic> json) {
    return PublicConfig(
      signInPoints: (json['sign_in_points'] as num?)?.toInt() ?? 10,
      downloadCost: (json['download_cost'] as num?)?.toInt() ?? 5,
      freeDownload: json['free_download'] as bool? ?? false,
      uploadReward: (json['upload_reward'] as num?)?.toInt() ?? 5,
      downloadReward: (json['download_reward'] as num?)?.toInt() ?? 1,
    );
  }
}

class DownloadRecordItem {
  final int id;
  final int fileId;
  final String fileName;
  final String? fileType;
  final String? category;
  final int pointsCost;
  final DateTime? createdAt;

  const DownloadRecordItem({
    required this.id,
    required this.fileId,
    required this.fileName,
    this.fileType,
    this.category,
    this.pointsCost = 0,
    this.createdAt,
  });

  factory DownloadRecordItem.fromJson(Map<String, dynamic> json) {
    return DownloadRecordItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      fileId: (json['file_id'] as num?)?.toInt() ?? 0,
      fileName: json['file_name']?.toString() ?? '',
      fileType: json['file_type']?.toString(),
      category: json['category']?.toString(),
      pointsCost: (json['points_cost'] as num?)?.toInt() ?? 0,
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
    );
  }
}

class PointRecordItem {
  final int id;
  final int points;
  final int balance;
  final String type;
  final String description;
  final DateTime? createdAt;

  const PointRecordItem({
    required this.id,
    required this.points,
    required this.balance,
    required this.type,
    required this.description,
    this.createdAt,
  });

  factory PointRecordItem.fromJson(Map<String, dynamic> json) {
    return PointRecordItem(
      id: (json['id'] as num?)?.toInt() ?? 0,
      points: (json['points'] as num?)?.toInt() ?? 0,
      balance: (json['balance'] as num?)?.toInt() ?? 0,
      type: json['type']?.toString() ?? '',
      description: json['description']?.toString() ?? '',
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString())
          : null,
    );
  }
}
