-- PaperShare 聊天室消息表
-- 用途：持久化 Web 聊天室文本/图片消息、引用关系与发送者快照。

CREATE TABLE IF NOT EXISTS `chat_messages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `public_id` VARCHAR(64) NOT NULL,
  `user_id` INT NULL,
  `username` VARCHAR(50) NOT NULL,
  `avatar` VARCHAR(500) NULL DEFAULT '',
  `is_assistant` TINYINT(1) NOT NULL DEFAULT 0,
  `content` TEXT NOT NULL,
  `content_type` VARCHAR(20) NOT NULL DEFAULT 'text',
  `reply_to_public_id` VARCHAR(64) NULL,
  `reply_snapshot` TEXT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_chat_messages_public_id` (`public_id`),
  KEY `ix_chat_messages_user_id` (`user_id`),
  KEY `ix_chat_messages_reply_to_public_id` (`reply_to_public_id`),
  CONSTRAINT `fk_chat_messages_user_id`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
