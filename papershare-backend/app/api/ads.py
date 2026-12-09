from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from datetime import date, datetime, timezone, timedelta
import logging
from app.core import get_db
from app.models import User, AdRecord, PointRecord, SystemConfig
from app.api.deps import get_current_user, get_admin_user, get_current_user_with_ban_check

# 配置日志
logger = logging.getLogger(__name__)

router = APIRouter()

def get_china_now():
    """获取中国时区的当前时间"""
    china_tz = timezone(timedelta(hours=8))
    now = datetime.now(china_tz)
    logger.info(f"[时间调试] 当前中国时区时间: {now}")
    return now

def get_china_today():
    """获取中国时区的今天日期"""
    today = get_china_now().date()
    logger.info(f"[时间调试] 中国时区今日日期: {today}")
    return today

def get_today_range():
    """获取今天的时间范围（中国时区）"""
    china_tz = timezone(timedelta(hours=8))
    today = get_china_today()
    
    # 今天的开始时间（00:00:00）
    start_time = datetime.combine(today, datetime.min.time()).replace(tzinfo=china_tz)
    # 今天的结束时间（23:59:59.999999）
    end_time = datetime.combine(today, datetime.max.time()).replace(tzinfo=china_tz)
    
    logger.info(f"[时间调试] 今日时间范围: {start_time} ~ {end_time}")
    
    return start_time, end_time

async def get_config_value(db: AsyncSession, key: str, default: int) -> int:
    """获取系统配置值"""
    result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
    config = result.scalar_one_or_none()
    return int(config.value) if config else default

@router.get("/status")
async def get_ad_status(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取用户今日看广告状态"""
    start_time, end_time = get_today_range()
    
    # 查询今日看广告次数
    result = await db.execute(
        select(func.count(AdRecord.id)).where(
            and_(
                AdRecord.user_id == current_user.id,
                AdRecord.created_at >= start_time,
                AdRecord.created_at <= end_time
            )
        )
    )
    today_count = result.scalar() or 0
    
    # 获取每日上限配置
    daily_limit = await get_config_value(db, "ad_daily_limit", 5)
    ad_points = await get_config_value(db, "ad_reward_points", 10)
    
    return {
        "today_count": today_count,
        "daily_limit": daily_limit,
        "points_per_ad": ad_points,
        "can_watch": today_count < daily_limit,
        "remaining": max(0, daily_limit - today_count)
    }

@router.post("/watch")
async def watch_ad(
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user_with_ban_check)
):
    """观看广告获得积分"""
    logger.info(f"[广告观看] 用户 {current_user.id} 开始观看广告")
    
    start_time, end_time = get_today_range()
    logger.info(f"[广告观看] 查询时间范围: {start_time} ~ {end_time}")
    
    # 检查今日观看次数
    result = await db.execute(
        select(func.count(AdRecord.id)).where(
            and_(
                AdRecord.user_id == current_user.id,
                AdRecord.created_at >= start_time,
                AdRecord.created_at <= end_time
            )
        )
    )
    today_count = result.scalar() or 0
    logger.info(f"[广告观看] 用户 {current_user.id} 今日已观看次数: {today_count}")
    
    # 获取配置
    daily_limit = await get_config_value(db, "ad_daily_limit", 5)
    ad_points = await get_config_value(db, "ad_reward_points", 10)
    logger.info(f"[广告观看] 每日限制: {daily_limit}, 每次积分: {ad_points}")
    
    if today_count >= daily_limit:
        logger.warning(f"[广告观看] 用户 {current_user.id} 今日观看次数已达上限: {today_count}/{daily_limit}")
        raise HTTPException(status_code=400, detail=f"今日观看次数已达上限({daily_limit}次)")
    
    # 获取客户端信息
    client_ip = request.client.host if request.client else "unknown"
    user_agent = request.headers.get("user-agent", "")
    
    # 创建观看记录（使用中国时区当前时间）
    current_time = get_china_now()
    logger.info(f"[广告观看] 记录时间: {current_time}")
    
    ad_record = AdRecord(
        user_id=current_user.id,
        ad_type="reward_video",
        points_earned=ad_points,
        ip_address=client_ip,
        user_agent=user_agent,
        created_at=current_time
    )
    db.add(ad_record)
    
    # 增加用户积分
    current_user.points += ad_points
    
    # 记录积分变动
    point_record = PointRecord(
        user_id=current_user.id,
        points=ad_points,
        balance=current_user.points,
        type="ad_reward",
        description=f"观看广告奖励"
    )
    db.add(point_record)
    
    await db.commit()
    
    logger.info(f"[广告观看] 用户 {current_user.id} 观看成功，获得 {ad_points} 积分，总积分: {current_user.points}")
    
    return {
        "success": True,
        "points_earned": ad_points,
        "total_points": current_user.points,
        "today_count": today_count + 1,
        "remaining": max(0, daily_limit - today_count - 1)
    }

@router.get("/records")
async def get_ad_records(
    skip: int = 0,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取用户观看广告记录"""
    logger.info(f"[获取记录] 用户 {current_user.id} 请求广告记录，skip={skip}, limit={limit}")
    
    result = await db.execute(
        select(AdRecord)
        .where(AdRecord.user_id == current_user.id)
        .order_by(AdRecord.created_at.desc())
        .offset(skip).limit(limit)
    )
    records = result.scalars().all()
    
    logger.info(f"[获取记录] 用户 {current_user.id} 找到 {len(records)} 条记录")
    
    # 打印每条记录的时间信息
    for record in records:
        if record.created_at:
            logger.info(f"[获取记录] 记录ID {record.id}: 原始时间={record.created_at}, ISO格式={record.created_at.isoformat()}")
    
    return [
        {
            "id": record.id,
            "ad_type": record.ad_type,
            "points_earned": record.points_earned,
            "created_at": record.created_at.isoformat() if record.created_at else None
        }
        for record in records
    ]

@router.get("/admin/records")
async def get_all_ad_records(
    skip: int = 0,
    limit: int = 50,
    user_id: int = None,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员获取所有广告观看记录"""
    query = select(AdRecord, User.username).join(User, AdRecord.user_id == User.id)
    
    if user_id:
        query = query.where(AdRecord.user_id == user_id)
    
    query = query.order_by(AdRecord.created_at.desc()).offset(skip).limit(limit)
    result = await db.execute(query)
    records = result.all()
    
    return [
        {
            "id": record.AdRecord.id,
            "user_id": record.AdRecord.user_id,
            "username": record.username,
            "ad_type": record.AdRecord.ad_type,
            "points_earned": record.AdRecord.points_earned,
            "ip_address": record.AdRecord.ip_address,
            "user_agent": record.AdRecord.user_agent,
            "created_at": record.AdRecord.created_at.isoformat() if record.AdRecord.created_at else None
        }
        for record in records
    ]

@router.get("/admin/stats")
async def get_ad_stats(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员获取广告统计数据"""
    start_time, end_time = get_today_range()
    
    # 今日观看次数
    today_result = await db.execute(
        select(func.count(AdRecord.id)).where(
            and_(
                AdRecord.created_at >= start_time,
                AdRecord.created_at <= end_time
            )
        )
    )
    today_count = today_result.scalar() or 0
    
    # 总观看次数
    total_result = await db.execute(select(func.count(AdRecord.id)))
    total_count = total_result.scalar() or 0
    
    # 今日观看用户数
    today_users_result = await db.execute(
        select(func.count(func.distinct(AdRecord.user_id))).where(
            and_(
                AdRecord.created_at >= start_time,
                AdRecord.created_at <= end_time
            )
        )
    )
    today_users = today_users_result.scalar() or 0
    
    # 总积分发放
    total_points_result = await db.execute(
        select(func.sum(AdRecord.points_earned))
    )
    total_points = total_points_result.scalar() or 0
    
    return {
        "today_views": today_count,
        "total_views": total_count,
        "today_users": today_users,
        "total_points_given": total_points
    }