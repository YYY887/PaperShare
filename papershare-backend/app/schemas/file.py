from pydantic import BaseModel
from datetime import datetime
from typing import Optional

class FileCreate(BaseModel):
    name: str
    description: Optional[str] = None
    category_id: Optional[int] = None
    icon: Optional[str] = "📄"

class FileResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    category_id: Optional[int]
    category: Optional[str] = None  # 分类名称，用于前端显示
    icon: str
    file_size: int
    file_type: Optional[str]
    uploader_id: int
    uploader_name: Optional[str] = None  # 上传者用户名
    uploader_avatar: Optional[str] = None  # 上传者头像
    status: str
    reject_reason: Optional[str] = None
    download_count: Optional[int] = 0
    like_count: Optional[int] = 0
    comment_count: Optional[int] = 0
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    reviewed_by_ai: Optional[bool] = False
    ai_reason: Optional[str] = None
    cover_url: Optional[str] = None

class FileReview(BaseModel):
    status: str  # approved/rejected
    reject_reason: Optional[str] = None
