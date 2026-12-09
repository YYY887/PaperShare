from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from app.core import get_db, qiniu_client
from app.core.config import settings
from app.core.security import get_password_hash
from app.models import User, File as FileModel
from app.schemas import UserResponse, UserUpdate
from app.api.deps import get_current_user, get_admin_user
import httpx

router = APIRouter()

@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    """获取当前用户信息"""
    return UserResponse.model_validate(current_user, from_attributes=True)

@router.get("/ranking")
async def get_share_ranking(
    limit: int = 20,
    db: AsyncSession = Depends(get_db)
):
    """获取分享排行榜（按上传通过数量排序）"""  
    # 统计每个用户上传且审核通过的文件数量
    result = await db.execute(
        select(
            User.id,
            User.username,
            User.avatar,
            func.count(FileModel.id).label('share_count')
        )
        .join(FileModel, FileModel.uploader_id == User.id)
        .where(FileModel.status == 'approved')
        .group_by(User.id)
        .order_by(func.count(FileModel.id).desc())
        .limit(limit)
    )
    rankings = result.all()
    
    return [{
        "rank": idx + 1,
        "user_id": r.id,
        "username": r.username,
        "avatar": r.avatar or "",
        "share_count": r.share_count
    } for idx, r in enumerate(rankings)]

@router.put("/me", response_model=UserResponse)
async def update_me(
    data: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """修改个人信息"""
    if data.username:
        # 检查用户名是否已存在
        existing = await db.execute(select(User).where(User.username == data.username, User.id != current_user.id))
        if existing.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="用户名已存在")
        current_user.username = data.username
    
    if data.email:
        # 检查邮箱是否已存在
        existing = await db.execute(select(User).where(User.email == data.email, User.id != current_user.id))
        if existing.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="邮箱已存在")
        current_user.email = data.email
    
    if data.password:
        current_user.hashed_password = get_password_hash(data.password)
    
    await db.commit()
    await db.refresh(current_user)
    return UserResponse.model_validate(current_user, from_attributes=True)

@router.post("/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """上传头像"""
    content = await file.read()
    result = qiniu_client.upload_file(content, f"avatar_{current_user.id}_{file.filename}")
    if not result["success"]:
        raise HTTPException(status_code=500, detail="上传失败")
    
    current_user.avatar = result["url"]
    await db.commit()
    return {"success": True, "avatar": result["url"]}

@router.post("/avatar-url")
async def set_avatar_url(
    data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """直接设置头像 URL（用于微信头像）"""
    avatar_url = data.get("avatar_url")
    if not avatar_url:
        raise HTTPException(status_code=400, detail="头像 URL 不能为空")
    
    current_user.avatar = avatar_url
    await db.commit()
    return {"success": True, "avatar": avatar_url}

@router.get("/", response_model=list[UserResponse])
async def list_users(
    skip: int = 0,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员获取用户列表"""
    result = await db.execute(select(User).offset(skip).limit(limit))
    users = result.scalars().all()
    return [UserResponse.model_validate(u, from_attributes=True) for u in users]

@router.put("/{user_id}/toggle-active")
async def toggle_user_active(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员启用/禁用用户"""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    
    user.is_active = not user.is_active
    await db.commit()
    
    return {"success": True, "is_active": user.is_active}
