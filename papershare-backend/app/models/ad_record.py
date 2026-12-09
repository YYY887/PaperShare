from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from datetime import datetime, timezone, timedelta
from app.core.database import Base

def get_china_now():
    """获取中国时区的当前时间"""
    china_tz = timezone(timedelta(hours=8))
    return datetime.now(china_tz)

class AdRecord(Base):
    """广告观看记录"""
    __tablename__ = "ad_records"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    ad_type = Column(String(50), nullable=False, default="reward_video")  # 广告类型
    points_earned = Column(Integer, nullable=False, default=10)  # 获得积分
    ip_address = Column(String(45))  # IP地址
    user_agent = Column(Text)  # 用户代理
    created_at = Column(DateTime, default=get_china_now, index=True)
    
    # 关联用户
    user = relationship("User", back_populates="ad_records")