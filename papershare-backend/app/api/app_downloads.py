from fastapi import APIRouter, Depends, HTTPException, UploadFile, File as FastAPIFile, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional
from app.core import get_db, qiniu_client
from app.models import User, AppDownload
from app.api.deps import get_admin_user
import time
import uuid

router = APIRouter()

RELEASES_PAGE_URL = "https://github.com/YYY887/PaperShare/releases"
_GITHUB_APP_CACHE: dict = {"ts": 0.0, "data": None}


@router.get("/github-releases")
async def get_github_app_releases():
    """获取 GitHub Releases 中最新的 Android APK 与 iOS IPA 下载信息（10分钟内存缓存）。"""
    now = time.time()
    if _GITHUB_APP_CACHE["data"] and now - _GITHUB_APP_CACHE["ts"] < 600:
        return _GITHUB_APP_CACHE["data"]

    android_info = {
        "version": None,
        "download_url": RELEASES_PAGE_URL,
        "release_url": RELEASES_PAGE_URL,
        "file_name": None,
        "has_direct_asset": False,
    }
    ios_info = {
        "version": None,
        "download_url": RELEASES_PAGE_URL,
        "release_url": RELEASES_PAGE_URL,
        "file_name": None,
        "has_direct_asset": False,
    }

    try:
        import httpx

        async with httpx.AsyncClient(timeout=8, follow_redirects=True) as client:
            resp = await client.get(
                "https://api.github.com/repos/YYY887/PaperShare/releases?per_page=20",
                headers={"Accept": "application/vnd.github+json"},
            )
            if resp.status_code == 200:
                for rel in resp.json():
                    assets = rel.get("assets") or []
                    for asset in assets:
                        name = str(asset.get("name") or "")
                        lower = name.lower()
                        if lower.endswith(".apk") and not android_info["has_direct_asset"]:
                            android_info = {
                                "version": rel.get("tag_name") or rel.get("name"),
                                "download_url": asset.get("browser_download_url") or RELEASES_PAGE_URL,
                                "release_url": rel.get("html_url") or RELEASES_PAGE_URL,
                                "file_name": name,
                                "has_direct_asset": True,
                            }
                        elif lower.endswith(".ipa") and not ios_info["has_direct_asset"]:
                            ios_info = {
                                "version": rel.get("tag_name") or rel.get("name"),
                                "download_url": asset.get("browser_download_url") or RELEASES_PAGE_URL,
                                "release_url": rel.get("html_url") or RELEASES_PAGE_URL,
                                "file_name": name,
                                "has_direct_asset": True,
                            }
                    if android_info["has_direct_asset"] and ios_info["has_direct_asset"]:
                        break
    except Exception:
        pass

    data = {
        "releases_url": RELEASES_PAGE_URL,
        "android": android_info,
        "ios": ios_info,
    }
    _GITHUB_APP_CACHE["ts"] = now
    _GITHUB_APP_CACHE["data"] = data
    return data


@router.get("/")
async def list_app_downloads(
    platform: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """公开接口：获取所有上架的应用下载"""
    query = select(AppDownload).where(AppDownload.is_active == True)  # noqa: E712
    if platform and platform in ("ios", "android"):
        query = query.where(AppDownload.platform == platform)
    query = query.order_by(AppDownload.sort_order, AppDownload.id.desc())
    result = await db.execute(query)
    apps = result.scalars().all()
    return [_to_dict(a) for a in apps]


@router.get("/{app_id}")
async def get_app_download(app_id: int, db: AsyncSession = Depends(get_db)):
    """获取单个应用详情"""
    result = await db.execute(select(AppDownload).where(AppDownload.id == app_id))
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="应用不存在")
    return _to_dict(app)


@router.post("/{app_id}/download-count")
async def increment_download_count(app_id: int, db: AsyncSession = Depends(get_db)):
    """记录一次下载"""
    result = await db.execute(select(AppDownload).where(AppDownload.id == app_id))
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="应用不存在")
    app.download_count = (app.download_count or 0) + 1
    await db.commit()
    return {"success": True, "download_count": app.download_count}


# ========== 管理员接口 ==========

@router.post("/")
async def create_app_download(
    name: str = Form(...),
    description: str = Form(""),
    platform: str = Form(...),
    version: str = Form(""),
    download_url: str = Form(...),
    sort_order: str = Form("0"),
    is_active: str = Form("true"),
    icon: Optional[UploadFile] = FastAPIFile(None),
    screenshots: list[UploadFile] = [],
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    """管理员创建应用下载"""
    if platform not in ("ios", "android"):
        raise HTTPException(status_code=400, detail="platform 必须是 ios 或 android")

    _sort_order = int(sort_order) if sort_order.isdigit() else 0
    _is_active = is_active.lower() not in ("false", "0", "no")

    icon_url = ""
    if icon and icon.filename:
        icon_url = await _upload_file(icon, "app-icons")

    screenshot_urls = []
    if screenshots:
        for s in screenshots:
            if s.filename:
                url = await _upload_file(s, "app-screenshots")
                screenshot_urls.append(url)

    app = AppDownload(
        name=name,
        description=description,
        platform=platform,
        version=version,
        download_url=download_url,
        icon_url=icon_url,
        screenshots=",".join(screenshot_urls),
        sort_order=_sort_order,
        is_active=_is_active,
    )
    db.add(app)
    await db.commit()
    await db.refresh(app)
    return _to_dict(app)


@router.put("/{app_id}")
async def update_app_download(
    app_id: int,
    name: str = Form(...),
    description: str = Form(""),
    platform: str = Form(...),
    version: str = Form(""),
    download_url: str = Form(""),
    sort_order: str = Form("0"),
    is_active: str = Form("true"),
    icon: Optional[UploadFile] = FastAPIFile(None),
    screenshots: list[UploadFile] = [],
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    """管理员更新应用下载"""
    result = await db.execute(select(AppDownload).where(AppDownload.id == app_id))
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="应用不存在")

    _sort_order = int(sort_order) if sort_order.isdigit() else 0
    _is_active = is_active.lower() not in ("false", "0", "no")

    app.name = name
    app.description = description
    app.platform = platform
    app.version = version
    app.download_url = download_url or app.download_url
    app.sort_order = _sort_order
    app.is_active = _is_active

    if icon and icon.filename:
        app.icon_url = await _upload_file(icon, "app-icons")

    if screenshots:
        new_urls = []
        for s in screenshots:
            if s.filename:
                url = await _upload_file(s, "app-screenshots")
                new_urls.append(url)
        if new_urls:
            existing = [u for u in (app.screenshots or "").split(",") if u]
            app.screenshots = ",".join(existing + new_urls)

    await db.commit()
    await db.refresh(app)
    return _to_dict(app)


@router.delete("/{app_id}")
async def delete_app_download(
    app_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user),
):
    """管理员删除应用"""
    result = await db.execute(select(AppDownload).where(AppDownload.id == app_id))
    app = result.scalar_one_or_none()
    if not app:
        raise HTTPException(status_code=404, detail="应用不存在")
    await db.delete(app)
    await db.commit()
    return {"success": True}


# ========== Helpers ==========

async def _upload_file(file: UploadFile, prefix: str) -> str:
    """上传文件到七牛云并返回 URL"""
    content = await file.read()
    ext = file.filename.rsplit(".", 1)[-1] if "." in file.filename else "bin"
    filename = f"{prefix}/{uuid.uuid4().hex}.{ext}"
    result = qiniu_client.upload_file(content, filename)
    if result.get("success"):
        return result["url"]
    raise HTTPException(status_code=500, detail=f"文件上传失败: {result.get('error', '')}")


def _to_dict(app: AppDownload) -> dict:
    return {
        "id": app.id,
        "name": app.name,
        "description": app.description or "",
        "platform": app.platform,
        "version": app.version or "",
        "download_url": app.download_url or "",
        "icon_url": app.icon_url or "",
        "screenshots": [u for u in (app.screenshots or "").split(",") if u],
        "download_count": app.download_count or 0,
        "is_active": app.is_active,
        "sort_order": app.sort_order or 0,
        "created_at": str(app.created_at) if app.created_at else None,
    }
