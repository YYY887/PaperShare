from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.sql import func
from app.core.database import Base

class Comment(Base):
    __tablename__ = "comments"
    
    id = Column(Integer, primary_key=True, index=True)
    file_id = Column(Integer, ForeignKey("files.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    content = Column(Text, nullable=False)
    
    # 回复相关
    parent_id = Column(Integer, ForeignKey("comments.id"), nullable=True, index=True)  # 父评论ID
    reply_to_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)  # 回复的用户ID
    
    # AI审核
    is_flagged = Column(Boolean, default=False)  # 是否被标记为问题评论
    flag_reason = Column(String(255))  # 标记原因
    
    # 是否举报文件不符实
    is_report = Column(Boolean, default=False)  # 是否是举报评论
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Like(Base):
    __tablename__ = "likes"
    
    id = Column(Integer, primary_key=True, index=True)
    file_id = Column(Integer, ForeignKey("files.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
