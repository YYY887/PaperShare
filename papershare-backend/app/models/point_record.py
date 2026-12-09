from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.sql import func
from app.core.database import Base

class PointRecord(Base):
    __tablename__ = "point_records"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    points = Column(Integer, nullable=False)  # 正数增加，负数减少
    balance = Column(Integer, nullable=False)  # 变动后余额
    type = Column(String(50), nullable=False)  # sign_in/upload/download/admin_adjust
    description = Column(Text)
    related_file_id = Column(Integer, ForeignKey("files.id"))
    created_at = Column(DateTime(timezone=True), server_default=func.now())
