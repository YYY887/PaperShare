from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime
from app.core import get_db, decode_token
from app.models import User

security = HTTPBearer()

def check_user_banned(user: User) -> None:
    """检查用户是否被封禁，如果封禁则抛出异常"""
    if user.banned_until and user.banned_until > datetime.utcnow():
        # 计算剩余封禁时间
        remaining = user.banned_until - datetime.utcnow()
        hours = int(remaining.total_seconds() // 3600)
        minutes = int((remaining.total_seconds() % 3600) // 60)
        
        if hours > 0:
            time_str = f"{hours}小时{minutes}分钟"
        else:
            time_str = f"{minutes}分钟"
        
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, 
            detail=f"当前账户封禁中，剩余{time_str}解封"
        )

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db)
) -> User:
    token = credentials.credentials
    payload = decode_token(token)
    
    if not payload:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="无效的认证凭证")
    
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="无效的认证凭证")
    
    result = await db.execute(select(User).where(User.id == int(user_id)))
    user = result.scalar_one_or_none()
    
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="用户不存在或已禁用")
    
    return user

async def get_current_user_with_ban_check(
    current_user: User = Depends(get_current_user)
) -> User:
    """获取当前用户并检查封禁状态（用于需要封禁检查的接口）"""
    check_user_banned(current_user)
    return current_user

async def get_admin_user(current_user: User = Depends(get_current_user)) -> User:
    if not current_user.is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="需要管理员权限")
    return current_user
