from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.sql import func
from app.core.database import Base

class File(Base):
    __tablename__ = "files"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text)
    category_id = Column(Integer, ForeignKey("categories.id"), index=True, nullable=True)
    icon = Column(String(50), default="📄")
    
    # 七牛云存储信息
    qiniu_key = Column(String(255), nullable=False)
    file_url = Column(String(500), nullable=False)
    file_size = Column(Integer, default=0)
    file_type = Column(String(100))  # 增加长度以支持长 MIME 类型
    
    # 上传者信息
    uploader_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # 审核状态: pending/approved/rejected
    status = Column(String(20), default="pending", index=True)
    reject_reason = Column(Text)
    reviewed_by = Column(Integer, ForeignKey("users.id"))
    reviewed_at = Column(DateTime(timezone=True))

    # 预生成封面与首页预览缓存键（仅上传/审核时写入）
    cover_key = Column(String(255), nullable=True)
    preview_key = Column(String(255), nullable=True)
    
    # AI审核信息
    reviewed_by_ai = Column(Boolean, default=False)
    ai_reason = Column(Text)
    
    # 统计
    download_count = Column(Integer, default=0)
    like_count = Column(Integer, default=0)
    comment_count = Column(Integer, default=0)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
