from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import date
from app.core import get_db
from app.models import User, SignInRecord, PointRecord, SystemConfig
from app.schemas import SignInResponse, PointRecordResponse
from app.api.deps import get_current_user, get_admin_user, get_current_user_with_ban_check

router = APIRouter()

async def get_config_value(db: AsyncSession, key: str, default: int) -> int:
    """获取系统配置值"""
    result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
    config = result.scalar_one_or_none()
    return int(config.value) if config else default

@router.post("/sign-in", response_model=SignInResponse)
async def sign_in(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user_with_ban_check)
):
    """每日签到"""
    from datetime import timedelta
    
    today = date.today()
    
    # 检查今天是否已签到
    result = await db.execute(
        select(SignInRecord).where(
            SignInRecord.user_id == current_user.id,
            SignInRecord.sign_date == today
        )
    )
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="今天已经签到过了")
    
    # 获取用户最近的签到记录，计算连续签到天数
    result = await db.execute(
        select(SignInRecord)
        .where(SignInRecord.user_id == current_user.id)
        .order_by(SignInRecord.sign_date.desc())
        .limit(30)  # 最多查30天
    )
    recent_records = result.scalars().all()
    
    # 计算连续签到天数
    consecutive_days = 1  # 今天签到算1天
    yesterday = today - timedelta(days=1)
    
    for record in recent_records:
        if record.sign_date == yesterday:
            consecutive_days += 1
            yesterday -= timedelta(days=1)
        else:
            break
    
    # 获取基础签到积分
    base_points = await get_config_value(db, "sign_in_points", 10)
    
    # 计算连续签到奖励
    bonus_points = 0
    bonus_message = ""
    
    # 连续签到奖励配置
    if consecutive_days >= 30:
        bonus_points = await get_config_value(db, "sign_in_bonus_30", 100)
        bonus_message = "连续签到30天奖励"
    elif consecutive_days >= 15:
        bonus_points = await get_config_value(db, "sign_in_bonus_15", 50)
        bonus_message = "连续签到15天奖励"
    elif consecutive_days >= 7:
        bonus_points = await get_config_value(db, "sign_in_bonus_7", 20)
        bonus_message = "连续签到7天奖励"
    elif consecutive_days >= 3:
        bonus_points = await get_config_value(db, "sign_in_bonus_3", 5)
        bonus_message = "连续签到3天奖励"
    
    total_points = base_points + bonus_points
    
    # 创建签到记录
    sign_record = SignInRecord(
        user_id=current_user.id,
        sign_date=today,
        points_earned=total_points,
        consecutive_days=consecutive_days
    )
    db.add(sign_record)
    
    # 增加积分
    current_user.points += total_points
    
    # 记录积分变动
    description = f"每日签到奖励(连续{consecutive_days}天)"
    if bonus_message:
        description += f" + {bonus_message}"
    
    point_record = PointRecord(
        user_id=current_user.id,
        points=total_points,
        balance=current_user.points,
        type="sign_in",
        description=description
    )
    db.add(point_record)
    
    await db.commit()
    
    return SignInResponse(
        success=True,
        message=f"签到成功！连续签到{consecutive_days}天",
        points_earned=total_points,
        base_points=base_points,
        bonus_points=bonus_points,
        consecutive_days=consecutive_days,
        total_points=current_user.points,
        sign_date=today
    )

@router.get("/sign-in/status")
async def get_sign_in_status(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取今日签到状态"""
    today = date.today()
    result = await db.execute(
        select(SignInRecord).where(
            SignInRecord.user_id == current_user.id,
            SignInRecord.sign_date == today
        )
    )
    signed = result.scalar_one_or_none() is not None
    return {"signed_today": signed, "current_points": current_user.points}

@router.get("/records", response_model=list[PointRecordResponse])
async def get_point_records(
    skip: int = 0,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取积分变动记录"""
    result = await db.execute(
        select(PointRecord)
        .where(PointRecord.user_id == current_user.id)
        .order_by(PointRecord.created_at.desc())
        .offset(skip).limit(limit)
    )
    records = result.scalars().all()
    return [PointRecordResponse.model_validate(r, from_attributes=True) for r in records]

@router.post("/adjust/{user_id}")
async def adjust_points(
    user_id: int,
    points: int,
    reason: str,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员调整用户积分"""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    
    user.points += points
    if user.points < 0:
        user.points = 0
    
    # 记录积分变动
    point_record = PointRecord(
        user_id=user.id,
        points=points,
        balance=user.points,
        type="admin_adjust",
        description=f"管理员调整: {reason}"
    )
    db.add(point_record)
    
    await db.commit()
    
    return {"success": True, "new_balance": user.points}
@router.get("/sign-in/records")
async def get_sign_in_records(
    limit: int = 30,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取用户签到记录"""
    result = await db.execute(
        select(SignInRecord)
        .where(SignInRecord.user_id == current_user.id)
        .order_by(SignInRecord.sign_date.desc())
        .limit(limit)
    )
    records = result.scalars().all()
    
    return [
        {
            "id": record.id,
            "sign_date": record.sign_date.isoformat(),
            "points_earned": record.points_earned,
            "consecutive_days": record.consecutive_days
        }
        for record in records
    ]

@router.get("/sign-in/config")
async def get_sign_in_config(
    db: AsyncSession = Depends(get_db)
):
    """获取签到奖励配置（公开接口）"""
    base_points = await get_config_value(db, "sign_in_points", 10)
    bonus_3 = await get_config_value(db, "sign_in_bonus_3", 5)
    bonus_7 = await get_config_value(db, "sign_in_bonus_7", 20)
    bonus_15 = await get_config_value(db, "sign_in_bonus_15", 50)
    bonus_30 = await get_config_value(db, "sign_in_bonus_30", 100)
    
    return {
        "base_points": base_points,
        "milestones": [
            {"days": 3, "bonus": bonus_3},
            {"days": 7, "bonus": bonus_7},
            {"days": 15, "bonus": bonus_15},
            {"days": 30, "bonus": bonus_30}
        ]
    }