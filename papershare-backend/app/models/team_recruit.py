from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean, ForeignKey
from sqlalchemy.sql import func
from sqlalchemy.orm import relationship
from app.core.database import Base

class TeamRecruit(Base):
    """队伍招募信息"""
    __tablename__ = "team_recruits"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    # 基本信息
    title = Column(String(100), nullable=False)  # 标题
    description = Column(Text, nullable=False)  # 描述
    team_advantage = Column(Text)  # 团队优势
    qr_code_url = Column(String(500))  # 微信二维码图片URL
    
    # 招募状态
    recruit_status = Column(String(20), default="searching")  # searching(寻觅中), found(已找到)
    
    # 审核状态
    status = Column(String(20), default="pending")  # pending, approved, rejected
    ai_review_result = Column(Text)  # AI审核结果
    reject_reason = Column(String(500))  # 拒绝原因
    
    # 时效性
    expire_days = Column(Integer, default=3)  # 有效天数 1-5
    expired_at = Column(DateTime(timezone=True))  # 过期时间
    
    # 统计
    view_count = Column(Integer, default=0)  # 查看次数
    
    # 状态
    is_active = Column(Boolean, default=True)  # 是否激活
    
    # 时间戳
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # 关系
    user = relationship("User", backref="team_recruits")


class TeamRecruitView(Base):
    """队伍招募查看记录"""
    __tablename__ = "team_recruit_views"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    recruit_id = Column(Integer, ForeignKey("team_recruits.id"), nullable=False)
    
    # 时间戳
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # 关系
    user = relationship("User")
    recruit = relationship("TeamRecruit")
