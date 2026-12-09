from pydantic import BaseModel, EmailStr
from datetime import datetime, date
from typing import Optional

class UserCreate(BaseModel):
    username: str
    email: EmailStr
    password: str
    code: Optional[str] = None  # 邮箱验证码（注册时必填）

class UserLogin(BaseModel):
    username: str
    password: str

class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    avatar: Optional[str] = ""
    openid: Optional[str] = None  # 微信OpenID
    points: int
    is_active: bool
    is_admin: bool
    role: Optional[str] = None  # 兼容字段：admin/user
    role_name: Optional[str] = "普通用户"  # 角色名称
    reject_count: int = 0
    banned_until: Optional[datetime] = None
    created_at: datetime
    
    def model_post_init(self, __context):
        """初始化后设置 role 字段"""
        if self.role is None:
            self.role = "admin" if self.is_admin else "user"

class UserUpdate(BaseModel):
    username: Optional[str] = None
    email: Optional[EmailStr] = None
    password: Optional[str] = None

class Token(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    user: UserResponse
    user_info: Optional[UserResponse] = None  # 兼容字段
    
    def model_post_init(self, __context):
        """初始化后设置 user_info 字段"""
        if self.user_info is None:
            self.user_info = self.user

class SignInResponse(BaseModel):
    success: bool
    message: str
    points_earned: int
    base_points: int
    bonus_points: int
    consecutive_days: int
    total_points: int
    sign_date: date
