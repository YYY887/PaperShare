from sqlalchemy import Column, Integer, String, Boolean, DateTime
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base

class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    avatar = Column(String(500), default="")  # 头像URL
    openid = Column(String(100), unique=True, index=True, nullable=True)  # 微信OpenID
    points = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
    is_admin = Column(Boolean, default=False)
    
    # 封禁相关字段
    reject_count = Column(Integer, default=0)  # 审核不通过次数
    banned_until = Column(DateTime(timezone=True), nullable=True)  # 封禁截止时间
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # 关联表
    ad_records = relationship("AdRecord", back_populates="user")
