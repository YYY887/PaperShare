from fastapi import APIRouter, Depends, HTTPException, UploadFile, File as FastAPIFile, Form, BackgroundTasks
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, func
from datetime import datetime
from typing import Optional
import re
import os
from app.core import get_db, qiniu_client
from app.core.ai_reviewer import review_file as ai_review_file
from app.core.email import (
    send_email,
    generate_rejection_email_html,
    generate_approval_email_html,
)
from app.models import User, File, PointRecord, DownloadRecord, SystemConfig, Like
from app.schemas import FileResponse, FileReview
from app.api.deps import get_current_user, get_admin_user, get_current_user_with_ban_check

router = APIRouter()


async def send_rejection_email(user_email: str, filename: str, reject_reason: str):
    """
    发送审核拒绝邮件的后台任务
    
    Args:
        user_email: 用户邮箱
        filename: 被拒绝的文件名
        reject_reason: 拒绝原因
    """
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


def normalize_filename(filename: str) -> str:
    """
    标准化文件名，去除 (1), (2), （1）, （2） 等后缀
    例如: "文件(1).pdf" -> "文件.pdf"
         "文件（2）.pdf" -> "文件.pdf"
         "文件 (3).pdf" -> "文件.pdf"
    """
    # 获取文件名和扩展名
    name, ext = os.path.splitext(filename)
    
    # 去除末尾的 (数字) 或 （数字） 模式，包括前面可能的空格
    # 匹配: 空格?(数字) 或 空格?（数字）
    pattern = r'\s*[\(（]\d+[\)）]$'
    normalized_name = re.sub(pattern, '', name)
    
    return normalized_name + ext

async def get_config_value(db: AsyncSession, key: str, default: int) -> int:
    """获取系统配置值"""
    result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
    config = result.scalar_one_or_none()
    return int(config.value) if config else default


async def get_bool_config_value(db: AsyncSession, key: str, default: bool = False) -> bool:
    """获取布尔类型系统配置值"""
    result = await db.execute(select(SystemConfig).where(SystemConfig.key == key))
    config = result.scalar_one_or_none()
    if not config or config.value is None:
        return default
    return str(config.value).strip().lower() in ("true", "1", "yes")


# 单用户下载限流：5 分钟内最多允许下载 5 个不同文件
_DOWNLOAD_RATE_WINDOW_SECONDS = 300
_DOWNLOAD_RATE_MAX_FILES = 5
_DOWNLOAD_RATE_BUCKETS: dict[int, list[tuple[float, int]]] = {}


def _check_and_record_download_rate_limit(user_id: int, file_id: int) -> None:
    import time

    now = time.monotonic()
    cutoff = now - _DOWNLOAD_RATE_WINDOW_SECONDS
    recent = [
        (ts, fid)
        for ts, fid in _DOWNLOAD_RATE_BUCKETS.get(user_id, [])
        if ts >= cutoff
    ]

    distinct_files = {fid for _, fid in recent}
    if file_id not in distinct_files and len(distinct_files) >= _DOWNLOAD_RATE_MAX_FILES:
        oldest_ts = min(ts for ts, _ in recent)
        wait_seconds = max(1, int(oldest_ts + _DOWNLOAD_RATE_WINDOW_SECONDS - now))
        raise HTTPException(
            status_code=429,
            detail=f"下载过于频繁，5 分钟内最多允许下载 {_DOWNLOAD_RATE_MAX_FILES} 个文件，请 {wait_seconds} 秒后再试",
        )

    recent.append((now, file_id))
    _DOWNLOAD_RATE_BUCKETS[user_id] = recent


from pathlib import Path

PENDING_UPLOAD_DIR = Path(__file__).resolve().parent.parent.parent / "static" / "pending_uploads"


def _get_pending_file_path(file: File) -> Optional[Path]:
    url = getattr(file, "file_url", None) or ""
    if not url.startswith("pending://"):
        return None
    safe_name = Path(url[len("pending://"):]).name
    if not safe_name:
        return None
    return PENDING_UPLOAD_DIR / safe_name


def _cleanup_pending_file(file: File) -> None:
    pending_path = _get_pending_file_path(file)
    if pending_path and pending_path.exists():
        try:
            pending_path.unlink(missing_ok=True)
        except Exception as e:
            print(f"[cleanup] 删除本地待审文件失败 {pending_path}: {e}")


async def _publish_approved_file_to_storage(file_id: int) -> None:
    """审核通过后：生成预览与封面 -> 源文件与预览图一起上传至存储端 -> 清理本地待审文件。"""
    from app.core.database import async_session_maker

    try:
        async with async_session_maker() as db:
            file = await db.scalar(select(File).where(File.id == file_id))
            if not file or file.status != "approved":
                return

            pending_path = _get_pending_file_path(file)
            if pending_path:
                if not pending_path.exists():
                    print(f"[publish] 待审源文件缺失 file_id={file_id}: {pending_path}")
                    return

                # 1. 先生成预览 PDF 与封面 PNG（若为云端存储，pregenerate 会直接写入云端 缓存图/）
                await pregenerate_preview_and_cover(file_id, force=True)

                # 2. 将源文件上传到最终存储端（七牛云或本地正式目录）
                content = await asyncio.to_thread(pending_path.read_bytes)
                target_name = file.qiniu_key or file.name
                upload_res = await asyncio.to_thread(qiniu_client.upload_file, content, target_name)
                if not upload_res.get("success"):
                    print(f"[publish] 上传存储端失败 file_id={file_id}: {upload_res.get('error')}")
                    return

                await db.refresh(file)
                file.qiniu_key = upload_res["key"]
                file.file_url = upload_res["url"]
                await db.commit()

                # 3. 清理本地临时待审源文件
                _cleanup_pending_file(file)
                print(f"✓ 审核通过并已同步至存储端、清理本地临时文件: file_id={file_id}")
            else:
                if not file.cover_key or not file.preview_key:
                    await pregenerate_preview_and_cover(file_id, force=True)
    except Exception as e:
        print(f"[publish] 发布至存储端失败 file_id={file_id}: {e}")


async def process_ai_review(file_id: int, filename: str, description: str, category: str, file_type: str, file_size: int, file_url: str, enable_ai_summary: bool = True, force_regenerate_desc: bool = False):
    """后台任务：AI 审核文件（会下载并读取文件内容）
    
    Args:
        force_regenerate_desc: 是否强制重新生成描述（即使已有描述）
    """
    from app.core.database import async_session_maker
    
    try:
        approved, reason, summary = await ai_review_file(filename, description, category, file_type, file_size, file_url)
        
        async with async_session_maker() as db:
            result = await db.execute(select(File).where(File.id == file_id))
            file = result.scalar_one_or_none()
            
            if file and file.status == "pending":
                # 记录AI审核信息
                file.reviewed_by_ai = True
                file.ai_reason = reason
                
                # 如果启用了AI摘要，且有摘要，根据条件填充描述
                # force_regenerate_desc=True 时强制覆盖现有描述
                if enable_ai_summary and summary:
                    if force_regenerate_desc or not file.description:
                        file.description = summary
                
                if approved is True:
                    file.status = "approved"
                    file.reject_reason = None
                    # 给上传者奖励积分
                    upload_reward = await get_config_value(db, "upload_reward", 5)
                    uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
                    uploader = uploader_result.scalar_one()
                    uploader.points += upload_reward
                    
                    point_record = PointRecord(
                        user_id=uploader.id,
                        points=upload_reward,
                        balance=uploader.points,
                        type="upload",
                        description=f"上传审核通过(AI): {file.name}",
                        related_file_id=file.id
                    )
                    db.add(point_record)
                    await send_approval_email(uploader.email, uploader.username, file.name, upload_reward)
                elif approved is False:
                    # AI判断不合格，保持pending状态，等待人工复核
                    file.status = "pending"
                    file.reject_reason = reason  # 存储AI建议的拒绝原因，供管理员参考
                # approved 为 None 时保持 pending 状态，等待人工审核
                
                file.reviewed_at = datetime.utcnow()
                await db.commit()
                print(f"AI审核完成: {filename} -> {file.status}, 原因: {reason}, 摘要: {summary}")
                if file.status == "approved":
                    asyncio.create_task(_publish_approved_file_to_storage(file.id))
    except Exception as e:
        print(f"AI审核异常: {e}")

DAILY_UPLOAD_LIMIT = 5


async def _get_daily_upload_count(db: AsyncSession, user_id: int) -> int:
    """获取指定用户今日已上传文件数量"""
    from datetime import date, datetime as dt

    today_start = dt.combine(date.today(), dt.min.time())
    count = await db.scalar(
        select(func.count(File.id)).where(
            File.uploader_id == user_id,
            File.created_at >= today_start,
        )
    )
    return int(count or 0)


@router.get("/upload-quota")
async def get_upload_quota(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user_with_ban_check),
):
    """上传前检查用户今日剩余上传额度"""
    used = await _get_daily_upload_count(db, current_user.id)
    remaining = max(0, DAILY_UPLOAD_LIMIT - used)
    can_upload = used < DAILY_UPLOAD_LIMIT
    return {
        "used": used,
        "limit": DAILY_UPLOAD_LIMIT,
        "remaining": remaining,
        "can_upload": can_upload,
        "message": None if can_upload else f"每天最多只能上传{DAILY_UPLOAD_LIMIT}个文件，请明天再试",
    }


@router.post("/upload", response_model=FileResponse)
async def upload_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = FastAPIFile(...),
    name: str = Form(...),
    description: Optional[str] = Form(None),
    category_id: Optional[int] = Form(None),
    ai_summary: Optional[str] = Form("1"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user_with_ban_check)
):
    """上传文件"""
    # 允许的文件扩展名（仅限 PDF 和 Word）
    ALLOWED_EXTENSIONS = {'pdf', 'doc', 'docx'}
    
    # 检查文件扩展名
    filename = file.filename or name
    file_ext = filename.split('.')[-1].lower() if '.' in filename else ''
    
    if file_ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400, 
            detail=f"不支持的文件类型：.{file_ext}。仅支持上传 PDF 和 Word（.pdf、.doc、.docx）文件"
        )
    
    # 检查每天上传限制（每个用户每天最多5个文件）
    today_upload_count = await _get_daily_upload_count(db, current_user.id)

    if today_upload_count >= DAILY_UPLOAD_LIMIT:
        raise HTTPException(
            status_code=429,
            detail=f"每天最多只能上传{DAILY_UPLOAD_LIMIT}个文件，请明天再试",
        )
    
    # 检查文件名是否重复（包括带有(1)、(2)等后缀的变体）
    normalized_name = normalize_filename(name)
    
    # 查询所有文件，检查标准化后的文件名是否已存在
    existing_files = await db.execute(select(File.name))
    all_filenames = [f[0] for f in existing_files.fetchall()]
    
    for existing_name in all_filenames:
        if normalize_filename(existing_name) == normalized_name:
            raise HTTPException(status_code=400, detail="已经存在该文件不可重复分享")
    
    content = await file.read()
    file_size = len(content)
    
    # 从配置获取最大文件大小限制
    max_file_size_mb = await get_config_value(db, "max_file_size", 50)
    max_file_size = max_file_size_mb * 1024 * 1024
    if file_size > max_file_size:
        raise HTTPException(status_code=400, detail=f"文件大小不能超过{max_file_size_mb}MB，当前文件大小为{file_size / (1024*1024):.2f}MB")
    
    # 验证分类ID是否有效
    if category_id:
        from app.models import Category
        cat_result = await db.execute(select(Category).where(Category.id == category_id))
        cat = cat_result.scalar_one_or_none()
        if not cat:
            raise HTTPException(status_code=400, detail="分类不存在")

    # 先保存到服务器本地待审目录，审核通过后再上传至存储端
    safe_key = qiniu_client._safe_key(file.filename or name)
    new_file = File(
        name=name,
        description=description,
        category_id=category_id,
        qiniu_key=safe_key,
        file_url="pending://init",
        file_size=file_size,
        file_type=file.content_type,
        uploader_id=current_user.id,
        status="pending",
    )
    db.add(new_file)
    await db.flush()

    PENDING_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    pending_filename = f"{new_file.id}_{Path(safe_key).name}"
    pending_path = PENDING_UPLOAD_DIR / pending_filename
    await asyncio.to_thread(_atomic_write_bytes, pending_path, content)

    new_file.file_url = f"pending://{pending_filename}"
    await db.commit()
    await db.refresh(new_file)

    # 添加后台任务：AI 自动审核（直接读取本地待审文件）
    enable_ai_summary = ai_summary == "1"

    # 获取分类名称用于AI审核
    category_name = ""
    if category_id:
        cat_result = await db.execute(select(Category).where(Category.id == category_id))
        cat = cat_result.scalar_one_or_none()
        if cat:
            category_name = cat.name

    background_tasks.add_task(
        process_ai_review,
        new_file.id,
        name,
        description or "",
        category_name,
        file.content_type or "",
        file_size,
        new_file.file_url,
        enable_ai_summary,
    )

    return FileResponse.model_validate(new_file, from_attributes=True)

@router.get("/my", response_model=list[FileResponse])
async def list_my_files(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取我上传的文件列表"""
    from app.models import Category
    
    result = await db.execute(
        select(File).where(File.uploader_id == current_user.id)
        .order_by(File.id.desc()).offset(skip).limit(limit)
    )
    files = result.scalars().all()
    
    # 获取所有分类的映射
    cat_result = await db.execute(select(Category))
    categories = cat_result.scalars().all()
    cat_map = {cat.id: cat.name for cat in categories}
    
    # 构建响应，包含分类名称
    response_list = []
    for f in files:
        file_data = {
            'id': f.id,
            'name': f.name,
            'description': f.description,
            'category_id': f.category_id,
            'category': cat_map.get(f.category_id) if f.category_id else None,
            'icon': f.icon or '📄',
            'file_size': f.file_size or 0,
            'file_type': f.file_type,
            'uploader_id': f.uploader_id,
            'status': f.status,
            'reject_reason': f.reject_reason,
            'download_count': f.download_count or 0,
            'like_count': f.like_count or 0,
            'comment_count': f.comment_count or 0,
            'created_at': f.created_at if f.created_at and str(f.created_at) != '0000-00-00 00:00:00' else datetime.utcnow(),
            'updated_at': f.updated_at if f.updated_at and str(f.updated_at) != '0000-00-00 00:00:00' else None,
            'reviewed_by_ai': f.reviewed_by_ai or False,
            'ai_reason': f.ai_reason
        }
        response_list.append(file_data)
    
    return response_list

@router.get("/downloads")
async def list_my_downloads(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取我的下载记录"""
    from app.models import Category
    
    result = await db.execute(
        select(DownloadRecord, File)
        .join(File, DownloadRecord.file_id == File.id)
        .where(DownloadRecord.user_id == current_user.id)
        .order_by(DownloadRecord.created_at.desc())
        .offset(skip).limit(limit)
    )
    records = result.all()
    
    # 获取所有分类的映射
    cat_result = await db.execute(select(Category))
    categories = cat_result.scalars().all()
    cat_map = {cat.id: cat.name for cat in categories}
    
    return [{
        "id": r.DownloadRecord.id,
        "file_id": r.File.id,
        "file_name": r.File.name,
        "file_type": r.File.file_type,
        "category": cat_map.get(r.File.category_id) if r.File.category_id else None,
        "points_cost": r.DownloadRecord.points_cost,
        "created_at": r.DownloadRecord.created_at
    } for r in records]

def _get_direct_cover_url(file_id: int) -> Optional[str]:
    """返回七牛云缓存图直连签名 URL（本地存储模式返回 None）。"""
    if qiniu_client.is_local or not qiniu_client.auth:
        return None
    try:
        return qiniu_client.get_file_url(f"{CACHE_BUCKET_PREFIX}/cover-{file_id}.png", expires=3600)
    except Exception:
        return None


@router.get("/", response_model=list[FileResponse])
async def list_files(
    category_id: Optional[int] = None,
    category: Optional[str] = None,  # 兼容旧参数名（分类名称）
    search: Optional[str] = None,
    status: str = "approved",
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db)
):
    """获取文件列表"""
    from app.models import Category
    
    query = select(File).where(File.status == status)
    
    # 如果提供了分类名称，查找对应的 ID
    if category and not category_id:
        cat_result = await db.execute(select(Category).where(Category.name == category))
        cat = cat_result.scalar_one_or_none()
        if cat:
            category_id = cat.id
    
    if category_id:
        query = query.where(File.category_id == category_id)
    
    # 搜索：在文件名和描述中匹配
    if search and search.strip():
        keyword = f"%{search.strip()}%"
        query = query.where(
            (File.name.ilike(keyword)) | (File.description.ilike(keyword))
        )
    
    query = query.order_by(File.id.desc()).offset(skip).limit(limit)
    
    result = await db.execute(query)
    files = result.scalars().all()
    
    # 获取所有分类的映射
    cat_result = await db.execute(select(Category))
    categories = cat_result.scalars().all()
    cat_map = {cat.id: cat.name for cat in categories}
    
    # 获取所有上传者信息
    uploader_ids = list(set([f.uploader_id for f in files]))
    uploader_result = await db.execute(select(User).where(User.id.in_(uploader_ids)))
    uploaders = uploader_result.scalars().all()
    uploader_map = {u.id: {'username': u.username, 'avatar': u.avatar or ''} for u in uploaders}
    
    # 构建响应；不返回 file_url 等敏感字段
    response_list = []
    for f in files:
        uploader_info = uploader_map.get(f.uploader_id, {'username': '未知用户', 'avatar': ''})
        file_data = {
            'id': f.id,
            'name': f.name,
            'description': f.description,
            'category_id': f.category_id,
            'category': cat_map.get(f.category_id) if f.category_id else None,
            'icon': f.icon or '📄',
            'file_size': f.file_size or 0,
            'file_type': f.file_type,
            'uploader_id': f.uploader_id,
            'uploader_name': uploader_info['username'],
            'uploader_avatar': uploader_info['avatar'],
            'status': f.status,
            'reject_reason': f.reject_reason,
            'download_count': f.download_count or 0,
            'like_count': f.like_count or 0,
            'comment_count': f.comment_count or 0,
            'created_at': f.created_at if f.created_at and str(f.created_at) != '0000-00-00 00:00:00' else datetime.utcnow(),
            'updated_at': f.updated_at if f.updated_at and str(f.updated_at) != '0000-00-00 00:00:00' else None,
            'reviewed_by_ai': f.reviewed_by_ai or False,
            'ai_reason': f.ai_reason,
            'cover_url': _get_direct_cover_url(f.id) if f.status == 'approved' else None,
        }
        response_list.append(file_data)
    
    return response_list

@router.get("/pending", response_model=list[FileResponse])
async def list_pending_files(
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员获取待审核文件列表"""
    from app.models import Category
    
    result = await db.execute(
        select(File).where(File.status == "pending")
        .order_by(File.id.desc()).offset(skip).limit(limit)
    )
    files = result.scalars().all()
    
    # 获取所有分类的映射
    cat_result = await db.execute(select(Category))
    categories = cat_result.scalars().all()
    cat_map = {cat.id: cat.name for cat in categories}
    
    # 构建响应，包含分类名称
    response_list = []
    for f in files:
        file_data = {
            'id': f.id,
            'name': f.name,
            'description': f.description,
            'category_id': f.category_id,
            'category': cat_map.get(f.category_id) if f.category_id else None,
            'icon': f.icon or '📄',
            'file_size': f.file_size or 0,
            'file_type': f.file_type,
            'uploader_id': f.uploader_id,
            'status': f.status,
            'reject_reason': f.reject_reason,
            'download_count': f.download_count or 0,
            'like_count': f.like_count or 0,
            'comment_count': f.comment_count or 0,
            'created_at': f.created_at if f.created_at and str(f.created_at) != '0000-00-00 00:00:00' else datetime.utcnow(),
            'updated_at': f.updated_at if f.updated_at and str(f.updated_at) != '0000-00-00 00:00:00' else None,
            'reviewed_by_ai': f.reviewed_by_ai or False,
            'ai_reason': f.ai_reason
        }
        response_list.append(file_data)
    
    return response_list

@router.post("/{file_id}/review")
async def review_file(
    file_id: int,
    review: FileReview,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员审核文件"""
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    
    if file.status != "pending":
        raise HTTPException(status_code=400, detail="该文件已审核")
    
    file.status = review.status
    file.reject_reason = review.reject_reason if review.status == "rejected" else None
    file.reviewed_by = admin.id
    file.reviewed_at = datetime.utcnow()
    
    # 审核通过，给上传者奖励积分
    if review.status == "approved":
        upload_reward = await get_config_value(db, "upload_reward", 5)
        uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
        uploader = uploader_result.scalar_one_or_none()
        
        if uploader:
            uploader.points += upload_reward
            
            point_record = PointRecord(
                user_id=uploader.id,
                points=upload_reward,
                balance=uploader.points,
                type="upload",
                description=f"上传审核通过: {file.name}",
                related_file_id=file.id
            )
            db.add(point_record)
            if uploader.email:
                background_tasks.add_task(
                    send_approval_email,
                    uploader.email,
                    uploader.username,
                    file.name,
                    upload_reward
                )
        background_tasks.add_task(_publish_approved_file_to_storage, file.id)
    # 审核不通过，扣除上传者2积分，清理本地待审文件（不上传云端），并检查是否需要封禁
    elif review.status == "rejected":
        _cleanup_pending_file(file)
        uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
        uploader = uploader_result.scalar_one_or_none()
        
        if uploader:
            uploader.points -= 2
            
            # 增加审核不通过次数
            uploader.reject_count = (uploader.reject_count or 0) + 1
            
            # 获取封禁配置
            ban_threshold = int(await get_config_value(db, "ban_reject_threshold", 5))
            ban_hours = int(await get_config_value(db, "ban_duration_hours", 24))
            
            # 检查是否达到封禁阈值
            if uploader.reject_count >= ban_threshold:
                from datetime import timedelta
                uploader.banned_until = datetime.utcnow() + timedelta(hours=ban_hours)
                uploader.reject_count = 0  # 重置计数
            
            point_record = PointRecord(
                user_id=uploader.id,
                points=-2,
                balance=uploader.points,
                type="upload_rejected",
                description=f"上传审核不通过: {file.name}",
                related_file_id=file.id
            )
            db.add(point_record)
            
            # 发送邮件通知
            if uploader.email:
                background_tasks.add_task(
                    send_rejection_email,
                    uploader.email,
                    file.name,
                    review.reject_reason or "未提供具体原因"
                )
    
    await db.commit()
    return {"success": True, "status": file.status}

@router.get("/liked-ids")
async def get_liked_file_ids(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """返回当前用户点赞过的所有文件 ID 列表（用于首页高亮）"""
    result = await db.execute(
        select(Like.file_id).where(Like.user_id == current_user.id)
    )
    ids = [row[0] for row in result.all()]
    return ids

@router.get("/favorites", response_model=list[FileResponse])
async def get_user_favorites(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取用户喜欢的文件列表"""
    from app.models import Category
    
    # 查询用户喜欢的文件，按喜欢时间倒序
    result = await db.execute(
        select(File, Like.created_at.label('liked_at'))
        .join(Like, File.id == Like.file_id)
        .where(Like.user_id == current_user.id)
        .where(File.status == "approved")  # 只显示已审核通过的文件
        .order_by(Like.created_at.desc())
    )
    
    files_with_like_time = result.all()
    
    if not files_with_like_time:
        return []
    
    # 获取所有分类的映射
    cat_result = await db.execute(select(Category))
    categories = cat_result.scalars().all()
    cat_map = {cat.id: cat.name for cat in categories}
    
    # 获取所有上传者信息
    uploader_ids = list(set([f[0].uploader_id for f in files_with_like_time]))
    uploader_result = await db.execute(select(User).where(User.id.in_(uploader_ids)))
    uploaders = uploader_result.scalars().all()
    uploader_map = {u.id: {'username': u.username, 'avatar': u.avatar or ''} for u in uploaders}
    
    # 构建响应，包含分类名称、上传者信息和喜欢时间
    response_list = []
    for file_obj, liked_at in files_with_like_time:
        uploader_info = uploader_map.get(file_obj.uploader_id, {'username': '未知用户', 'avatar': ''})
        file_data = {
            'id': file_obj.id,
            'name': file_obj.name,
            'description': file_obj.description,
            'category_id': file_obj.category_id,
            'category': cat_map.get(file_obj.category_id) if file_obj.category_id else None,
            'icon': file_obj.icon or '📄',
            'file_size': file_obj.file_size or 0,
            'file_type': file_obj.file_type,
            'uploader_id': file_obj.uploader_id,
            'uploader_name': uploader_info['username'],
            'uploader_avatar': uploader_info['avatar'],
            'status': file_obj.status,
            'reject_reason': file_obj.reject_reason,
            'download_count': file_obj.download_count or 0,
            'like_count': file_obj.like_count or 0,
            'comment_count': file_obj.comment_count or 0,
            'created_at': file_obj.created_at if file_obj.created_at and str(file_obj.created_at) != '0000-00-00 00:00:00' else datetime.utcnow(),
            'reviewed_by_ai': file_obj.reviewed_by_ai or False,
            'ai_reason': file_obj.ai_reason
        }
        response_list.append(file_data)
    
    return response_list

@router.get("/{file_id}")
async def get_file_detail(
    file_id: int,
    db: AsyncSession = Depends(get_db)
):
    """获取文件详情（包含上传者信息）"""
    from app.models import Category
    
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    
    # 获取分类名称
    category_name = None
    if file.category_id:
        cat_result = await db.execute(select(Category).where(Category.id == file.category_id))
        cat = cat_result.scalar_one_or_none()
        if cat:
            category_name = cat.name
    
    # 获取上传者信息
    uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
    uploader = uploader_result.scalar_one_or_none()
    uploader_info = {'username': '未知用户', 'avatar': ''}
    if uploader:
        uploader_info = {'username': uploader.username, 'avatar': uploader.avatar or ''}
    
    return {
        'id': file.id,
        'name': file.name,
        'description': file.description,
        'category_id': file.category_id,
        'category': category_name,
        'icon': file.icon or '📄',
        'file_size': file.file_size or 0,
        'file_type': file.file_type,
        'uploader_id': file.uploader_id,
        'uploader_name': uploader_info['username'],
        'uploader_avatar': uploader_info['avatar'],
        'status': file.status,
        'download_count': file.download_count or 0,
        'like_count': file.like_count or 0,
        'comment_count': file.comment_count or 0,
        'created_at': file.created_at if file.created_at and str(file.created_at) != '0000-00-00 00:00:00' else datetime.utcnow(),
        'updated_at': file.updated_at if file.updated_at and str(file.updated_at) != '0000-00-00 00:00:00' else None,
        'reviewed_by_ai': file.reviewed_by_ai or False,
        'cover_url': _get_direct_cover_url(file.id) if file.status == 'approved' else None,
    }

@router.post("/{file_id}/ai-review")
async def ai_review_file_endpoint(
    file_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员触发 AI 复审文件，并同步返回审核日志。"""
    from app.models import Category
    
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    
    # 获取分类名称
    category_name = ""
    if file.category_id:
        cat_result = await db.execute(select(Category).where(Category.id == file.category_id))
        cat = cat_result.scalar_one_or_none()
        if cat:
            category_name = cat.name

    approved, reason, summary = await ai_review_file(
        file.name,
        file.description or "",
        category_name,
        file.file_type or "",
        file.file_size or 0,
        file.file_url,
    )

    file.reviewed_by_ai = True
    file.ai_reason = reason
    file.reviewed_by = admin.id
    file.reviewed_at = datetime.utcnow()

    if summary:
        file.description = summary

    reward_points = 0
    if approved is True:
        was_approved = file.status == "approved"
        file.status = "approved"
        file.reject_reason = None

        uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
        uploader = uploader_result.scalar_one_or_none()
        if uploader and not was_approved:
            reward_points = await get_config_value(db, "upload_reward", 5)
            uploader.points += reward_points
            db.add(PointRecord(
                user_id=uploader.id,
                points=reward_points,
                balance=uploader.points,
                type="upload",
                description=f"上传审核通过(AI复审): {file.name}",
                related_file_id=file.id
            ))
            if uploader.email:
                await send_approval_email(uploader.email, uploader.username, file.name, reward_points)
    elif approved is False:
        file.status = "pending"
        file.reject_reason = reason
    else:
        file.status = "pending"
        file.reject_reason = reason

    await db.commit()
    if file.status == "approved":
        asyncio.create_task(_publish_approved_file_to_storage(file.id))

    return {
        "success": approved is not None,
        "approved": approved,
        "status": file.status,
        "reason": reason,
        "summary": summary,
        "reward_points": reward_points,
        "log": reason,
        "message": "AI复审已通过并上线" if approved is True else "AI复审未通过，仍需人工审核",
    }

@router.get("/{file_id}/download")
async def download_file(
    file_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user_with_ban_check)
):
    """下载文件（扣除积分，上传者获得积分）"""
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    
    if file.status != "approved":
        raise HTTPException(status_code=403, detail="文件未通过审核")

    # 限流校验：同一账户 5 分钟内最多允许下载 5 个不同文件
    _check_and_record_download_rate_limit(current_user.id, file_id)

    # 检查是否已下载过
    existing = await db.execute(
        select(DownloadRecord).where(
            DownloadRecord.user_id == current_user.id,
            DownloadRecord.file_id == file_id
        )
    )
    already_downloaded = existing.scalar_one_or_none()
    
    # 未下载过才扣积分和记录
    if not already_downloaded:
        free_download = await get_bool_config_value(db, "free_download_enabled", False)
        download_cost = 0 if free_download else await get_config_value(db, "download_cost", 5)
        download_reward = await get_config_value(db, "download_reward", 1)
        
        if download_cost > 0 and current_user.points < download_cost:
            raise HTTPException(status_code=403, detail=f"积分不足，需要{download_cost}积分")
        
        if download_cost > 0:
            # 扣除下载者积分
            current_user.points -= download_cost
            
            point_record = PointRecord(
                user_id=current_user.id,
                points=-download_cost,
                balance=current_user.points,
                type="download",
                description=f"下载: {file.name}",
                related_file_id=file.id
            )
            db.add(point_record)
        
        # 非自己上传的资料，给上传者奖励积分
        if file.uploader_id != current_user.id:
            uploader_result = await db.execute(select(User).where(User.id == file.uploader_id))
            uploader = uploader_result.scalar_one_or_none()
            
            # 只有上传者存在时才奖励积分
            if uploader:
                uploader.points += download_reward
                
                uploader_record = PointRecord(
                    user_id=uploader.id,
                    points=download_reward,
                    balance=uploader.points,
                    type="download_reward",
                    description=f"资料被下载: {file.name}",
                    related_file_id=file.id
                )
                db.add(uploader_record)
        
        # 记录下载
        download_record = DownloadRecord(
            user_id=current_user.id,
            file_id=file_id,
            points_cost=download_cost
        )
        db.add(download_record)
        
        # 增加下载次数（处理 None 值）
        file.download_count = (file.download_count or 0) + 1
    
    await db.commit()
    
    # 自定义下载文件名为 file.name（保证带扩展名）
    download_name = (file.name or "").strip()
    # 如果 name 没有扩展名，按 qiniu_key 推断
    if download_name and "." not in download_name and "." in (file.qiniu_key or ""):
        ext = file.qiniu_key.rsplit(".", 1)[-1]
        download_name = f"{download_name}.{ext}"
    download_url = qiniu_client.get_file_url(
        file.qiniu_key, attname=download_name or None
    )
    from datetime import timedelta
    from app.core.security import create_access_token

    stream_ticket = create_access_token(
        {
            "sub": str(current_user.id),
            "file_id": file_id,
            "scope": "download_stream",
        },
        expires_delta=timedelta(minutes=5),
    )
    return {
        "success": True,
        "download_url": download_url,
        "stream_url": f"/files/{file_id}/stream?ticket={stream_ticket}",
        "download_name": download_name or f"file-{file_id}",
        "remaining_points": current_user.points,
        "is_new_download": not already_downloaded,  # 是否首次下载
    }


@router.get("/{file_id}/stream")
async def stream_download_file(
    file_id: int,
    ticket: str,
    db: AsyncSession = Depends(get_db),
):
    """强制触发浏览器下载的流式接口（解决 iOS Safari 自动预览 PDF 无法转存问题）。"""
    from urllib.parse import quote
    from app.core.security import decode_token

    payload = decode_token(ticket)
    if (
        not payload
        or payload.get("scope") != "download_stream"
        or int(payload.get("file_id") or 0) != file_id
    ):
        raise HTTPException(status_code=403, detail="下载凭证无效或已过期，请重新点击下载")

    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    if not file or file.status != "approved":
        raise HTTPException(status_code=404, detail="文件不存在或未通过审核")

    download_name = (file.name or "").strip() or f"file-{file_id}"
    if "." not in download_name and "." in (file.qiniu_key or ""):
        ext = file.qiniu_key.rsplit(".", 1)[-1]
        download_name = f"{download_name}.{ext}"
    encoded_name = quote(download_name)
    headers = {
        "Content-Disposition": f"attachment; filename*=UTF-8''{encoded_name}",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
    }

    if qiniu_client.is_local:
        try:
            target = qiniu_client._resolve_local_path(file.qiniu_key)
        except Exception:
            raise HTTPException(status_code=400, detail="非法文件路径")
        if not target.exists() or not target.is_file():
            raise HTTPException(status_code=404, detail="文件不存在")

        def _iter_local():
            with target.open("rb") as f:
                while True:
                    chunk = f.read(65536)
                    if not chunk:
                        break
                    yield chunk

        return StreamingResponse(
            _iter_local(),
            media_type="application/octet-stream",
            headers=headers,
        )

    signed_url = qiniu_client.get_file_url(file.qiniu_key, attname=download_name)
    import httpx

    async def _iter_remote():
        async with httpx.AsyncClient(timeout=60, follow_redirects=True) as client:
            async with client.stream("GET", signed_url) as resp:
                resp.raise_for_status()
                async for chunk in resp.aiter_bytes(65536):
                    yield chunk

    return StreamingResponse(
        _iter_remote(),
        media_type="application/octet-stream",
        headers=headers,
    )

async def delete_file_completely(db: AsyncSession, file: File) -> None:
    """删除文件及其所有关联记录（点赞、评论、下载记录、积分记录）和存储/缓存文件。"""
    from pathlib import Path
    from app.models.comment import Comment

    file_id = file.id
    await db.execute(delete(Like).where(Like.file_id == file_id))
    await db.execute(delete(Comment).where(Comment.file_id == file_id))
    await db.execute(delete(DownloadRecord).where(DownloadRecord.file_id == file_id))
    await db.execute(delete(PointRecord).where(PointRecord.related_file_id == file_id))

    if (file.file_url or "").startswith("pending://"):
        _cleanup_pending_file(file)
    elif file.qiniu_key:
        qiniu_client.delete_file(file.qiniu_key)

    try:
        preview_dir = Path(__file__).resolve().parent.parent.parent / "static" / "previews"
        for cache_name in (f"preview-{file_id}.pdf", f"cover-{file_id}.png"):
            cache_path = preview_dir / cache_name
            if cache_path.exists():
                cache_path.unlink()
            qiniu_client.delete_file(f"缓存图/{cache_name}")
    except Exception:
        pass

    await db.delete(file)


@router.delete("/{file_id}")
async def delete_file(
    file_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """删除文件（仅上传者或管理员）"""
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    
    if file.uploader_id != current_user.id and not current_user.is_admin:
        raise HTTPException(status_code=403, detail="无权删除此文件")

    await delete_file_completely(db, file)
    await db.commit()
    
    return {"success": True, "message": "文件已删除"}


def _register_cjk_font() -> str:
    """尝试注册系统中文字体，返回字体名（reportlab）。"""
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    font_paths = [
        # Ubuntu / Debian
        "/usr/share/fonts/truetype/wqy/wqy-microhei.ttc",
        "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
        "/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        # CentOS / RHEL / Fedora
        "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/google-noto-cjk/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/wqy-microhei/wqy-microhei.ttc",
        "/usr/share/fonts/wqy-zenhei/wqy-zenhei.ttc",
        # macOS
        "/System/Library/Fonts/PingFang.ttc",
        "/System/Library/Fonts/STHeiti Light.ttc",
        # Windows 原生路径
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\Deng.ttf",
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\simsun.ttc",
        r"C:\Windows\Fonts\simkai.ttf",
        # Windows (WSL)
        "/mnt/c/Windows/Fonts/msyh.ttc",
        "/mnt/c/Windows/Fonts/simsun.ttc",
    ]
    for fp in font_paths:
        if os.path.exists(fp):
            try:
                if fp.lower().endswith(".ttc"):
                    pdfmetrics.registerFont(TTFont("CJK", fp, subfontIndex=0))
                else:
                    pdfmetrics.registerFont(TTFont("CJK", fp))
                return "CJK"
            except Exception:
                continue

    # 最后尝试用 fc-list 找任意中文字体
    try:
        import subprocess
        result = subprocess.run(
            ["fc-list", ":lang=zh", "-f", "%{file}\n"],
            capture_output=True, text=True, timeout=5
        )
        for line in result.stdout.strip().split("\n"):
            fp = line.strip()
            if fp and os.path.exists(fp):
                try:
                    pdfmetrics.registerFont(TTFont("CJK", fp))
                    return "CJK"
                except Exception:
                    continue
    except Exception:
        pass

    # 使用 reportlab 内置 CID 中文字体（无需外部 .ttf，跨平台零依赖支持中文）
    try:
        from reportlab.pdfbase.cidfonts import UnicodeCIDFont

        pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))
        return "STSong-Light"
    except Exception:
        pass

    return "Helvetica"


def _extract_doc_text(content: bytes) -> str:
    """从 .doc（OLE）二进制中尽力抽取可读文本（启发式，仅作 fallback 提示）。"""
    import re

    try:
        import olefile  # type: ignore

        if not olefile.isOleFile(_BytesIOWrap(content)):
            return ""
        ole = olefile.OleFileIO(_BytesIOWrap(content))
        if not ole.exists("WordDocument"):
            return ""
        stream = ole.openstream("WordDocument").read()
    except Exception:
        return ""

    # 解码 UTF-16 文本片段（doc 内大量字符以 UTF-16-LE 存储）
    chunks: list[str] = []
    try:
        text = stream.decode("utf-16-le", errors="ignore")
        # 只保留可见字符
        text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", text)
        # 过滤过短或纯标记的片段
        for line in re.split(r"[\r\n]+", text):
            line = line.strip()
            if len(line) >= 4 and re.search(r"[\u4e00-\u9fffA-Za-z]", line):
                chunks.append(line)
            if sum(len(c) for c in chunks) > 4000:
                break
    except Exception:
        pass
    return "\n".join(chunks)


class _BytesIOWrap:
    """olefile.isOleFile 期望路径或 file-like，这里用包装。"""

    def __init__(self, data: bytes):
        import io as _io

        self._buf = _io.BytesIO(data)

    def read(self, *a, **kw):
        return self._buf.read(*a, **kw)

    def seek(self, *a, **kw):
        return self._buf.seek(*a, **kw)

    def tell(self):
        return self._buf.tell()


def _render_docx_first_page_fallback(ext: str, content: bytes, name: str) -> bytes:
    """python-docx + reportlab 兜底渲染首页预览。失败时输出标题页。"""
    import io as _io

    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

    paragraphs: list[str] = []
    try:
        if ext == "docx":
            from docx import Document  # type: ignore

            doc_in = Document(_io.BytesIO(content))
            char_budget = 1200
            for p in doc_in.paragraphs:
                text = (p.text or "").strip()
                if not text:
                    continue
                if len(text) > char_budget + 200:
                    text = text[: char_budget + 200] + "…"
                paragraphs.append(text)
                char_budget -= len(text)
                if char_budget <= 0:
                    break
            if char_budget > 0:
                for table in doc_in.tables:
                    done = False
                    for row in table.rows:
                        cells = [
                            (c.text or "").strip()
                            for c in row.cells
                            if (c.text or "").strip()
                        ]
                        if not cells:
                            continue
                        line = " | ".join(cells)
                        paragraphs.append(line)
                        char_budget -= len(line)
                        if char_budget <= 0:
                            done = True
                            break
                    if done:
                        break
        else:
            # .doc → 走启发式抽取
            extracted = _extract_doc_text(content)
            if extracted:
                # 限制 ~1200 字
                buf = []
                used = 0
                for line in extracted.split("\n"):
                    if used + len(line) > 1400:
                        break
                    buf.append(line)
                    used += len(line)
                paragraphs = buf
            else:
                paragraphs = [
                    "[此为旧版 .doc 文件，未能提取文字内容，请下载后查看]"
                ]
    except Exception as parse_err:
        paragraphs = [f"[文档解析失败: {parse_err}]"]

    font_name = _register_cjk_font()

    def _esc(s: str) -> str:
        return (
            s.replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
        )

    tmp_buf = _io.BytesIO()
    title_style = ParagraphStyle(
        "title",
        parent=getSampleStyleSheet()["Title"],
        fontName=font_name,
        fontSize=16,
    )
    body_style = ParagraphStyle(
        "body",
        parent=getSampleStyleSheet()["BodyText"],
        fontName=font_name,
        fontSize=11,
        leading=18,
    )
    try:
        pdf = SimpleDocTemplate(tmp_buf, pagesize=A4)
        story = [Paragraph(_esc(name or "首页预览"), title_style), Spacer(1, 12)]
        for text in paragraphs:
            story.append(Paragraph(_esc(text), body_style))
            story.append(Spacer(1, 6))
        if not paragraphs:
            story.append(Paragraph("[文档无文字内容]", body_style))
        pdf.build(story)
    except Exception:
        tmp_buf = _io.BytesIO()
        pdf = SimpleDocTemplate(tmp_buf, pagesize=A4)
        pdf.build([Paragraph(_esc(name or "首页预览"), title_style)])

    # 裁剪到首页
    try:
        import pymupdf  # type: ignore

        src = pymupdf.open(stream=tmp_buf.getvalue(), filetype="pdf")
        out = pymupdf.open()
        out.insert_pdf(src, from_page=0, to_page=0)
        result = out.tobytes()
        out.close()
        src.close()
        return result
    except Exception:
        return tmp_buf.getvalue()


CACHE_BUCKET_PREFIX = "缓存图"

import asyncio
_PREVIEW_LOCKS: dict[int, asyncio.Lock] = {}
_PREVIEW_SEM: asyncio.Semaphore | None = None


def _get_preview_lock(file_id: int) -> asyncio.Lock:
    lock = _PREVIEW_LOCKS.get(file_id)
    if lock is None:
        lock = asyncio.Lock()
        _PREVIEW_LOCKS[file_id] = lock
    return lock


def _get_preview_sem() -> asyncio.Semaphore:
    global _PREVIEW_SEM
    if _PREVIEW_SEM is None:
        _PREVIEW_SEM = asyncio.Semaphore(4)
    return _PREVIEW_SEM


def _extract_pdf_first_page_sync(content: bytes) -> bytes:
    import pymupdf  # type: ignore

    src = pymupdf.open(stream=content, filetype="pdf")
    try:
        if src.page_count == 0:
            raise HTTPException(status_code=400, detail="PDF 无内容")
        out = pymupdf.open()
        try:
            out.insert_pdf(src, from_page=0, to_page=0)
            return out.tobytes()
        finally:
            out.close()
    finally:
        src.close()


def _render_pdf_cover_png_sync(pdf_bytes: bytes) -> bytes:
    import pymupdf  # type: ignore

    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        if doc.page_count == 0:
            return b""
        pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(1.2, 1.2), alpha=False)
        return pix.tobytes("png")
    finally:
        doc.close()


def _atomic_write_bytes(target_path, data: bytes) -> None:
    tmp_path = target_path.with_suffix(target_path.suffix + ".tmp")
    tmp_path.write_bytes(data)
    tmp_path.replace(target_path)


async def _upload_cache_async(key: str, data: bytes) -> None:
    try:
        res = await asyncio.to_thread(qiniu_client.upload_key, key, data)
        if not res.get("success"):
            print(f"[cache] bucket upload failed key={key}: {res.get('error')}")
    except Exception as e:
        print(f"[cache] bucket upload error key={key}: {e}")


async def _get_or_create_preview_pdf_bytes(file: File, cache_dir, file_ts_epoch: float) -> tuple[bytes, bool]:
    """获取或生成单页 PDF 预览字节，返回 (pdf_bytes, cache_hit)。

    优先读取本地缓存，其次读取存储桶 `缓存图/` 目录，均未命中时从原文件生成并双写缓存。
    """
    cache_path = cache_dir / f"preview-{file.id}.pdf"
    bucket_preview_key = f"{CACHE_BUCKET_PREFIX}/preview-{file.id}.pdf"

    if cache_path.exists() and cache_path.stat().st_mtime >= file_ts_epoch - 1:
        return await asyncio.to_thread(cache_path.read_bytes), True

    async with _get_preview_lock(file.id):
        if cache_path.exists() and cache_path.stat().st_mtime >= file_ts_epoch - 1:
            return await asyncio.to_thread(cache_path.read_bytes), True

        if not qiniu_client.is_local:
            remote_pdf = await qiniu_client.download_key(bucket_preview_key)
            if remote_pdf:
                try:
                    await asyncio.to_thread(_atomic_write_bytes, cache_path, remote_pdf)
                except Exception:
                    pass
                return remote_pdf, True

        async with _get_preview_sem():
            return await _generate_preview_pdf_locked(file, cache_path, bucket_preview_key)


async def _generate_preview_pdf_locked(file: File, cache_path, bucket_preview_key: str) -> tuple[bytes, bool]:
    # 拉取原文件（优先检查本地待审目录 pending://）
    pending_path = _get_pending_file_path(file)
    if pending_path is not None:
        if not pending_path.exists():
            raise HTTPException(status_code=404, detail="本地待审文件不存在")
        content = await asyncio.to_thread(pending_path.read_bytes)
    elif qiniu_client.is_local:
        content = await asyncio.to_thread(qiniu_client.read_local_file, file.qiniu_key)
        if content is None:
            raise HTTPException(status_code=404, detail="本地文件不存在")
    else:
        download_url = qiniu_client.get_file_url(file.qiniu_key)
        try:
            import httpx

            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.get(download_url)
                resp.raise_for_status()
                content = resp.content
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"无法读取文件: {e}")

    name = file.name or ""
    file_type = (file.file_type or "").lower()
    ext = ""
    if "/" not in file_type and file_type:
        ext = file_type.lstrip(".")
    if not ext and "." in name:
        ext = name.rsplit(".", 1)[-1].lower()
    if not ext:
        if "pdf" in file_type:
            ext = "pdf"
        elif "wordprocessingml" in file_type or "msword" in file_type:
            ext = "docx"

    final_bytes: bytes = b""
    try:
        if ext == "pdf":
            final_bytes = await asyncio.to_thread(_extract_pdf_first_page_sync, content)

        elif ext in ("doc", "docx"):
            from pathlib import Path
            converted_pdf: bytes | None = None
            try:
                import shutil
                import subprocess
                import tempfile

                soffice = shutil.which("soffice") or shutil.which("libreoffice")
                if soffice:
                    with tempfile.TemporaryDirectory() as tmpdir:
                        tmp = Path(tmpdir)
                        src_path = tmp / f"src.{ext}"
                        profile_dir = tmp / "lo-profile"
                        fonts_conf = tmp / "fonts.conf"
                        src_path.write_bytes(content)
                        profile_dir.mkdir(parents=True, exist_ok=True)

                        fonts_conf.write_text(
                            """<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
  <dir>/usr/share/fonts</dir>
  <cachedir>/var/cache/fontconfig</cachedir>
  <cachedir>~/.cache/fontconfig</cachedir>
  <match target="pattern">
    <test qual="any" name="family">
      <string>SimSun</string>
      <string>宋体</string>
      <string>NSimSun</string>
      <string>新宋体</string>
      <string>FangSong</string>
      <string>仿宋</string>
      <string>KaiTi</string>
      <string>楷体</string>
    </test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Noto Serif CJK SC</string>
      <string>Noto Sans CJK SC</string>
      <string>WenQuanYi Micro Hei</string>
    </edit>
  </match>
  <match target="pattern">
    <test qual="any" name="family">
      <string>Microsoft YaHei</string>
      <string>微软雅黑</string>
      <string>SimHei</string>
      <string>黑体</string>
      <string>DengXian</string>
      <string>等线</string>
      <string>Arial Unicode MS</string>
      <string>sans-serif</string>
    </test>
    <edit name="family" mode="prepend" binding="strong">
      <string>Noto Sans CJK SC</string>
      <string>Noto Serif CJK SC</string>
      <string>WenQuanYi Micro Hei</string>
    </edit>
  </match>
</fontconfig>
""",
                            encoding="utf-8",
                        )

                        env = os.environ.copy()
                        env.update({
                            "HOME": str(profile_dir),
                            "LANG": "zh_CN.UTF-8",
                            "LC_ALL": "zh_CN.UTF-8",
                            "SAL_USE_VCLPLUGIN": "svp",
                            "FONTCONFIG_FILE": str(fonts_conf),
                        })

                        result = await asyncio.to_thread(
                            subprocess.run,
                            [
                                soffice,
                                "--headless",
                                "--nologo",
                                "--nofirststartwizard",
                                f"-env:UserInstallation=file://{profile_dir}",
                                "--convert-to",
                                "pdf:writer_pdf_Export",
                                "--outdir",
                                tmpdir,
                                str(src_path),
                            ],
                            env=env,
                            capture_output=True,
                            timeout=45,
                        )
                        out_pdf = tmp / "src.pdf"
                        if result.returncode == 0 and out_pdf.exists():
                            converted_pdf = out_pdf.read_bytes()
                        elif result.stderr:
                            print(
                                "[preview] libreoffice stderr:",
                                result.stderr.decode("utf-8", errors="ignore")[:1000],
                            )
            except Exception as conv_err:
                print(f"[preview] libreoffice convert failed: {conv_err}")

            if converted_pdf:
                import pymupdf  # type: ignore

                src = pymupdf.open(stream=converted_pdf, filetype="pdf")
                if src.page_count > 0:
                    out = pymupdf.open()
                    out.insert_pdf(src, from_page=0, to_page=0)
                    final_bytes = out.tobytes()
                    out.close()
                src.close()

            if not final_bytes:
                final_bytes = await asyncio.to_thread(
                    _render_docx_first_page_fallback,
                    ext,
                    content,
                    name,
                )

        else:
            raise HTTPException(
                status_code=415, detail=f"暂不支持 {ext} 格式的首页预览"
            )

        if not final_bytes:
            raise HTTPException(status_code=500, detail="生成预览失败：内容为空")

        try:
            await asyncio.to_thread(_atomic_write_bytes, cache_path, final_bytes)
        except Exception as cache_err:
            print(f"[preview] cache write failed file_id={file.id} err={cache_err}")

        if not qiniu_client.is_local:
            asyncio.create_task(_upload_cache_async(bucket_preview_key, final_bytes))

        return final_bytes, False

    except HTTPException:
        raise
    except Exception as e:
        import traceback
        print(f"[preview] file_id={file.id} ext={ext} err={e}")
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"生成预览失败: {e}")


async def pregenerate_preview_and_cover(file_id: int, force: bool = False) -> Optional[dict]:
    """后台预生成单页 PDF 预览和 PNG 封面图（仅上传/审核或管理员手动触发时生成，并写入数据库）。"""
    from pathlib import Path
    import pymupdf  # type: ignore
    from app.core.database import async_session_maker

    try:
        async with async_session_maker() as db:
            result = await db.execute(select(File).where(File.id == file_id))
            file = result.scalar_one_or_none()
            if not file or (not force and file.status == "rejected"):
                return None

            cache_dir = Path(__file__).resolve().parent.parent.parent / "static" / "previews"
            cache_dir.mkdir(parents=True, exist_ok=True)
            file_ts = file.updated_at or file.created_at
            file_ts_epoch = file_ts.timestamp() if file_ts else 0

            preview_path = cache_dir / f"preview-{file_id}.pdf"
            cover_path = cache_dir / f"cover-{file_id}.png"
            if force:
                preview_path.unlink(missing_ok=True)
                cover_path.unlink(missing_ok=True)

            if force:
                bucket_preview_key = f"{CACHE_BUCKET_PREFIX}/preview-{file_id}.pdf"
                async with _get_preview_sem():
                    pdf_bytes, _ = await _generate_preview_pdf_locked(file, preview_path, bucket_preview_key)
            else:
                pdf_bytes, _ = await _get_or_create_preview_pdf_bytes(file, cache_dir, file_ts_epoch)

            bucket_preview_key = f"{CACHE_BUCKET_PREFIX}/preview-{file_id}.pdf"
            bucket_cover_key = f"{CACHE_BUCKET_PREFIX}/cover-{file_id}.png"

            if force or not cover_path.exists() or cover_path.stat().st_mtime < file_ts_epoch - 1:
                png_bytes = None if (force or qiniu_client.is_local) else await qiniu_client.download_key(bucket_cover_key)
                if not png_bytes:
                    png_bytes = await asyncio.to_thread(_render_pdf_cover_png_sync, pdf_bytes)
                    if png_bytes and not qiniu_client.is_local:
                        await asyncio.to_thread(qiniu_client.upload_key, bucket_cover_key, png_bytes)
                if png_bytes:
                    await asyncio.to_thread(_atomic_write_bytes, cover_path, png_bytes)

            file.preview_key = bucket_preview_key
            if cover_path.exists():
                file.cover_key = bucket_cover_key
            if force:
                file.updated_at = datetime.utcnow()
            await db.commit()
            print(f"✓ 已自动生成预览与封面并写入数据库: file_id={file_id}")
            return {
                "cover_key": file.cover_key,
                "preview_key": file.preview_key,
            }
    except Exception as e:
        print(f"[preview] 自动预生成失败 file_id={file_id}: {e}")
        return None


@router.post("/{file_id}/generate-preview")
async def admin_generate_preview(
    file_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    """管理员手动触发（或重新生成）文件首页预览与封面图。"""
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")

    gen = await pregenerate_preview_and_cover(file_id, force=True)
    if not gen or not gen.get("cover_key"):
        raise HTTPException(status_code=500, detail="预览图生成失败，请检查文件格式或服务端转换日志")

    return {
        "success": True,
        "file_id": file.id,
        "cover_key": gen.get("cover_key"),
        "preview_key": gen.get("preview_key"),
    }


@router.get("/{file_id}/preview")
async def preview_file_first_page(
    file_id: int,
    db: AsyncSession = Depends(get_db),
):
    """仅从本地缓存或数据库记录读取首页 PDF 预览，不再实时转换阻塞服务。"""
    import io
    from pathlib import Path
    from fastapi.responses import FileResponse

    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()

    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    if file.status != "approved":
        raise HTTPException(status_code=403, detail="文件未通过审核")

    cache_dir = Path(__file__).resolve().parent.parent.parent / "static" / "previews"
    preview_path = cache_dir / f"preview-{file_id}.pdf"
    if preview_path.exists():
        return FileResponse(
            preview_path,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'inline; filename="preview-{file_id}.pdf"',
                "Cache-Control": "private, max-age=3600",
                "X-Preview-Cache": "hit",
            },
        )

    if file.preview_key and not qiniu_client.is_local:
        remote_pdf = await qiniu_client.download_key(file.preview_key)
        if remote_pdf:
            try:
                cache_dir.mkdir(parents=True, exist_ok=True)
                await asyncio.to_thread(_atomic_write_bytes, preview_path, remote_pdf)
            except Exception:
                pass
            return StreamingResponse(
                io.BytesIO(remote_pdf),
                media_type="application/pdf",
                headers={
                    "Content-Disposition": f'inline; filename="preview-{file_id}.pdf"',
                    "Cache-Control": "private, max-age=3600",
                    "X-Preview-Cache": "bucket-hit",
                },
            )

    raise HTTPException(status_code=404, detail="暂无首页预览")


@router.get("/{file_id}/cover")
async def preview_file_cover_image(
    file_id: int,
    token: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """仅从本地缓存或数据库记录读取首页 PNG 封面图，不再实时转换阻塞服务。"""
    import io
    from pathlib import Path
    from fastapi.responses import FileResponse

    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()

    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    if file.status != "approved":
        is_admin_viewer = False
        if token:
            from app.core.security import decode_token

            payload = decode_token(token)
            if payload and payload.get("sub"):
                try:
                    viewer = await db.scalar(select(User).where(User.id == int(payload["sub"])))
                    is_admin_viewer = bool(viewer and viewer.is_admin)
                except Exception:
                    is_admin_viewer = False
        if not is_admin_viewer:
            raise HTTPException(status_code=403, detail="文件未通过审核")

    cache_dir = Path(__file__).resolve().parent.parent.parent / "static" / "previews"
    cover_path = cache_dir / f"cover-{file_id}.png"
    if cover_path.exists():
        return FileResponse(
            cover_path,
            media_type="image/png",
            headers={
                "Cache-Control": "public, max-age=0, must-revalidate",
                "X-Cover-Cache": "hit",
            },
        )

    if file.cover_key and not qiniu_client.is_local:
        remote_cover = await qiniu_client.download_key(file.cover_key)
        if remote_cover:
            try:
                cache_dir.mkdir(parents=True, exist_ok=True)
                await asyncio.to_thread(_atomic_write_bytes, cover_path, remote_cover)
            except Exception:
                pass
            return StreamingResponse(
                io.BytesIO(remote_cover),
                media_type="image/png",
                headers={
                    "Cache-Control": "public, max-age=0, must-revalidate",
                    "X-Cover-Cache": "bucket-hit",
                },
            )

    raise HTTPException(status_code=404, detail="暂无封面预览")


@router.get("/local-download/{file_key:path}")
async def download_local_file(file_key: str, attname: Optional[str] = None):
    """本地存储模式下载接口，支持通过 attname 指定下载文件名。"""
    if not qiniu_client.is_local:
        raise HTTPException(status_code=404, detail="当前未启用本地存储模式")

    from urllib.parse import quote
    try:
        target = qiniu_client._resolve_local_path(file_key)
    except Exception:
        raise HTTPException(status_code=400, detail="非法文件路径")

    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="文件不存在")

    download_name = (attname or target.name).strip() or target.name
    encoded_name = quote(download_name)
    return StreamingResponse(
        target.open("rb"),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{encoded_name}",
        },
    )
