from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, or_
from datetime import datetime, timedelta
from app.core import get_db, qiniu_client
from app.core.config import settings
from app.models import TeamRecruit, TeamRecruitView, User, SystemConfig
from app.schemas.team_recruit import (
    TeamRecruitCreate, 
    TeamRecruitUpdate, 
    TeamRecruitResponse,
    TeamRecruitListResponse,
    TeamRecruitStatsResponse
)
from app.api.deps import get_current_user, get_admin_user
from typing import Optional
import httpx
import json

router = APIRouter()

# 默认配置
DEFAULT_MAX_PUBLISH_PER_DAY = 3  # 每天最多发布3条
DEFAULT_MAX_VIEW_PER_DAY = 20  # 每天最多查看20条

async def review_text_content(text: str) -> tuple[bool, str]:
    """
    使用 AI 审核文本内容
    返回: (是否通过, 原因)
    """
    if not settings.AI_API_KEY:
        return True, "AI审核未配置，自动通过"
    
    prompt = f"""你是一个内容审核专家，请审核以下招募信息是否合规。

内容：
{text}

审核标准：
1. 不能包含违法、色情、暴力、政治敏感内容
2. 不能包含广告营销、诈骗信息
3. 不能包含人身攻击、歧视性言论
4. 应该是正常的学习、工作相关的招募信息

请只返回JSON格式：{{"approved": true/false, "reason": "原因"}}
"""
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                settings.AI_CHAT_COMPLETIONS_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": "你是一个内容审核专家，必须返回JSON格式的审核结果。"},
                        {"role": "user", "content": prompt}
                    ],
                    "temperature": 0.1,
                    "max_tokens": 200
                }
            )
            
            if response.status_code != 200:
                print(f"AI审核请求失败: {response.status_code}")
                return True, "AI审核服务异常，自动通过"
            
            result = response.json()
            content = result.get("choices", [{}])[0].get("message", {}).get("content", "")
            
            # 解析JSON
            content = content.strip()
            if content.startswith("```"):
                content = content.split("```")[1]
                if content.startswith("json"):
                    content = content[4:]
            
            review_result = json.loads(content)
            approved = review_result.get("approved", True)
            reason = review_result.get("reason", "审核完成")
            
            return approved, reason
            
    except Exception as e:
        print(f"AI审核异常: {e}")
        return True, "AI审核异常，自动通过"

async def get_config_value(db: AsyncSession, key: str, default: int) -> int:
    """获取配置值"""
    result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
    config = result.scalar_one_or_none()
    if config and config.value:
        try:
            return int(config.value)
        except:
            pass
    return default

async def get_today_stats(db: AsyncSession, user_id: int):
    """获取用户今天的统计信息"""
    today_start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    
    # 今天发布的数量
    result = await db.execute(
        select(func.count(TeamRecruit.id))
        .where(
            and_(
                TeamRecruit.user_id == user_id,
                TeamRecruit.created_at >= today_start
            )
        )
    )
    today_published = result.scalar() or 0
    
    # 今天查看的数量
    result = await db.execute(
        select(func.count(TeamRecruitView.id))
        .where(
            and_(
                TeamRecruitView.user_id == user_id,
                TeamRecruitView.created_at >= today_start
            )
        )
    )
    today_viewed = result.scalar() or 0
    
    # 获取配置
    max_publish = await get_config_value(db, "team_recruit_max_publish_per_day", DEFAULT_MAX_PUBLISH_PER_DAY)
    max_view = await get_config_value(db, "team_recruit_max_view_per_day", DEFAULT_MAX_VIEW_PER_DAY)
    
    return {
        "today_published": today_published,
        "today_viewed": today_viewed,
        "max_publish_per_day": max_publish,
        "max_view_per_day": max_view,
        "can_publish": today_published < max_publish,
        "can_view": today_viewed < max_view
    }

@router.get("/stats", response_model=TeamRecruitStatsResponse)
async def get_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取用户统计信息"""
    stats = await get_today_stats(db, current_user.id)
    return TeamRecruitStatsResponse(**stats)

@router.get("/", response_model=TeamRecruitListResponse)
async def list_recruits(
    skip: int = 0,
    limit: int = 20,
    status: Optional[str] = "approved",
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user)
):
    """获取招募列表（仅显示审核通过且未过期的）"""
    now = datetime.now()  # 使用不带时区的 datetime
    
    # 构建查询条件
    conditions = [
        TeamRecruit.is_active == True,
        or_(
            TeamRecruit.expired_at == None,
            TeamRecruit.expired_at > now
        )
    ]
    
    if status:
        conditions.append(TeamRecruit.status == status)
    
    # 查询总数
    count_result = await db.execute(
        select(func.count(TeamRecruit.id)).where(and_(*conditions))
    )
    total = count_result.scalar() or 0
    
    # 查询列表
    result = await db.execute(
        select(TeamRecruit, User.username, User.avatar)
        .join(User, TeamRecruit.user_id == User.id)
        .where(and_(*conditions))
        .order_by(TeamRecruit.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    rows = result.all()
    
    # 获取用户今天的查看统计
    stats = await get_today_stats(db, current_user.id) if current_user else None
    
    items = []
    for recruit, username, avatar in rows:
        is_expired = recruit.expired_at and recruit.expired_at < now
        is_mine = current_user and recruit.user_id == current_user.id
        can_view = is_mine or (stats and stats["can_view"]) if current_user else False
        
        items.append(TeamRecruitResponse(
            id=recruit.id,
            user_id=recruit.user_id,
            username=username,
            avatar=avatar or "",
            title=recruit.title,
            description=recruit.description,
            team_advantage=recruit.team_advantage,
            qr_code_url=recruit.qr_code_url if (is_mine or can_view) else None,  # 只有自己或有查看权限才能看到二维码
            status=recruit.status,
            reject_reason=recruit.reject_reason,
            recruit_status=recruit.recruit_status or "searching",
            expire_days=recruit.expire_days,
            expired_at=recruit.expired_at,
            view_count=recruit.view_count,
            is_active=recruit.is_active,
            created_at=recruit.created_at,
            is_expired=is_expired,
            can_view=can_view,
            is_mine=is_mine
        ))
    
    return TeamRecruitListResponse(total=total, items=items)

@router.get("/my", response_model=TeamRecruitListResponse)
async def get_my_recruits(
    skip: int = 0,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取我发布的招募信息"""
    # 查询总数
    count_result = await db.execute(
        select(func.count(TeamRecruit.id))
        .where(
            TeamRecruit.user_id == current_user.id,
            TeamRecruit.is_active == True
        )
    )
    total = count_result.scalar() or 0
    
    # 查询列表
    result = await db.execute(
        select(TeamRecruit)
        .where(
            TeamRecruit.user_id == current_user.id,
            TeamRecruit.is_active == True
        )
        .order_by(TeamRecruit.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    recruits = result.scalars().all()
    
    now = datetime.now()
    items = []
    for recruit in recruits:
        is_expired = recruit.expired_at and recruit.expired_at < now
        items.append(TeamRecruitResponse(
            id=recruit.id,
            user_id=recruit.user_id,
            username=current_user.username,
            avatar=current_user.avatar or "",
            title=recruit.title,
            description=recruit.description,
            team_advantage=recruit.team_advantage,
            qr_code_url=recruit.qr_code_url,
            status=recruit.status,
            reject_reason=recruit.reject_reason,
            recruit_status=recruit.recruit_status or "searching",
            expire_days=recruit.expire_days,
            expired_at=recruit.expired_at,
            view_count=recruit.view_count,
            is_active=recruit.is_active,
            created_at=recruit.created_at,
            is_expired=is_expired,
            can_view=True,
            is_mine=True
        ))
    
    return TeamRecruitListResponse(total=total, items=items)

@router.post("/", response_model=TeamRecruitResponse)
async def create_recruit(
    data: TeamRecruitCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """发布招募信息"""
    # 检查今天是否还能发布
    stats = await get_today_stats(db, current_user.id)
    if not stats["can_publish"]:
        raise HTTPException(
            status_code=400, 
            detail=f"今天已达到发布上限({stats['max_publish_per_day']}条)，请明天再试"
        )
    
    # AI 审核内容
    review_text = f"{data.title}\n{data.description}"
    if data.team_advantage:
        review_text += f"\n{data.team_advantage}"
    
    is_appropriate, reason = await review_text_content(review_text)
    
    # 计算过期时间
    expired_at = datetime.now() + timedelta(days=data.expire_days)
    
    # 创建招募信息
    recruit = TeamRecruit(
        user_id=current_user.id,
        title=data.title,
        description=data.description,
        team_advantage=data.team_advantage,
        qr_code_url=data.qr_code_url,
        expire_days=data.expire_days,
        expired_at=expired_at,
        status="approved" if is_appropriate else "rejected",
        ai_review_result=reason,
        reject_reason=None if is_appropriate else reason
    )
    
    db.add(recruit)
    await db.commit()
    await db.refresh(recruit)
    
    return TeamRecruitResponse(
        id=recruit.id,
        user_id=recruit.user_id,
        username=current_user.username,
        avatar=current_user.avatar or "",
        title=recruit.title,
        description=recruit.description,
        team_advantage=recruit.team_advantage,
        qr_code_url=recruit.qr_code_url,
        status=recruit.status,
        reject_reason=recruit.reject_reason,
        recruit_status=recruit.recruit_status or "searching",
        expire_days=recruit.expire_days,
        expired_at=recruit.expired_at,
        view_count=recruit.view_count,
        is_active=recruit.is_active,
        created_at=recruit.created_at,
        is_expired=False,
        can_view=True,
        is_mine=True
    )

@router.get("/{recruit_id}", response_model=TeamRecruitResponse)
async def get_recruit_detail(
    recruit_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取招募详情（会记录查看次数）"""
    result = await db.execute(
        select(TeamRecruit, User.username, User.avatar)
        .join(User, TeamRecruit.user_id == User.id)
        .where(TeamRecruit.id == recruit_id)
    )
    row = result.first()
    
    if not row:
        raise HTTPException(status_code=404, detail="招募信息不存在")
    
    recruit, username, avatar = row
    is_mine = recruit.user_id == current_user.id
    
    # 如果不是自己的，检查查看权限并记录查看
    if not is_mine:
        stats = await get_today_stats(db, current_user.id)
        if not stats["can_view"]:
            raise HTTPException(
                status_code=403,
                detail=f"今天已达到查看上限({stats['max_view_per_day']}条)，请明天再试"
            )
        
        # 检查今天是否已经查看过这条信息
        today_start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        result = await db.execute(
            select(TeamRecruitView)
            .where(
                and_(
                    TeamRecruitView.user_id == current_user.id,
                    TeamRecruitView.recruit_id == recruit_id,
                    TeamRecruitView.created_at >= today_start
                )
            )
        )
        existing_view = result.scalar_one_or_none()
        
        if not existing_view:
            # 记录查看
            view_record = TeamRecruitView(
                user_id=current_user.id,
                recruit_id=recruit_id
            )
            db.add(view_record)
            
            # 增加查看次数
            recruit.view_count += 1
            await db.commit()
    
    now = datetime.now()
    is_expired = recruit.expired_at and recruit.expired_at < now
    
    return TeamRecruitResponse(
        id=recruit.id,
        user_id=recruit.user_id,
        username=username,
        avatar=avatar or "",
        title=recruit.title,
        description=recruit.description,
        team_advantage=recruit.team_advantage,
        qr_code_url=recruit.qr_code_url,
        status=recruit.status,
        reject_reason=recruit.reject_reason,
        expire_days=recruit.expire_days,
        expired_at=recruit.expired_at,
        view_count=recruit.view_count,
        is_active=recruit.is_active,
        created_at=recruit.created_at,
        is_expired=is_expired,
        can_view=True,
        is_mine=is_mine
    )

@router.put("/{recruit_id}", response_model=TeamRecruitResponse)
async def update_recruit(
    recruit_id: int,
    data: TeamRecruitUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """更新招募信息（只能更新自己的）"""
    result = await db.execute(
        select(TeamRecruit).where(TeamRecruit.id == recruit_id)
    )
    recruit = result.scalar_one_or_none()
    
    if not recruit:
        raise HTTPException(status_code=404, detail="招募信息不存在")
    
    if recruit.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="无权修改他人的招募信息")
    
    # 更新字段
    if data.title is not None:
        recruit.title = data.title
    if data.description is not None:
        recruit.description = data.description
    if data.team_advantage is not None:
        recruit.team_advantage = data.team_advantage
    if data.qr_code_url is not None:
        recruit.qr_code_url = data.qr_code_url
    if data.expire_days is not None:
        recruit.expire_days = data.expire_days
        recruit.expired_at = datetime.now() + timedelta(days=data.expire_days)
    if data.recruit_status is not None:
        recruit.recruit_status = data.recruit_status
    
    # 只有修改了内容才重新 AI 审核
    if data.title is not None or data.description is not None or data.team_advantage is not None:
        review_text = f"{recruit.title}\n{recruit.description}"
        if recruit.team_advantage:
            review_text += f"\n{recruit.team_advantage}"
        
        is_appropriate, reason = await review_text_content(review_text)
        recruit.status = "approved" if is_appropriate else "rejected"
        recruit.ai_review_result = reason
        recruit.reject_reason = None if is_appropriate else reason
    
    await db.commit()
    await db.refresh(recruit)
    
    now = datetime.now()
    is_expired = recruit.expired_at and recruit.expired_at < now
    
    return TeamRecruitResponse(
        id=recruit.id,
        user_id=recruit.user_id,
        username=current_user.username,
        avatar=current_user.avatar or "",
        title=recruit.title,
        description=recruit.description,
        team_advantage=recruit.team_advantage,
        qr_code_url=recruit.qr_code_url,
        status=recruit.status,
        reject_reason=recruit.reject_reason,
        recruit_status=recruit.recruit_status or "searching",
        expire_days=recruit.expire_days,
        expired_at=recruit.expired_at,
        view_count=recruit.view_count,
        is_active=recruit.is_active,
        created_at=recruit.created_at,
        is_expired=is_expired,
        can_view=True,
        is_mine=True
    )

@router.delete("/{recruit_id}")
async def delete_recruit(
    recruit_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """删除招募信息（只能删除自己的）"""
    result = await db.execute(
        select(TeamRecruit).where(TeamRecruit.id == recruit_id)
    )
    recruit = result.scalar_one_or_none()
    
    if not recruit:
        raise HTTPException(status_code=404, detail="招募信息不存在")
    
    if recruit.user_id != current_user.id and not current_user.is_admin:
        raise HTTPException(status_code=403, detail="无权删除他人的招募信息")
    
    recruit.is_active = False
    await db.commit()
    
    return {"success": True, "message": "删除成功"}

@router.post("/upload-qrcode")
async def upload_qrcode(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """上传微信二维码"""
    # 检查文件类型
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="只能上传图片文件")
    
    # 上传到七牛云
    content = await file.read()
    result = qiniu_client.upload_file(content, f"qrcode_{current_user.id}_{file.filename}")
    
    if not result["success"]:
        raise HTTPException(status_code=500, detail="上传失败")
    
    return {"success": True, "url": result["url"]}

# 管理员接口
@router.get("/admin/pending", response_model=TeamRecruitListResponse)
async def get_pending_recruits(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员获取待审核的招募信息"""
    # 查询总数
    count_result = await db.execute(
        select(func.count(TeamRecruit.id))
        .where(TeamRecruit.status == "pending")
    )
    total = count_result.scalar() or 0
    
    # 查询列表
    result = await db.execute(
        select(TeamRecruit, User.username, User.avatar)
        .join(User, TeamRecruit.user_id == User.id)
        .where(TeamRecruit.status == "pending")
        .order_by(TeamRecruit.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    rows = result.all()
    
    items = []
    for recruit, username, avatar in rows:
        items.append(TeamRecruitResponse(
            id=recruit.id,
            user_id=recruit.user_id,
            username=username,
            avatar=avatar or "",
            title=recruit.title,
            description=recruit.description,
            team_advantage=recruit.team_advantage,
            qr_code_url=recruit.qr_code_url,
            status=recruit.status,
            reject_reason=recruit.reject_reason,
            expire_days=recruit.expire_days,
            expired_at=recruit.expired_at,
            view_count=recruit.view_count,
            is_active=recruit.is_active,
            created_at=recruit.created_at,
            is_expired=False,
            can_view=True,
            is_mine=False
        ))
    
    return TeamRecruitListResponse(total=total, items=items)

@router.post("/{recruit_id}/review")
async def review_recruit(
    recruit_id: int,
    data: dict,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员审核招募信息"""
    result = await db.execute(
        select(TeamRecruit).where(TeamRecruit.id == recruit_id)
    )
    recruit = result.scalar_one_or_none()
    
    if not recruit:
        raise HTTPException(status_code=404, detail="招募信息不存在")
    
    status = data.get("status")  # approved, rejected
    reject_reason = data.get("reject_reason")
    
    if status not in ["approved", "rejected"]:
        raise HTTPException(status_code=400, detail="无效的审核状态")
    
    recruit.status = status
    if status == "rejected" and reject_reason:
        recruit.reject_reason = reject_reason
    
    await db.commit()
    
    return {"success": True, "message": "审核完成"}


@router.get("/admin/all", response_model=TeamRecruitListResponse)
async def get_all_recruits_admin(
    skip: int = 0,
    limit: int = 20,
    status: str = None,
    keyword: str = None,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员获取所有招募信息"""
    # 构建查询条件
    conditions = [TeamRecruit.is_active == True]  # 只显示未删除的
    if status:
        conditions.append(TeamRecruit.status == status)
    if keyword:
        conditions.append(TeamRecruit.title.contains(keyword))
    
    # 查询总数
    count_query = select(func.count(TeamRecruit.id)).where(*conditions)
    count_result = await db.execute(count_query)
    total = count_result.scalar() or 0
    
    # 查询列表
    query = (
        select(TeamRecruit, User.username, User.avatar)
        .join(User, TeamRecruit.user_id == User.id)
        .where(*conditions)
        .order_by(TeamRecruit.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    
    result = await db.execute(query)
    rows = result.all()
    
    now = datetime.now()
    items = []
    for recruit, username, avatar in rows:
        is_expired = recruit.expired_at and recruit.expired_at < now
        items.append(TeamRecruitResponse(
            id=recruit.id,
            user_id=recruit.user_id,
            username=username,
            avatar=avatar or "",
            title=recruit.title,
            description=recruit.description,
            team_advantage=recruit.team_advantage,
            qr_code_url=recruit.qr_code_url,
            status=recruit.status,
            reject_reason=recruit.reject_reason,
            expire_days=recruit.expire_days,
            expired_at=recruit.expired_at,
            view_count=recruit.view_count,
            is_active=recruit.is_active,
            reviewed_by_ai=bool(recruit.ai_review_result),
            created_at=recruit.created_at,
            is_expired=is_expired,
            is_mine=False
        ))
    
    return TeamRecruitListResponse(total=total, items=items)
