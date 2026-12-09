from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional

class TeamRecruitCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=100, description="标题")
    description: str = Field(..., min_length=1, description="描述")
    team_advantage: Optional[str] = Field(None, description="团队优势")
    qr_code_url: Optional[str] = Field(None, description="微信二维码URL")
    expire_days: int = Field(3, ge=1, le=5, description="有效天数(1-5天)")

class TeamRecruitUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    team_advantage: Optional[str] = None
    qr_code_url: Optional[str] = None
    expire_days: Optional[int] = Field(None, ge=1, le=5)
    recruit_status: Optional[str] = Field(None, description="招募状态: searching(寻觅中), found(已找到)")

class TeamRecruitResponse(BaseModel):
    id: int
    user_id: int
    username: str  # 来自关联的 user
    avatar: Optional[str] = ""
    title: str
    description: str
    team_advantage: Optional[str] = None
    qr_code_url: Optional[str] = None
    status: str
    reject_reason: Optional[str] = None
    recruit_status: str = "searching"  # 招募状态
    expire_days: int
    expired_at: Optional[datetime] = None
    view_count: int
    is_active: bool
    created_at: datetime
    
    # 是否已过期
    is_expired: bool = False
    # 是否可以查看（用户是否有权限）
    can_view: bool = True
    # 是否是自己发布的
    is_mine: bool = False

class TeamRecruitListResponse(BaseModel):
    total: int
    items: list[TeamRecruitResponse]
    
class TeamRecruitStatsResponse(BaseModel):
    """用户统计信息"""
    today_published: int  # 今天已发布数量
    today_viewed: int  # 今天已查看数量
    max_publish_per_day: int  # 每天最多发布数量
    max_view_per_day: int  # 每天最多查看数量
    can_publish: bool  # 是否还能发布
    can_view: bool  # 是否还能查看
