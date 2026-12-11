from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core import get_db, get_password_hash, verify_password, create_access_token, create_refresh_token, decode_token
from app.core.email import send_verification_code, verify_code
from app.models import User, PointRecord, SystemConfig
from app.schemas import UserCreate, UserLogin, UserResponse, Token
from pydantic import BaseModel, EmailStr

router = APIRouter()

class SendCodeRequest(BaseModel):
    email: EmailStr

class VerifyCodeRequest(BaseModel):
    email: EmailStr
    code: str

class ResetPasswordRequest(BaseModel):
    email: EmailStr
    code: str
    new_password: str

class CheckRegisterRequest(BaseModel):
    username: str
    email: EmailStr


@router.post("/check-register")
async def check_register_availability(
    request: CheckRegisterRequest,
    db: AsyncSession = Depends(get_db),
):
    """注册前预检查用户名与邮箱格式及占用情况"""
    username = (request.username or "").strip()
    email = str(request.email).strip()

    if len(username) < 2 or len(username) > 20:
        raise HTTPException(status_code=400, detail="用户名长度需在 2-20 个字符之间")
    if "@" in username or any(ch.isspace() for ch in username):
        raise HTTPException(status_code=400, detail="用户名不能包含 @ 或空格")

    existing_user = await db.scalar(select(User).where(User.username == username))
    if existing_user:
        raise HTTPException(status_code=400, detail="用户名已存在，请更换其他用户名")

    existing_email = await db.scalar(select(User).where(User.email == email))
    if existing_email:
        raise HTTPException(status_code=400, detail="该邮箱已被注册，请直接登录")

    return {"ok": True}


@router.post("/send-code")
async def send_code(request: SendCodeRequest, db: AsyncSession = Depends(get_db)):
    """发送邮箱验证码"""
    # 从数据库获取邮箱配置
    result = await db.execute(
        select(SystemConfig).where(SystemConfig.key.in_(["smtp_user", "smtp_password"]))
    )
    configs = result.scalars().all()
    config_dict = {c.key: c.value for c in configs}
    
    smtp_user = config_dict.get("smtp_user", "")
    smtp_password = config_dict.get("smtp_password", "")
    
    if not smtp_user or not smtp_password:
        raise HTTPException(status_code=500, detail="邮箱服务未配置，请联系管理员")
    
    success, message = await send_verification_code(
        to_email=request.email,
        smtp_user=smtp_user,    
        smtp_password=smtp_password
    )
    
    if not success:
        raise HTTPException(status_code=500, detail=message)
    
    return {"success": True, "message": "验证码已发送"}

@router.post("/verify-code")
async def verify_email_code(request: VerifyCodeRequest):
    """验证邮箱验证码"""
    success, message = verify_code(request.email, request.code)
    
    if not success:
        raise HTTPException(status_code=400, detail=message)
    
    return {"success": True, "message": message}

@router.post("/reset-password", response_model=Token)
async def reset_password(request: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    """通过邮箱验证码重置密码并自动登录"""
    # 验证验证码
    success, message = verify_code(request.email, request.code)
    if not success:
        raise HTTPException(status_code=400, detail=message)
    
    # 查找用户
    result = await db.execute(select(User).where(User.email == request.email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="该邮箱未注册")
    
    # 更新密码
    user.hashed_password = get_password_hash(request.new_password)
    await db.commit()
    await db.refresh(user)
    
    # 生成 token 实现自动登录
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})
    
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user, from_attributes=True)
    )

@router.post("/register", response_model=Token)
async def register(user_data: UserCreate, db: AsyncSession = Depends(get_db)):
    """用户注册"""
    # 验证邮箱验证码
    if not user_data.code or not user_data.code.strip():
        raise HTTPException(status_code=400, detail="请输入邮箱验证码")
    success, message = verify_code(user_data.email, user_data.code.strip())
    if not success:
        raise HTTPException(status_code=400, detail=message)
    
    # 检查用户名是否存在
    result = await db.execute(select(User).where(User.username == user_data.username))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="用户名已存在")
    
    # 检查邮箱是否存在
    result = await db.execute(select(User).where(User.email == user_data.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="邮箱已被注册")
    
    # 注册赠送积分
    register_bonus = 4
    
    # 创建用户
    user = User(
        username=user_data.username,
        email=user_data.email,
        hashed_password=get_password_hash(user_data.password),
        points=register_bonus
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    
    # 记录注册赠送积分
    point_record = PointRecord(
        user_id=user.id,
        points=register_bonus,
        balance=register_bonus,
        type="register",
        description="注册赠送积分"
    )
    db.add(point_record)
    await db.commit()
    
    # 生成 token
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})
    
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user, from_attributes=True)
    )

@router.post("/login", response_model=Token)
async def login(user_data: UserLogin, db: AsyncSession = Depends(get_db)):
    """用户登录（支持用户名或邮箱）"""
    identifier = (user_data.username or "").strip()
    if "@" in identifier:
        result = await db.execute(select(User).where(User.email == identifier))
    else:
        result = await db.execute(select(User).where(User.username == identifier))
    user = result.scalar_one_or_none()
    
    if not user or not verify_password(user_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="账号或密码错误")
    
    if not user.is_active:
        raise HTTPException(status_code=403, detail="账号已被禁用")
    
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})
    
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user, from_attributes=True)
    )


class EmailLoginRequest(BaseModel):
    email: EmailStr
    code: str


@router.post("/login-by-code", response_model=Token)
async def login_by_code(request: EmailLoginRequest, db: AsyncSession = Depends(get_db)):
    """邮箱验证码登录（账号必须已存在）"""
    success, message = verify_code(request.email, request.code.strip())
    if not success:
        raise HTTPException(status_code=400, detail=message)
    
    result = await db.execute(select(User).where(User.email == request.email))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="该邮箱未注册")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="账号已被禁用")
    
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})
    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        user=UserResponse.model_validate(user, from_attributes=True),
    )

@router.post("/refresh")
async def refresh_token(refresh_token: str, db: AsyncSession = Depends(get_db)):
    """刷新 access token"""
    payload = decode_token(refresh_token)
    if not payload:
        raise HTTPException(status_code=401, detail="无效的 refresh token")
    
    # 验证是 refresh token
    if payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="无效的 token 类型")
    
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="无效的 token")
    
    # 验证用户存在且有效
    result = await db.execute(select(User).where(User.id == int(user_id)))
    user = result.scalar_one_or_none()
    
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="用户不存在或已被禁用")
    
    # 生成新的 access token
    new_access_token = create_access_token(data={"sub": str(user.id)})
    
    return {
        "access_token": new_access_token,
        "token_type": "bearer"
    }
