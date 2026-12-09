from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime
from datetime import datetime
from app.core.database import Base


class Announcement(Base):
    __tablename__ = "announcements"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(100), nullable=False)
    content = Column(Text, nullable=False)
    copyable_text = Column(Text, nullable=True)  # 可复制的内容
    image_url = Column(String(500), nullable=True)  # 图片URL
    is_active = Column(Boolean, default=True)
    sort_order = Column(Integer, default=0)  # 排序，数字越大越靠前
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
