from __future__ import annotations

import sys
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import check_user_banned
from app.core import decode_token, get_db
from app.models import Category, File, User
from app.schemas import FileResponse

router = APIRouter()
optional_security = HTTPBearer(auto_error=False)

BACKEND_ROOT = Path(__file__).resolve().parents[2]
RECOMMENDER_PACKAGE_ROOT = BACKEND_ROOT / "推荐模型接入包"
RECOMMENDER_MODEL_PATH = RECOMMENDER_PACKAGE_ROOT / "models" / "recommender.pkl"


async def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(optional_security),
    db: AsyncSession = Depends(get_db),
) -> Optional[User]:
    """Return the logged-in user when a valid token is present; otherwise continue anonymously."""
    if not credentials:
        return None

    payload = decode_token(credentials.credentials)
    user_id = payload.get("sub") if payload else None
    if not user_id:
        return None

    result = await db.execute(select(User).where(User.id == int(user_id)))
    user = result.scalar_one_or_none()
    if not user or not user.is_active:
        return None

    check_user_banned(user)
    return user


@lru_cache(maxsize=1)
def get_recommender_model():
    if not RECOMMENDER_MODEL_PATH.exists():
        return None

    package_path = str(RECOMMENDER_PACKAGE_ROOT)
    if package_path not in sys.path:
        sys.path.insert(0, package_path)

    from recommender.model import load_model

    return load_model(RECOMMENDER_MODEL_PATH)


def run_model_recommendation(
    user_id: Optional[int],
    file_id: Optional[int],
    query: Optional[str],
    top_k: int,
) -> list[int]:
    try:
        model = get_recommender_model()
        if model is None:
            return []

        from recommender.model import recommend

        rows = recommend(
            model=model,
            user_id=user_id,
            file_id=file_id,
            query=query or "",
            top_k=top_k,
        )
    except Exception as exc:
        print(f"推荐模型调用失败，使用热门资料兜底: {exc}")
        return []

    return [int(row["file_id"]) for row in rows if row.get("file_id")]


async def build_file_responses(db: AsyncSession, files: list[File]) -> list[dict]:
    if not files:
        return []

    cat_result = await db.execute(select(Category))
    categories = cat_result.scalars().all()
    cat_map = {cat.id: cat.name for cat in categories}

    uploader_ids = list({f.uploader_id for f in files})
    uploader_result = await db.execute(select(User).where(User.id.in_(uploader_ids)))
    uploaders = uploader_result.scalars().all()
    uploader_map = {
        user.id: {"username": user.username, "avatar": user.avatar or ""}
        for user in uploaders
    }

    response_list = []
    for file in files:
        created_at = file.created_at
        if not created_at or str(created_at) == "0000-00-00 00:00:00":
            created_at = datetime.utcnow()

        uploader_info = uploader_map.get(
            file.uploader_id,
            {"username": "未知用户", "avatar": ""},
        )
        response_list.append(
            {
                "id": file.id,
                "name": file.name,
                "description": file.description,
                "category_id": file.category_id,
                "category": cat_map.get(file.category_id) if file.category_id else None,
                "icon": file.icon or "📄",
                "file_size": file.file_size or 0,
                "file_type": file.file_type,
                "uploader_id": file.uploader_id,
                "uploader_name": uploader_info["username"],
                "uploader_avatar": uploader_info["avatar"],
                "status": file.status,
                "reject_reason": file.reject_reason,
                "download_count": file.download_count or 0,
                "like_count": file.like_count or 0,
                "comment_count": file.comment_count or 0,
                "created_at": created_at,
                "reviewed_by_ai": file.reviewed_by_ai or False,
                "ai_reason": file.ai_reason,
            }
        )

    return response_list


async def query_popular_files(
    db: AsyncSession,
    top_k: int,
    exclude_file_id: Optional[int] = None,
    query: Optional[str] = None,
) -> list[File]:
    stmt = select(File).where(File.status == "approved")
    if exclude_file_id:
        stmt = stmt.where(File.id != exclude_file_id)
    if query and query.strip():
        keyword = f"%{query.strip()}%"
        stmt = stmt.where((File.name.ilike(keyword)) | (File.description.ilike(keyword)))

    stmt = stmt.order_by(
        File.like_count.desc(),
        File.download_count.desc(),
        File.id.desc(),
    ).limit(top_k)
    result = await db.execute(stmt)
    return list(result.scalars().all())


@router.get("/files", response_model=list[FileResponse])
async def recommend_files(
    file_id: Optional[int] = None,
    query: Optional[str] = None,
    top_k: int = 10,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """根据当前登录用户 ID、当前资料或搜索词返回智能推荐资料。"""
    safe_top_k = min(max(top_k, 1), 50)
    user_id = current_user.id if current_user else None
    recommended_ids = run_model_recommendation(user_id, file_id, query, safe_top_k)

    files: list[File] = []
    if recommended_ids:
        result = await db.execute(
            select(File).where(
                File.id.in_(recommended_ids),
                File.status == "approved",
            )
        )
        file_map = {file.id: file for file in result.scalars().all()}
        files = [file_map[item_id] for item_id in recommended_ids if item_id in file_map]

    if len(files) < safe_top_k:
        existing_ids = {file.id for file in files}
        fallback_files = await query_popular_files(db, safe_top_k, file_id, query)
        for file in fallback_files:
            if file.id not in existing_ids:
                files.append(file)
            if len(files) >= safe_top_k:
                break

    return await build_file_responses(db, files[:safe_top_k])
