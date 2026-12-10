from fastapi import APIRouter, Depends, HTTPException, Form, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, delete
from typing import Optional
from pydantic import BaseModel
from app.core import get_db, qiniu_client
from app.core.ai_reviewer import review_file as ai_review_file
from app.core.email import send_email, generate_approval_email_html, generate_rejection_email_html
from app.models import User, File, PointRecord, SystemConfig, DownloadRecord, Announcement, SignInRecord
from app.api.deps import get_admin_user

router = APIRouter()


async def send_approval_email(user_email: str, username: str, filename: str, reward_points: int = 0):
    """发送资料审核通过邮件的后台任务"""
    try:
        html_content = generate_approval_email_html(username, filename, reward_points)
        await send_email(
            to_email=user_email,
            subject="千秋盒 - 资料审核通过",
            html_content=html_content
        )
        print(f"审核通过邮件已发送至: {user_email}")
    except Exception as e:
        print(f"发送审核通过邮件失败: {e}")


async def send_rejection_email(user_email: str, filename: str, reject_reason: str):
    """发送资料审核拒绝邮件的后台任务"""
    try:
        html_content = generate_rejection_email_html(filename, reject_reason)
        await send_email(
            to_email=user_email,
            subject="千秋盒 - 文件审核通知",
            html_content=html_content
        )
        print(f"审核拒绝邮件已发送至: {user_email}")
    except Exception as e:
        print(f"发送审核拒绝邮件失败: {e}")

class UserUpdate(BaseModel):
    points: Optional[int] = None
    is_active: Optional[bool] = None
    is_admin: Optional[bool] = None

class ConfigUpdate(BaseModel):
    value: str

class AnnouncementCreate(BaseModel):
    title: str
    content: str
    copyable_text: Optional[str] = None
    image_url: Optional[str] = None
    is_active: bool = True
    sort_order: int = 0

class AnnouncementUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    copyable_text: Optional[str] = None
    image_url: Optional[str] = None
    is_active: Optional[bool] = None
    sort_order: Optional[int] = None

# ========== 统计 ==========
@router.get("/stats")
async def get_stats(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取统计数据"""
    from datetime import date, datetime
    today = date.today()
    today_start = datetime.combine(today, datetime.min.time())
    
    user_count = await db.scalar(select(func.count(User.id)))
    file_count = await db.scalar(select(func.count(File.id)))
    pending_count = await db.scalar(select(func.count(File.id)).where(File.status == "pending"))
    approved_count = await db.scalar(select(func.count(File.id)).where(File.status == "approved"))
    
    # 今日上传数
    today_upload = await db.scalar(
        select(func.count(File.id)).where(File.created_at >= today_start)
    )
    
    # 今日下载数
    today_download = await db.scalar(
        select(func.count(DownloadRecord.id)).where(DownloadRecord.created_at >= today_start)
    )
    
    return {
        "user_count": user_count,
        "file_count": file_count,
        "pending_count": pending_count,
        "approved_count": approved_count,
        "today_upload": today_upload or 0,
        "today_download": today_download or 0
    }

@router.get("/stats/trend")
async def get_stats_trend(
    days: int = 7,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取近N天的趋势数据"""
    from datetime import date, datetime, timedelta
    
    result = {"dates": [], "uploads": [], "downloads": [], "users": []}
    
    for i in range(days - 1, -1, -1):
        day = date.today() - timedelta(days=i)
        day_start = datetime.combine(day, datetime.min.time())
        day_end = datetime.combine(day, datetime.max.time())
        
        # 当天上传数
        upload_count = await db.scalar(
            select(func.count(File.id)).where(
                File.created_at >= day_start,
                File.created_at <= day_end
            )
        )
        
        # 当天下载数
        download_count = await db.scalar(
            select(func.count(DownloadRecord.id)).where(
                DownloadRecord.created_at >= day_start,
                DownloadRecord.created_at <= day_end
            )
        )
        
        # 当天新增用户
        user_count = await db.scalar(
            select(func.count(User.id)).where(
                User.created_at >= day_start,
                User.created_at <= day_end
            )
        )
        
        result["dates"].append(day.strftime("%m-%d"))
        result["uploads"].append(upload_count or 0)
        result["downloads"].append(download_count or 0)
        result["users"].append(user_count or 0)
    
    return result

# ========== 用户管理 ==========
@router.get("/users")
async def list_users(
    page: int = 1,
    page_size: int = 20,
    keyword: str = "",
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取用户列表"""
    query = select(User)
    if keyword:
        query = query.where(User.username.contains(keyword) | User.email.contains(keyword))
    
    # 计算总数
    count_query = select(func.count(User.id))
    if keyword:
        count_query = count_query.where(User.username.contains(keyword) | User.email.contains(keyword))
    total = await db.scalar(count_query)
    
    query = query.order_by(User.id.desc()).offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    users = result.scalars().all()
    
    from datetime import datetime
    now = datetime.utcnow()
    
    return {
        "total": total or 0,
        "items": [{
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "avatar": u.avatar,
            "openid": u.openid,
            "points": u.points,
            "is_active": u.is_active,
            "is_admin": u.is_admin,
            "reject_count": u.reject_count or 0,
            "banned_until": u.banned_until,
            "is_banned": u.banned_until and isinstance(u.banned_until, datetime) and u.banned_until > now,
            "created_at": u.created_at
        } for u in users]
    }

@router.put("/users/{user_id}")
async def update_user(
    user_id: int,
    data: UserUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """更新用户信息"""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    
    if data.points is not None:
        # 记录积分变动
        diff = data.points - user.points
        if diff != 0:
            record = PointRecord(
                user_id=user.id,
                points=diff,
                balance=data.points,
                type="admin_adjust",
                description="管理员调整积分"
            )
            db.add(record)
        user.points = data.points
    
    if data.is_active is not None:
        user.is_active = data.is_active
    if data.is_admin is not None:
        user.is_admin = data.is_admin
    
    await db.commit()
    return {"success": True}

@router.delete("/users/{user_id}")
async def delete_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """删除用户"""
    if user_id == admin.id:
        raise HTTPException(status_code=400, detail="不能删除自己")
    
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    
    # 删除用户关联的所有数据
    await db.execute(delete(SignInRecord).where(SignInRecord.user_id == user_id))
    await db.execute(delete(PointRecord).where(PointRecord.user_id == user_id))
    await db.execute(delete(DownloadRecord).where(DownloadRecord.user_id == user_id))
    await db.execute(delete(File).where(File.uploader_id == user_id))
    
    await db.delete(user)
    await db.commit()
    return {"success": True}

@router.post("/users/{user_id}/unban")
async def unban_user(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员解封用户"""
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    
    user.banned_until = None
    user.reject_count = 0
    await db.commit()
    return {"success": True, "message": "用户已解封"}

# ========== 下载日志 ==========
@router.get("/download-logs/ranking")
async def get_download_ranking(
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取下载量排行（按用户）"""
    result = await db.execute(
        select(
            User.id,
            User.username,
            User.avatar,
            func.count(DownloadRecord.id).label('download_count')
        )
        .join(DownloadRecord, DownloadRecord.user_id == User.id)
        .group_by(User.id)
        .order_by(func.count(DownloadRecord.id).desc())
        .limit(limit)
    )
    rankings = result.all()
    
    return [{
        "user_id": r.id,
        "username": r.username,
        "avatar": r.avatar or "",
        "download_count": r.download_count
    } for r in rankings]

@router.get("/download-logs/user/{user_id}")
async def get_user_downloads(
    user_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取指定用户的下载记录"""
    # 验证用户存在
    user_result = await db.execute(select(User).where(User.id == user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")
    
    # 获取下载记录
    result = await db.execute(
        select(DownloadRecord, File)
        .join(File, DownloadRecord.file_id == File.id)
        .where(DownloadRecord.user_id == user_id)
        .order_by(DownloadRecord.created_at.desc())
    )
    records = result.all()
    
    return {
        "user": {
            "id": user.id,
            "username": user.username,
            "avatar": user.avatar or ""
        },
        "downloads": [{
            "id": r.DownloadRecord.id,
            "file_id": r.File.id,
            "file_name": r.File.name,
            "file_type": r.File.file_type,
            "file_url": qiniu_client.get_file_url(r.File.qiniu_key),
            "points_cost": r.DownloadRecord.points_cost,
            "created_at": r.DownloadRecord.created_at
        } for r in records]
    }

# ========== 系统配置 ==========
@router.get("/configs")
async def get_configs(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取系统配置"""
    result = await db.execute(select(SystemConfig))
    configs = result.scalars().all()
    
    # 如果没有配置，返回默认值
    if not configs:
        return {
            "sign_in_points": {"value": "10", "description": "签到获得积分"},
            "download_cost": {"value": "5", "description": "下载消耗积分"},
            "free_download_enabled": {"value": "false", "description": "福利开关：下载不消耗积分"},
            "upload_reward": {"value": "5", "description": "上传审核通过奖励"},
            "download_reward": {"value": "1", "description": "被下载奖励积分"},
            "ban_reject_threshold": {"value": "5", "description": "触发封禁的审核不通过次数"},
            "ban_duration_hours": {"value": "24", "description": "封禁时长(小时)"}
        }
    
    return {c.key: {"value": c.value, "description": c.description} for c in configs}

@router.get("/configs/public")
async def get_public_configs(db: AsyncSession = Depends(get_db)):
    """获取公开的积分规则配置（无需登录）"""
    result = await db.execute(select(SystemConfig))
    configs = result.scalars().all()
    
    defaults = {
        "sign_in_points": "10",
        "download_cost": "5",
        "free_download_enabled": "false",
        "upload_reward": "5",
        "download_reward": "1",
        "ban_reject_threshold": "5",
        "ban_duration_hours": "24"
    }
    
    config_dict = {c.key: c.value for c in configs}
    free_download = str(config_dict.get("free_download_enabled", defaults["free_download_enabled"])).strip().lower() in ("true", "1", "yes")
    raw_download_cost = int(config_dict.get("download_cost", defaults["download_cost"]))
    
    return {
        "sign_in_points": int(config_dict.get("sign_in_points", defaults["sign_in_points"])),
        "download_cost": 0 if free_download else raw_download_cost,
        "free_download": free_download,
        "upload_reward": int(config_dict.get("upload_reward", defaults["upload_reward"])),
        "download_reward": int(config_dict.get("download_reward", defaults["download_reward"])),
        "ban_reject_threshold": int(config_dict.get("ban_reject_threshold", defaults["ban_reject_threshold"])),
        "ban_duration_hours": int(config_dict.get("ban_duration_hours", defaults["ban_duration_hours"]))
    }

@router.get("/announcement")
async def get_announcement(db: AsyncSession = Depends(get_db)):
    """获取公告（无需登录）"""
    result = await db.execute(select(SystemConfig).where(SystemConfig.key == "announcement"))
    config = result.scalar_one_or_none()
    
    title_result = await db.execute(select(SystemConfig).where(SystemConfig.key == "announcement_title"))
    title_config = title_result.scalar_one_or_none()
    
    return {
        "title": title_config.value if title_config else "系统公告",
        "content": config.value if config else "",
        "enabled": bool(config and config.value)
    }

@router.get("/configs/upload")
async def get_upload_configs(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取上传相关配置"""
    result = await db.execute(select(SystemConfig).where(
        SystemConfig.key.in_(["max_file_size", "ai_review_enabled", "allowed_types"])
    ))
    configs = result.scalars().all()
    config_dict = {c.key: c.value for c in configs}
    
    return {
        "max_file_size": int(config_dict.get("max_file_size", "50")),
        "ai_review_enabled": config_dict.get("ai_review_enabled", "true") == "true",
        "allowed_types": config_dict.get("allowed_types", "pdf,doc,xls,ppt,zip,txt").split(",")
    }


class UploadConfigUpdate(BaseModel):
    max_file_size: Optional[int] = None
    ai_review_enabled: Optional[bool] = None
    allowed_types: Optional[list] = None

@router.put("/configs/upload")
async def update_upload_configs(
    data: UploadConfigUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """更新上传相关配置"""
    updates = []
    if data.max_file_size is not None:
        updates.append(("max_file_size", str(data.max_file_size), "最大文件大小(MB)"))
    if data.ai_review_enabled is not None:
        updates.append(("ai_review_enabled", "true" if data.ai_review_enabled else "false", "AI自动审核开关"))
    if data.allowed_types is not None:
        updates.append(("allowed_types", ",".join(data.allowed_types), "允许的文件类型"))
    
    for key, value, desc in updates:
        result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
        config = result.scalar_one_or_none()
        if config:
            config.value = value
        else:
            db.add(SystemConfig(key=key, value=value, description=desc))
    
    await db.commit()
    return {"success": True}

@router.post("/configs/init")
async def init_configs(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """初始化默认配置"""
    defaults = [
        ("sign_in_points", "10", "签到获得积分"),
        ("download_cost", "5", "下载消耗积分"),
        ("free_download_enabled", "false", "福利开关：下载不消耗积分"),
        ("upload_reward", "5", "上传审核通过奖励"),
        ("download_reward", "1", "被下载奖励积分"),
        ("max_file_size", "50", "最大文件大小(MB)"),
        ("ai_review_enabled", "true", "AI自动审核开关"),
        ("allowed_types", "pdf,doc,xls,ppt,zip,txt", "允许的文件类型"),
        ("ban_reject_threshold", "5", "触发封禁的审核不通过次数"),
        ("ban_duration_hours", "24", "封禁时长(小时)"),
        ("smtp_user", "", "SMTP发件邮箱"),
        ("smtp_password", "", "SMTP授权码"),
    ]
    
    for key, value, desc in defaults:
        existing = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
        if not existing.scalar_one_or_none():
            db.add(SystemConfig(key=key, value=value, description=desc))
    
    await db.commit()
    return {"success": True}

@router.put("/configs/{key}")
async def update_config(
    key: str,
    data: ConfigUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """更新系统配置"""
    result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
    config = result.scalar_one_or_none()
    
    if not config:
        # 如果不存在则创建
        descriptions = {
            "sign_in_points": "签到获得积分",
            "download_cost": "下载消耗积分",
            "free_download_enabled": "福利开关：下载不消耗积分",
            "upload_reward": "上传审核通过奖励",
            "download_reward": "被下载奖励积分",
            "ban_reject_threshold": "触发封禁的审核不通过次数",
            "ban_duration_hours": "封禁时长(小时)",
            "smtp_user": "SMTP发件邮箱",
            "smtp_password": "SMTP授权码"
        }
        config = SystemConfig(key=key, value=data.value, description=descriptions.get(key, ""))
        db.add(config)
    else:
        config.value = data.value
    
    await db.commit()
    return {"success": True}


# ========== 文件管理 ==========
@router.get("/files")
async def list_files(
    page: int = 1,
    page_size: int = 20,
    status: str = "",
    keyword: str = "",
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取文件列表"""
    from app.models import Category
    
    query = select(File)
    if status:
        query = query.where(File.status == status)
    if keyword:
        query = query.where(File.name.contains(keyword))
    
    # 计算总数
    count_query = select(func.count(File.id))
    if status:
        count_query = count_query.where(File.status == status)
    if keyword:
        count_query = count_query.where(File.name.contains(keyword))
    total = await db.scalar(count_query)
    
    query = query.order_by(File.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    result = await db.execute(query)
    files = result.scalars().all()
    
    # 获取所有分类的映射
    cat_result = await db.execute(select(Category))
    categories = cat_result.scalars().all()
    cat_map = {cat.id: cat.name for cat in categories}
    
    # 获取上传者信息
    items = []
    for f in files:
        uploader = await db.execute(select(User).where(User.id == f.uploader_id))
        uploader = uploader.scalar_one_or_none()
        items.append({
            "id": f.id,
            "name": f.name,
            "description": f.description,
            "category": cat_map.get(f.category_id) if f.category_id else None,
            "category_id": f.category_id,
            "file_size": f.file_size,
            "file_type": f.file_type,
            "file_url": f.file_url,
            "status": f.status,
            "download_count": f.download_count,
            "uploader_id": f.uploader_id,
            "uploader_name": uploader.username if uploader else "未知",
            "created_at": f.created_at,
            "updated_at": f.updated_at,
            "reject_reason": f.reject_reason,
            "reviewed_by_ai": f.reviewed_by_ai,
            "ai_reason": f.ai_reason
        })
    
    return {"total": total or 0, "items": items}

@router.delete("/files/{file_id}")
async def delete_file(
    file_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """删除文件"""
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    
    from app.api.files import delete_file_completely
    await delete_file_completely(db, file)
    await db.commit()
    return {"success": True}


class FileUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    category_id: Optional[int] = None
    status: Optional[str] = None

@router.put("/files/{file_id}")
async def update_file(
    file_id: int,
    data: FileUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """编辑文件信息"""
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    old_status = file.status
    
    if data.name is not None:
        file.name = data.name
    if data.description is not None:
        file.description = data.description
    if data.category_id is not None:
        # 验证分类是否存在
        from app.models import Category
        cat_result = await db.execute(select(Category).where(Category.id == data.category_id))
        if not cat_result.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="分类不存在")
        file.category_id = data.category_id
    if data.status is not None:
        file.status = data.status
        if old_status != "approved" and data.status == "approved":
            upload_reward = 0
            uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
            uploader = uploader_result.scalar_one_or_none()

            if uploader:
                upload_reward = int(
                    await db.scalar(
                        select(SystemConfig.value).where(SystemConfig.key == "upload_reward")
                    ) or 5
                )
                uploader.points += upload_reward
                db.add(PointRecord(
                    user_id=uploader.id,
                    points=upload_reward,
                    balance=uploader.points,
                    type="upload",
                    description=f"上传审核通过(人工): {file.name}",
                    related_file_id=file.id
                ))
                background_tasks.add_task(
                    send_approval_email,
                    uploader.email,
                    uploader.username,
                    file.name,
                    upload_reward
                )
            from app.api.files import pregenerate_preview_and_cover
            background_tasks.add_task(pregenerate_preview_and_cover, file.id)
        elif old_status != "rejected" and data.status == "rejected":
            uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
            uploader = uploader_result.scalar_one_or_none()

            file.reject_reason = file.reject_reason or "管理员审核不通过"
            if uploader and uploader.email:
                background_tasks.add_task(
                    send_rejection_email,
                    uploader.email,
                    file.name,
                    file.reject_reason
                )

    await db.commit()
    return {"success": True}


# ========== 公告管理 ==========
@router.get("/announcements")
async def list_announcements(
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """获取所有公告（管理员）"""
    result = await db.execute(
        select(Announcement).order_by(Announcement.sort_order.desc(), Announcement.created_at.desc())
    )
    announcements = result.scalars().all()
    return [{
        "id": a.id,
        "title": a.title,
        "content": a.content,
        "copyable_text": a.copyable_text,
        "image_url": a.image_url,
        "is_active": a.is_active,
        "sort_order": a.sort_order,
        "created_at": a.created_at,
        "updated_at": a.updated_at
    } for a in announcements]

@router.get("/announcements/public")
async def get_public_announcements(db: AsyncSession = Depends(get_db)):
    """获取启用的公告列表（公开接口，无需认证）"""
    try:
        result = await db.execute(
            select(Announcement)
            .where(Announcement.is_active == True)
            .order_by(Announcement.sort_order.desc(), Announcement.created_at.desc())
        )
        announcements = result.scalars().all()
        
        return [{
            "id": a.id,
            "title": a.title,
            "content": a.content,
            "copyable_text": a.copyable_text or "",
            "image_url": a.image_url or "",
            "created_at": a.created_at.isoformat() if a.created_at else None
        } for a in announcements]
    except Exception as e:
        print(f"获取公开公告失败: {e}")
        return []

@router.post("/announcements")
async def create_announcement(
    data: AnnouncementCreate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """创建公告"""
    announcement = Announcement(
        title=data.title,
        content=data.content,
        copyable_text=data.copyable_text,
        image_url=data.image_url,
        is_active=data.is_active,
        sort_order=data.sort_order
    )
    db.add(announcement)
    await db.commit()
    await db.refresh(announcement)
    return {"success": True, "id": announcement.id}

@router.put("/announcements/{announcement_id}")
async def update_announcement(
    announcement_id: int,
    data: AnnouncementUpdate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """更新公告"""
    result = await db.execute(select(Announcement).where(Announcement.id == announcement_id))
    announcement = result.scalar_one_or_none()
    if not announcement:
        raise HTTPException(status_code=404, detail="公告不存在")
    
    if data.title is not None:
        announcement.title = data.title
    if data.content is not None:
        announcement.content = data.content
    if data.copyable_text is not None:
        announcement.copyable_text = data.copyable_text
    if data.image_url is not None:
        announcement.image_url = data.image_url
    if data.is_active is not None:
        announcement.is_active = data.is_active
    if data.sort_order is not None:
        announcement.sort_order = data.sort_order
    
    await db.commit()
    return {"success": True}

@router.delete("/announcements/{announcement_id}")
async def delete_announcement(
    announcement_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """删除公告"""
    result = await db.execute(select(Announcement).where(Announcement.id == announcement_id))
    announcement = result.scalar_one_or_none()
    if not announcement:
        raise HTTPException(status_code=404, detail="公告不存在")
    
    await db.delete(announcement)
    await db.commit()
    return {"success": True}


# ========== AI 审核测试 ==========
class AIReviewTest(BaseModel):
    filename: str
    description: str = ""
    category: str = ""
    file_type: str = "application/pdf"
    file_size: int = 1024000

@router.post("/ai-review/test")
async def test_ai_review(
    data: AIReviewTest,
    admin: User = Depends(get_admin_user)
):
    """测试 AI 审核功能（仅元信息）"""
    approved, reason, summary = await ai_review_file(
        data.filename,
        data.description,
        data.category,
        data.file_type,
        data.file_size
    )
    
    return {
        "approved": approved,
        "reason": reason,
        "summary": summary,
        "status": "approved" if approved is True else ("rejected" if approved is False else "pending")
    }


from fastapi import UploadFile, File as FastAPIFile

@router.post("/ai-review/test-file")
async def test_ai_review_with_file(
    file: UploadFile = FastAPIFile(...),
    admin: User = Depends(get_admin_user)
):
    """测试 AI 审核功能（上传文件，读取内容）"""
    content = await file.read()
    file_size = len(content)
    
    # 先上传到七牛云获取URL
    result = qiniu_client.upload_file(content, file.filename)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=f"文件上传失败: {result.get('error')}")
    
    file_url = result["url"]
    
    # 调用AI审核（传入URL以便读取内容）
    approved, reason, summary = await ai_review_file(
        file.filename,
        "",  # 测试时无描述
        "",  # 测试时无分类
        file.content_type or "",
        file_size,
        file_url  # 传入文件URL
    )
    
    # 删除测试文件
    qiniu_client.delete_file(result["key"])
    
    return {
        "approved": approved,
        "reason": reason,
        "summary": summary,
        "status": "approved" if approved is True else ("rejected" if approved is False else "pending"),
        "filename": file.filename,
        "file_size": file_size,
        "file_type": file.content_type
    }


# ========== AI 资料小助手 ==========
import httpx
import json
import re
from app.core.config import settings
from typing import List
from datetime import datetime, timedelta

class ChatMessage(BaseModel):
    role: str  # user / assistant
    content: str

class ChatRequest(BaseModel):
    message: str
    history: List[ChatMessage] = []

ASSISTANT_SYSTEM_PROMPT_NEW = """你是"资料小助手"，一个专业的学习资料管理助手。你可以帮助管理员执行各种管理操作。

【你可以执行的操作】：
当用户需要执行操作时，请在回复中包含一个JSON格式的操作指令，用```action和```包裹，格式如下：
```action
{"action": "操作名称", "params": {参数}}
```

可用的操作：
1. get_stats - 获取系统统计数据
2. get_pending_files - 获取待审核文件，参数: limit(数量，可选)
3. add_points - 给用户加积分，参数: username或user_id(二选一), points(必填)
4. subtract_points - 扣用户积分，参数: username或user_id(二选一), points(必填)
5. delete_file - 删除文件，参数: file_id(必填)
6. unban_user - 解封用户，参数: username或user_id(二选一)
7. ban_user - 封禁用户，参数: username或user_id(二选一), hours(小时，可选，默认24)
8. get_user_info - 获取用户信息，参数: username或user_id(二选一)
9. get_download_ranking - 获取下载排行，参数: limit(数量，可选)
10. get_recent_users - 获取最近注册用户，参数: limit(数量，可选)
11. get_file_info - 获取文件信息，参数: file_id(必填)
12. approve_file - 审核通过文件，参数: file_id(必填)
13. reject_file - 审核拒绝文件，参数: file_id(必填), reason(原因，可选)
14. search_user - 搜索用户，参数: keyword(必填)

【重要说明】：
- 用户相关操作支持使用username(用户名)或user_id(用户ID)，优先使用username
- 当用户说"给张三加积分"时，使用username参数
- 当用户说"给用户ID 5加积分"时，使用user_id参数

【示例】：
用户说"给张三加100积分"，你应该回复：
```action
{"action": "add_points", "params": {"username": "张三", "points": 100}}
```
好的，我来给用户张三增加100积分。

用户说"封禁用户test123"，你应该回复：
```action
{"action": "ban_user", "params": {"username": "test123", "hours": 24}}
```
好的，我来封禁用户test123。

【回答要求】：
- 如果用户要执行操作，必须包含```action代码块
- 简洁友好地回答
- 不要使用emoji表情
- 如果用户的请求不明确，可以询问具体信息
"""

# 工具执行函数（新版）
async def get_user_by_identifier(db: AsyncSession, params: dict):
    """通过 username 或 user_id 获取用户"""
    username = params.get("username")
    user_id = params.get("user_id")
    
    if username:
        result = await db.execute(select(User).where(User.username == username))
        user = result.scalar_one_or_none()
        if not user:
            return None, f"用户名 '{username}' 不存在"
        return user, None
    elif user_id:
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user:
            return None, f"用户ID {user_id} 不存在"
        return user, None
    else:
        return None, "缺少 username 或 user_id 参数"

async def execute_action_new(action: str, params: dict, db: AsyncSession):
    """执行AI指定的操作"""
    
    if action == "get_stats":
        total_files = await db.scalar(select(func.count(File.id)))
        approved_files = await db.scalar(select(func.count(File.id)).where(File.status == "approved"))
        pending_files = await db.scalar(select(func.count(File.id)).where(File.status == "pending"))
        rejected_files = await db.scalar(select(func.count(File.id)).where(File.status == "rejected"))
        total_users = await db.scalar(select(func.count(User.id)))
        total_downloads = await db.scalar(select(func.count(DownloadRecord.id)))
        today = datetime.now().date()
        today_uploads = await db.scalar(select(func.count(File.id)).where(func.date(File.created_at) == today))
        today_downloads = await db.scalar(select(func.count(DownloadRecord.id)).where(func.date(DownloadRecord.created_at) == today))
        return f"系统统计数据：\n- 用户总数: {total_users}\n- 文件总数: {total_files}\n- 已审核: {approved_files}\n- 待审核: {pending_files}\n- 已拒绝: {rejected_files}\n- 总下载次数: {total_downloads}\n- 今日上传: {today_uploads or 0}\n- 今日下载: {today_downloads or 0}"
    
    elif action == "get_pending_files":
        limit = params.get("limit", 10)
        result = await db.execute(select(File).where(File.status == "pending").order_by(File.created_at.desc()).limit(limit))
        files = result.scalars().all()
        if not files:
            return "当前没有待审核的文件"
        lines = [f"待审核文件列表（共{len(files)}个）："]
        for f in files:
            lines.append(f"- ID:{f.id} {f.name}")
        return "\n".join(lines)
    
    elif action == "add_points":
        user, error = await get_user_by_identifier(db, params)
        if error:
            return f"错误：{error}"
        points = params.get("points")
        if not points:
            return "错误：缺少 points 参数"
        user.points += points
        await db.commit()
        return f"已给用户 {user.username}(ID:{user.id}) 增加 {points} 积分，当前积分: {user.points}"
    
    elif action == "subtract_points":
        user, error = await get_user_by_identifier(db, params)
        if error:
            return f"错误：{error}"
        points = params.get("points")
        if not points:
            return "错误：缺少 points 参数"
        user.points -= points
        await db.commit()
        return f"已扣除用户 {user.username}(ID:{user.id}) {points} 积分，当前积分: {user.points}"
    
    elif action == "delete_file":
        file_id = params.get("file_id")
        if not file_id:
            return "错误：缺少file_id参数"
        result = await db.execute(select(File).where(File.id == file_id))
        file = result.scalar_one_or_none()
        if not file:
            return f"错误：文件ID {file_id} 不存在"
        file_name = file.name
        from app.api.files import delete_file_completely
        await delete_file_completely(db, file)
        await db.commit()
        return f"已删除文件: {file_name}(ID:{file_id})"
    
    elif action == "unban_user":
        user, error = await get_user_by_identifier(db, params)
        if error:
            return f"错误：{error}"
        user.banned_until = None
        user.reject_count = 0
        await db.commit()
        return f"已解封用户 {user.username}(ID:{user.id})"
    
    elif action == "ban_user":
        user, error = await get_user_by_identifier(db, params)
        if error:
            return f"错误：{error}"
        hours = params.get("hours", 24)
        user.banned_until = datetime.now() + timedelta(hours=hours)
        await db.commit()
        return f"已封禁用户 {user.username}(ID:{user.id}) {hours}小时"
    
    elif action == "get_user_info":
        user, error = await get_user_by_identifier(db, params)
        if error:
            return f"错误：{error}"
        ban_status = f"封禁至 {user.banned_until}" if user.banned_until else "正常"
        return f"用户信息：\n- ID: {user.id}\n- 用户名: {user.username}\n- 邮箱: {user.email}\n- 积分: {user.points}\n- 状态: {ban_status}\n- 审核拒绝次数: {user.reject_count}\n- 注册时间: {user.created_at}"
    
    elif action == "get_download_ranking":
        limit = params.get("limit", 10)
        result = await db.execute(
            select(User.id, User.username, func.count(DownloadRecord.id).label("count"))
            .join(DownloadRecord, DownloadRecord.user_id == User.id)
            .group_by(User.id).order_by(func.count(DownloadRecord.id).desc()).limit(limit)
        )
        ranking = result.all()
        if not ranking:
            return "暂无下载记录"
        lines = [f"下载排行榜TOP{limit}："]
        for i, r in enumerate(ranking, 1):
            lines.append(f"{i}. {r[1]}(ID:{r[0]}) - {r[2]}次下载")
        return "\n".join(lines)
    
    elif action == "get_recent_users":
        limit = params.get("limit", 10)
        result = await db.execute(select(User).order_by(User.created_at.desc()).limit(limit))
        users = result.scalars().all()
        lines = [f"最近注册用户（{len(users)}个）："]
        for u in users:
            lines.append(f"- {u.username}(ID:{u.id}) - {u.points}积分")
        return "\n".join(lines)
    
    elif action == "get_file_info":
        file_id = params.get("file_id")
        if not file_id:
            return "错误：缺少file_id参数"
        result = await db.execute(select(File).where(File.id == file_id))
        file = result.scalar_one_or_none()
        if not file:
            return f"错误：文件ID {file_id} 不存在"
        # 获取上传者信息
        uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
        uploader = uploader_result.scalar_one_or_none()
        uploader_name = uploader.username if uploader else "未知"
        status_map = {"pending": "待审核", "approved": "已通过", "rejected": "已拒绝"}
        return f"文件信息：\n- ID: {file.id}\n- 名称: {file.name}\n- 描述: {file.description or '无'}\n- 状态: {status_map.get(file.status, file.status)}\n- 下载次数: {file.download_count}\n- 上传者: {uploader_name}(ID:{file.uploader_id})\n- 上传时间: {file.created_at}"
    
    elif action == "approve_file":
        file_id = params.get("file_id")
        if not file_id:
            return "错误：缺少file_id参数"
        result = await db.execute(select(File).where(File.id == file_id))
        file = result.scalar_one_or_none()
        if not file:
            return f"错误：文件ID {file_id} 不存在"
        file.status = "approved"
        await db.commit()
        import asyncio
        from app.api.files import pregenerate_preview_and_cover
        asyncio.create_task(pregenerate_preview_and_cover(file.id))
        return f"已通过文件审核: {file.name}(ID:{file_id})"
    
    elif action == "reject_file":
        file_id = params.get("file_id")
        reason = params.get("reason", "审核不通过")
        if not file_id:
            return "错误：缺少file_id参数"
        result = await db.execute(select(File).where(File.id == file_id))
        file = result.scalar_one_or_none()
        if not file:
            return f"错误：文件ID {file_id} 不存在"
        file.status = "rejected"
        file.reject_reason = reason
        await db.commit()
        return f"已拒绝文件: {file.name}(ID:{file_id})，原因: {reason}"
    
    elif action == "search_user":
        keyword = params.get("keyword")
        if not keyword:
            return "错误：缺少 keyword 参数"
        result = await db.execute(
            select(User).where(
                (User.username.contains(keyword)) | (User.email.contains(keyword))
            ).limit(10)
        )
        users = result.scalars().all()
        if not users:
            return f"未找到包含 '{keyword}' 的用户"
        lines = [f"搜索结果（共{len(users)}个）："]
        for u in users:
            ban_status = "已封禁" if u.banned_until and u.banned_until > datetime.now() else "正常"
            lines.append(f"- {u.username}(ID:{u.id}) - {u.points}积分 - {ban_status}")
        return "\n".join(lines)
    
    return f"未知操作: {action}"

def parse_action_from_reply(reply: str):
    """从AI回复中解析操作指令"""
    pattern = r'```action\s*\n?(.*?)\n?```'
    match = re.search(pattern, reply, re.DOTALL)
    if match:
        try:
            action_json = json.loads(match.group(1).strip())
            return action_json.get("action"), action_json.get("params", {})
        except:
            pass
    return None, None

# 旧版工具定义（保留兼容）
AI_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_system_stats",
            "description": "获取系统统计数据，包括用户数、文件数、下载量等",
            "parameters": {"type": "object", "properties": {}, "required": []}
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_pending_files",
            "description": "获取待审核的文件列表",
            "parameters": {
                "type": "object",
                "properties": {
                    "limit": {"type": "integer", "description": "返回数量限制，默认10"}
                },
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "add_user_points",
            "description": "给指定用户增加积分",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "用户ID"},
                    "points": {"type": "integer", "description": "要增加的积分数量"}
                },
                "required": ["user_id", "points"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "subtract_user_points",
            "description": "扣除指定用户的积分",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "用户ID"},
                    "points": {"type": "integer", "description": "要扣除的积分数量"}
                },
                "required": ["user_id", "points"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delete_file",
            "description": "删除指定ID的文件",
            "parameters": {
                "type": "object",
                "properties": {
                    "file_id": {"type": "integer", "description": "文件ID"}
                },
                "required": ["file_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "unban_user",
            "description": "解封被封禁的用户",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "用户ID"}
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "ban_user",
            "description": "封禁用户一段时间",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "用户ID"},
                    "hours": {"type": "integer", "description": "封禁时长（小时），默认24小时"}
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_user_info",
            "description": "获取指定用户的详细信息",
            "parameters": {
                "type": "object",
                "properties": {
                    "user_id": {"type": "integer", "description": "用户ID"}
                },
                "required": ["user_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_download_ranking",
            "description": "获取下载排行榜",
            "parameters": {
                "type": "object",
                "properties": {
                    "limit": {"type": "integer", "description": "返回数量限制，默认10"}
                },
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_recent_users",
            "description": "获取最近注册的用户列表",
            "parameters": {
                "type": "object",
                "properties": {
                    "limit": {"type": "integer", "description": "返回数量限制，默认10"}
                },
                "required": []
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_file_info",
            "description": "获取指定文件的详细信息",
            "parameters": {
                "type": "object",
                "properties": {
                    "file_id": {"type": "integer", "description": "文件ID"}
                },
                "required": ["file_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "approve_file",
            "description": "审核通过指定文件",
            "parameters": {
                "type": "object",
                "properties": {
                    "file_id": {"type": "integer", "description": "文件ID"}
                },
                "required": ["file_id"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "reject_file",
            "description": "审核拒绝指定文件",
            "parameters": {
                "type": "object",
                "properties": {
                    "file_id": {"type": "integer", "description": "文件ID"},
                    "reason": {"type": "string", "description": "拒绝原因"}
                },
                "required": ["file_id"]
            }
        }
    }
]

ASSISTANT_SYSTEM_PROMPT = """你是"资料小助手"，一个专业的学习资料管理助手。你可以帮助管理员执行各种管理操作。

【你的能力】：
1. 查询系统数据（用户数、文件数、下载量等）
2. 管理用户积分（增加、扣除）
3. 管理文件（删除、审核通过、审核拒绝）
4. 管理用户（封禁、解封）
5. 查看排行榜和用户信息

【回答要求】：
- 简洁友好地回答
- 当用户要求执行操作时，使用提供的工具函数来执行
- 执行操作后，告知用户操作结果
- 不要使用emoji表情
- 如果用户的请求不明确，可以询问具体信息（如用户ID、文件ID等）
"""

# 工具执行函数
async def execute_tool(tool_name: str, arguments: dict, db: AsyncSession):
    """执行AI调用的工具"""
    from app.models import Category
    
    if tool_name == "get_system_stats":
        total_files = await db.scalar(select(func.count(File.id)))
        approved_files = await db.scalar(select(func.count(File.id)).where(File.status == "approved"))
        pending_files = await db.scalar(select(func.count(File.id)).where(File.status == "pending"))
        rejected_files = await db.scalar(select(func.count(File.id)).where(File.status == "rejected"))
        total_users = await db.scalar(select(func.count(User.id)))
        total_downloads = await db.scalar(select(func.count(DownloadRecord.id)))
        
        today = datetime.now().date()
        today_uploads = await db.scalar(
            select(func.count(File.id)).where(func.date(File.created_at) == today)
        )
        today_downloads = await db.scalar(
            select(func.count(DownloadRecord.id)).where(func.date(DownloadRecord.created_at) == today)
        )
        
        return {
            "total_users": total_users,
            "total_files": total_files,
            "approved_files": approved_files,
            "pending_files": pending_files,
            "rejected_files": rejected_files,
            "total_downloads": total_downloads,
            "today_uploads": today_uploads or 0,
            "today_downloads": today_downloads or 0
        }
    
    elif tool_name == "get_pending_files":
        limit = arguments.get("limit", 10)
        result = await db.execute(
            select(File).where(File.status == "pending")
            .order_by(File.created_at.desc()).limit(limit)
        )
        files = result.scalars().all()
        return [{"id": f.id, "name": f.name, "created_at": str(f.created_at)} for f in files]
    
    elif tool_name == "add_user_points":
        user_id = arguments["user_id"]
        points = arguments["points"]
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user:
            return {"success": False, "error": f"用户ID {user_id} 不存在"}
        user.points += points
        await db.commit()
        return {"success": True, "message": f"已给用户 {user.username}(ID:{user_id}) 增加 {points} 积分，当前积分: {user.points}"}
    
    elif tool_name == "subtract_user_points":
        user_id = arguments["user_id"]
        points = arguments["points"]
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user:
            return {"success": False, "error": f"用户ID {user_id} 不存在"}
        user.points -= points
        await db.commit()
        return {"success": True, "message": f"已扣除用户 {user.username}(ID:{user_id}) {points} 积分，当前积分: {user.points}"}
    
    elif tool_name == "delete_file":
        file_id = arguments["file_id"]
        result = await db.execute(select(File).where(File.id == file_id))
        file = result.scalar_one_or_none()
        if not file:
            return {"success": False, "error": f"文件ID {file_id} 不存在"}
        file_name = file.name
        from app.api.files import delete_file_completely
        await delete_file_completely(db, file)
        await db.commit()
        return {"success": True, "message": f"已删除文件: {file_name}(ID:{file_id})"}
    
    elif tool_name == "unban_user":
        user_id = arguments["user_id"]
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user:
            return {"success": False, "error": f"用户ID {user_id} 不存在"}
        user.banned_until = None
        user.reject_count = 0
        await db.commit()
        return {"success": True, "message": f"已解封用户 {user.username}(ID:{user_id})"}
    
    elif tool_name == "ban_user":
        user_id = arguments["user_id"]
        hours = arguments.get("hours", 24)
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user:
            return {"success": False, "error": f"用户ID {user_id} 不存在"}
        user.banned_until = datetime.now() + timedelta(hours=hours)
        await db.commit()
        return {"success": True, "message": f"已封禁用户 {user.username}(ID:{user_id}) {hours}小时"}
    
    elif tool_name == "get_user_info":
        user_id = arguments["user_id"]
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if not user:
            return {"error": f"用户ID {user_id} 不存在"}
        return {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "points": user.points,
            "is_admin": user.is_admin,
            "is_active": user.is_active,
            "banned_until": str(user.banned_until) if user.banned_until else None,
            "reject_count": user.reject_count,
            "created_at": str(user.created_at)
        }
    
    elif tool_name == "get_download_ranking":
        limit = arguments.get("limit", 10)
        result = await db.execute(
            select(User.id, User.username, func.count(DownloadRecord.id).label("count"))
            .join(DownloadRecord, DownloadRecord.user_id == User.id)
            .group_by(User.id)
            .order_by(func.count(DownloadRecord.id).desc())
            .limit(limit)
        )
        ranking = result.all()
        return [{"user_id": r[0], "username": r[1], "download_count": r[2]} for r in ranking]
    
    elif tool_name == "get_recent_users":
        limit = arguments.get("limit", 10)
        result = await db.execute(
            select(User).order_by(User.created_at.desc()).limit(limit)
        )
        users = result.scalars().all()
        return [{"id": u.id, "username": u.username, "points": u.points, "created_at": str(u.created_at)} for u in users]
    
    elif tool_name == "get_file_info":
        file_id = arguments["file_id"]
        result = await db.execute(select(File).where(File.id == file_id))
        file = result.scalar_one_or_none()
        if not file:
            return {"error": f"文件ID {file_id} 不存在"}
        return {
            "id": file.id,
            "name": file.name,
            "description": file.description,
            "status": file.status,
            "download_count": file.download_count,
            "file_size": file.file_size,
            "uploader_id": file.uploader_id,
            "created_at": str(file.created_at)
        }
    
    elif tool_name == "approve_file":
        file_id = arguments["file_id"]
        result = await db.execute(select(File).where(File.id == file_id))
        file = result.scalar_one_or_none()
        if not file:
            return {"success": False, "error": f"文件ID {file_id} 不存在"}
        file.status = "approved"
        await db.commit()
        import asyncio
        from app.api.files import pregenerate_preview_and_cover
        asyncio.create_task(pregenerate_preview_and_cover(file.id))
        return {"success": True, "message": f"已通过文件: {file.name}(ID:{file_id})"}
    
    elif tool_name == "reject_file":
        file_id = arguments["file_id"]
        reason = arguments.get("reason", "审核不通过")
        result = await db.execute(select(File).where(File.id == file_id))
        file = result.scalar_one_or_none()
        if not file:
            return {"success": False, "error": f"文件ID {file_id} 不存在"}
        file.status = "rejected"
        file.reject_reason = reason
        await db.commit()
        return {"success": True, "message": f"已拒绝文件: {file.name}(ID:{file_id})，原因: {reason}"}
    
    return {"error": "未知的工具"}

@router.post("/ai-chat")
async def ai_chat(
    request: ChatRequest,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """AI 资料小助手对话"""
    if not settings.AI_API_KEY:
        raise HTTPException(status_code=500, detail="AI服务未配置")
    
    # 构建消息
    messages = [
        {"role": "system", "content": ASSISTANT_SYSTEM_PROMPT_NEW}
    ]
    
    # 添加历史对话
    for msg in request.history[-10:]:
        messages.append({"role": msg.role, "content": msg.content})
    
    # 添加当前消息
    messages.append({"role": "user", "content": request.message})
    
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.post(
                settings.AI_CHAT_COMPLETIONS_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": messages,
                    "temperature": 0.7,
                    "max_tokens": 1000
                }
            )
            
            if response.status_code != 200:
                raise HTTPException(status_code=500, detail=f"AI服务请求失败: {response.text}")
            
            result = response.json()
            reply = result.get("choices", [{}])[0].get("message", {}).get("content", "抱歉，我暂时无法回答。")
            
            # 解析并执行操作
            action, params = parse_action_from_reply(reply)
            if action:
                action_result = await execute_action_new(action, params, db)
                # 移除action代码块，添加执行结果
                clean_reply = re.sub(r'```action\s*\n?.*?\n?```\s*', '', reply, flags=re.DOTALL).strip()
                reply = f"{clean_reply}\n\n【执行结果】\n{action_result}"
            
            return {"reply": reply}
            
    except httpx.TimeoutException:
        raise HTTPException(status_code=500, detail="AI服务响应超时")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI服务异常: {str(e)}")


# ========== 系统版本检测与一键更新 ==========

def _read_local_version() -> dict:
    from pathlib import Path
    import json
    from app.core.config import BASE_DIR

    version_file = Path(BASE_DIR) / "version.json"
    info = {"version": "dev", "commit": "", "branch": "", "build_time": ""}
    if version_file.exists():
        try:
            data = json.loads(version_file.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                info.update(data)
        except Exception:
            pass
    return info


async def _fetch_latest_github_release() -> dict:
    repo = (getattr(settings, "GITHUB_REPO", "") or "YYY887/PaperShare").strip()
    url = f"https://api.github.com/repos/{repo}/releases/latest"
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "PaperShare-Updater/1.0",
    }
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        resp = await client.get(url, headers=headers)
        if resp.status_code == 404:
            return {"repo": repo, "latest": None}
        if resp.status_code != 200:
            raise HTTPException(
                status_code=502,
                detail=f"GitHub Release 查询失败 (HTTP {resp.status_code})",
            )
        rel = resp.json()

    assets = rel.get("assets") or []
    tar_asset = next(
        (a for a in assets if str(a.get("name", "")).endswith(".tar.gz")),
        None,
    )
    return {
        "repo": repo,
        "latest": {
            "version": rel.get("tag_name") or "",
            "name": rel.get("name") or rel.get("tag_name") or "",
            "published_at": rel.get("published_at") or "",
            "html_url": rel.get("html_url") or "",
            "body": rel.get("body") or "",
            "asset_name": tar_asset.get("name") if tar_asset else "",
            "asset_url": tar_asset.get("browser_download_url") if tar_asset else "",
        },
    }


@router.get("/system/update-check")
async def check_system_update(admin: User = Depends(get_admin_user)):
    """检查当前运行版本与 GitHub 最新 Release 是否一致。"""
    current = _read_local_version()
    repo = (getattr(settings, "GITHUB_REPO", "") or "YYY887/PaperShare").strip()
    try:
        release_info = await _fetch_latest_github_release()
    except Exception as e:
        return {
            "repo": repo,
            "current": current,
            "latest": None,
            "has_update": False,
            "can_deploy": False,
            "message": f"暂时无法连接 GitHub Release：{getattr(e, 'detail', str(e))}",
        }
    latest = release_info["latest"]

    if not latest or not latest.get("version"):
        return {
            "repo": release_info["repo"],
            "current": current,
            "latest": None,
            "has_update": False,
            "can_deploy": False,
            "message": "暂未检测到 GitHub Release 发行版",
        }

    current_ver = (current.get("version") or "dev").strip()
    latest_ver = latest["version"].strip()
    has_update = current_ver != latest_ver

    return {
        "repo": release_info["repo"],
        "current": current,
        "latest": latest,
        "has_update": has_update,
        "can_deploy": bool(latest.get("asset_url")),
        "message": f"发现新版本 {latest_ver}" if has_update else "当前已是最新版本",
    }


def _schedule_process_restart():
    """延迟触发服务重启，确保当前 HTTP 响应先返回给前端。"""
    import os
    import sys
    import threading
    import subprocess
    from pathlib import Path
    from app.core.config import BASE_DIR

    def _restart():
        import time
        time.sleep(1.2)
        base_dir = Path(BASE_DIR)
        manage_sh = base_dir / "manage.sh"
        if os.name != "nt" and manage_sh.exists():
            subprocess.Popen(["bash", str(manage_sh), "restart"], cwd=str(base_dir))
            return
        os.execv(sys.executable, [sys.executable, str(base_dir / "main.py")])

    threading.Thread(target=_restart, daemon=True).start()


@router.post("/system/update-deploy")
async def deploy_latest_release(admin: User = Depends(get_admin_user)):
    """一键下载最新 GitHub Release 部署包，覆盖更新代码与静态产物并重启服务。"""
    import shutil
    import tarfile
    import tempfile
    from pathlib import Path
    from app.core.config import BASE_DIR

    release_info = await _fetch_latest_github_release()
    latest = release_info["latest"]
    if not latest or not latest.get("asset_url"):
        raise HTTPException(status_code=400, detail="最新 Release 中未找到可部署的 .tar.gz 包")

    asset_url = latest["asset_url"]
    latest_ver = latest["version"]
    base_dir = Path(BASE_DIR).resolve()

    skip_prefixes = (
        ".env",
        ".venv",
        ".uv-cache",
        "static/uploads",
        "static/previews",
        "papershare.pid",
        "papershare.log",
        ".qiniu_pythonsdk_hostscache.json",
    )

    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            archive_path = tmp_path / (latest.get("asset_name") or "release.tar.gz")

            async with httpx.AsyncClient(timeout=120.0, follow_redirects=True) as client:
                resp = await client.get(
                    asset_url,
                    headers={"User-Agent": "PaperShare-Updater/1.0"},
                )
                if resp.status_code != 200:
                    raise HTTPException(
                        status_code=502,
                        detail=f"下载部署包失败 (HTTP {resp.status_code})",
                    )
                archive_path.write_bytes(resp.content)

            extract_dir = tmp_path / "extracted"
            extract_dir.mkdir(parents=True, exist_ok=True)
            with tarfile.open(archive_path, "r:gz") as tf:
                tf.extractall(extract_dir)

            src_backend = extract_dir / "papershare-backend"
            if not src_backend.exists():
                raise HTTPException(status_code=400, detail="部署包结构异常：缺少 papershare-backend 目录")

            for item in src_backend.rglob("*"):
                rel = item.relative_to(src_backend).as_posix()
                if any(rel == p or rel.startswith(p + "/") for p in skip_prefixes):
                    continue
                target = base_dir / rel
                if item.is_dir():
                    target.mkdir(parents=True, exist_ok=True)
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(item, target)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"一键更新失败: {e}")

    _schedule_process_restart()
    return {
        "success": True,
        "version": latest_ver,
        "message": f"已更新至 {latest_ver}，服务正在重启...",
    }


FILE_ANALYSIS_PROMPT = """你是"资料小助手"，一个专业的学习资料分析助手。

用户上传了一个文件，请分析这个文件的内容并给出有价值的信息。

【文件信息】：
- 文件名: {filename}
- 文件类型: {file_type}
- 文件大小: {file_size}

【文件内容预览】：
{content_preview}

【用户问题】：
{user_message}

【回答要求】：
- 简洁专业地分析文件内容
- 如果用户有具体问题，针对性回答
- 如果没有具体问题，给出文件的主要内容概述
- 指出文件的潜在用途或价值
"""

@router.post("/ai-chat/file")
async def ai_chat_with_file(
    file: UploadFile = FastAPIFile(...),
    message: str = Form(""),
    admin: User = Depends(get_admin_user)
):
    """AI 分析上传的文件"""
    if not settings.AI_API_KEY:
        raise HTTPException(status_code=500, detail="AI服务未配置")
    
    # 读取文件内容
    content = await file.read()
    file_size = len(content)
    
    # 限制文件大小
    if file_size > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="文件大小不能超过10MB")
    
    # 尝试提取文本内容
    content_preview = ""
    filename = file.filename or "unknown"
    file_ext = filename.lower().split('.')[-1] if '.' in filename else ""
    
    try:
        if file_ext == 'txt':
            # 文本文件直接读取
            try:
                content_preview = content.decode('utf-8')[:5000]
            except:
                content_preview = content.decode('gbk', errors='ignore')[:5000]
        elif file_ext == 'pdf':
            # PDF文件 - 尝试提取文本
            try:
                import io
                import PyPDF2
                pdf_reader = PyPDF2.PdfReader(io.BytesIO(content))
                text_parts = []
                for page in pdf_reader.pages[:10]:  # 最多读取10页
                    text_parts.append(page.extract_text() or "")
                content_preview = "\n".join(text_parts)[:5000]
            except:
                content_preview = "[PDF文件，无法提取文本内容]"
        elif file_ext in ['doc', 'docx']:
            content_preview = f"[Word文档: {filename}]"
        elif file_ext in ['xls', 'xlsx']:
            content_preview = f"[Excel表格: {filename}]"
        elif file_ext in ['ppt', 'pptx']:
            content_preview = f"[PPT演示文稿: {filename}]"
        elif file_ext in ['zip', 'rar']:
            content_preview = f"[压缩文件: {filename}]"
        else:
            content_preview = f"[{file_ext.upper()}文件: {filename}]"
    except Exception as e:
        content_preview = f"[文件内容提取失败: {str(e)}]"
    
    # 格式化文件大小
    if file_size < 1024:
        size_str = f"{file_size} B"
    elif file_size < 1024 * 1024:
        size_str = f"{file_size / 1024:.1f} KB"
    else:
        size_str = f"{file_size / (1024 * 1024):.1f} MB"
    
    # 构建提示
    prompt = FILE_ANALYSIS_PROMPT.format(
        filename=filename,
        file_type=file.content_type or file_ext,
        file_size=size_str,
        content_preview=content_preview or "[无法预览内容]",
        user_message=message or "请分析这个文件的内容"
    )
    
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                settings.AI_CHAT_COMPLETIONS_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": "你是一个专业的文件分析助手，帮助用户理解和分析各类文档。"},
                        {"role": "user", "content": prompt}
                    ],
                    "temperature": 0.7,
                    "max_tokens": 2000
                }
            )
            
            if response.status_code != 200:
                raise HTTPException(status_code=500, detail="AI服务请求失败")
            
            result = response.json()
            reply = result.get("choices", [{}])[0].get("message", {}).get("content", "抱歉，无法分析该文件。")
            
            return {"reply": reply}
            
    except httpx.TimeoutException:
        raise HTTPException(status_code=500, detail="AI服务响应超时")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI服务异常: {str(e)}")


# ========== 系统版本检测与一键更新 ==========

def _read_local_version() -> dict:
    from pathlib import Path
    import json
    from app.core.config import BASE_DIR

    version_file = Path(BASE_DIR) / "version.json"
    info = {"version": "dev", "commit": "", "branch": "", "build_time": ""}
    if version_file.exists():
        try:
            data = json.loads(version_file.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                info.update(data)
        except Exception:
            pass
    return info


async def _fetch_latest_github_release() -> dict:
    repo = (getattr(settings, "GITHUB_REPO", "") or "YYY887/PaperShare").strip()
    url = f"https://api.github.com/repos/{repo}/releases/latest"
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "PaperShare-Updater/1.0",
    }
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        resp = await client.get(url, headers=headers)
        if resp.status_code == 404:
            return {"repo": repo, "latest": None}
        if resp.status_code != 200:
            raise HTTPException(
                status_code=502,
                detail=f"GitHub Release 查询失败 (HTTP {resp.status_code})",
            )
        rel = resp.json()

    assets = rel.get("assets") or []
    tar_asset = next(
        (a for a in assets if str(a.get("name", "")).endswith(".tar.gz")),
        None,
    )
    return {
        "repo": repo,
        "latest": {
            "version": rel.get("tag_name") or "",
            "name": rel.get("name") or rel.get("tag_name") or "",
            "published_at": rel.get("published_at") or "",
            "html_url": rel.get("html_url") or "",
            "body": rel.get("body") or "",
            "asset_name": tar_asset.get("name") if tar_asset else "",
            "asset_url": tar_asset.get("browser_download_url") if tar_asset else "",
        },
    }


@router.get("/system/update-check")
async def check_system_update(admin: User = Depends(get_admin_user)):
    """检查当前运行版本与 GitHub 最新 Release 是否一致。"""
    current = _read_local_version()
    repo = (getattr(settings, "GITHUB_REPO", "") or "YYY887/PaperShare").strip()
    try:
        release_info = await _fetch_latest_github_release()
    except Exception as e:
        return {
            "repo": repo,
            "current": current,
            "latest": None,
            "has_update": False,
            "can_deploy": False,
            "message": f"暂时无法连接 GitHub Release：{getattr(e, 'detail', str(e))}",
        }
    latest = release_info["latest"]

    if not latest or not latest.get("version"):
        return {
            "repo": release_info["repo"],
            "current": current,
            "latest": None,
            "has_update": False,
            "can_deploy": False,
            "message": "暂未检测到 GitHub Release 发行版",
        }

    current_ver = (current.get("version") or "dev").strip()
    latest_ver = latest["version"].strip()
    has_update = current_ver != latest_ver

    return {
        "repo": release_info["repo"],
        "current": current,
        "latest": latest,
        "has_update": has_update,
        "can_deploy": bool(latest.get("asset_url")),
        "message": f"发现新版本 {latest_ver}" if has_update else "当前已是最新版本",
    }


def _schedule_process_restart():
    """延迟触发服务重启，确保当前 HTTP 响应先返回给前端。"""
    import os
    import sys
    import threading
    import subprocess
    from pathlib import Path
    from app.core.config import BASE_DIR

    def _restart():
        import time
        time.sleep(1.2)
        base_dir = Path(BASE_DIR)
        manage_sh = base_dir / "manage.sh"
        if os.name != "nt" and manage_sh.exists():
            subprocess.Popen(["bash", str(manage_sh), "restart"], cwd=str(base_dir))
            return
        os.execv(sys.executable, [sys.executable, str(base_dir / "main.py")])

    threading.Thread(target=_restart, daemon=True).start()


@router.post("/system/update-deploy")
async def deploy_latest_release(admin: User = Depends(get_admin_user)):
    """一键下载最新 GitHub Release 部署包，覆盖更新代码与静态产物并重启服务。"""
    import shutil
    import tarfile
    import tempfile
    from pathlib import Path
    from app.core.config import BASE_DIR

    release_info = await _fetch_latest_github_release()
    latest = release_info["latest"]
    if not latest or not latest.get("asset_url"):
        raise HTTPException(status_code=400, detail="最新 Release 中未找到可部署的 .tar.gz 包")

    asset_url = latest["asset_url"]
    latest_ver = latest["version"]
    base_dir = Path(BASE_DIR).resolve()

    skip_prefixes = (
        ".env",
        ".venv",
        ".uv-cache",
        "static/uploads",
        "static/previews",
        "papershare.pid",
        "papershare.log",
        ".qiniu_pythonsdk_hostscache.json",
    )

    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            archive_path = tmp_path / (latest.get("asset_name") or "release.tar.gz")

            async with httpx.AsyncClient(timeout=120.0, follow_redirects=True) as client:
                resp = await client.get(
                    asset_url,
                    headers={"User-Agent": "PaperShare-Updater/1.0"},
                )
                if resp.status_code != 200:
                    raise HTTPException(
                        status_code=502,
                        detail=f"下载部署包失败 (HTTP {resp.status_code})",
                    )
                archive_path.write_bytes(resp.content)

            extract_dir = tmp_path / "extracted"
            extract_dir.mkdir(parents=True, exist_ok=True)
            with tarfile.open(archive_path, "r:gz") as tf:
                tf.extractall(extract_dir)

            src_backend = extract_dir / "papershare-backend"
            if not src_backend.exists():
                raise HTTPException(status_code=400, detail="部署包结构异常：缺少 papershare-backend 目录")

            for item in src_backend.rglob("*"):
                rel = item.relative_to(src_backend).as_posix()
                if any(rel == p or rel.startswith(p + "/") for p in skip_prefixes):
                    continue
                target = base_dir / rel
                if item.is_dir():
                    target.mkdir(parents=True, exist_ok=True)
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(item, target)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"一键更新失败: {e}")

    _schedule_process_restart()
    return {
        "success": True,
        "version": latest_ver,
        "message": f"已更新至 {latest_ver}，服务正在重启...",
    }
