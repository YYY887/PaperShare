"""将七牛云存储桶中已存在的资料（PDF/Word）同步到本地数据库，并自动创建对应分类。"""
import asyncio
import os
import sys
from pathlib import Path
from urllib.parse import quote

from qiniu import BucketManager
from sqlalchemy import select

BASE_DIR = Path(__file__).resolve().parents[1]
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from app.core.database import async_session_maker, engine, init_db  # noqa: E402
from app.core.qiniu_client import qiniu_client  # noqa: E402
from app.models.category import Category  # noqa: E402
from app.models.file import File  # noqa: E402
from app.models.user import User  # noqa: E402

ALLOWED_EXTS = {".pdf", ".doc", ".docx"}
CATEGORY_ORDER = ["数学", "物理", "英语", "计算机-专业课", "马克思主义理论", "其他"]


def list_all_bucket_items() -> list[dict]:
    if qiniu_client.is_local or not qiniu_client.auth:
        raise RuntimeError("请先在 .env 中配置 STORAGE_TYPE=qiniu 及有效的七牛云密钥")

    bm = BucketManager(qiniu_client.auth)
    items: list[dict] = []
    marker = None
    while True:
        ret, eof, info = bm.list(qiniu_client.bucket, marker=marker, limit=500)
        if info.status_code != 200 or not ret:
            raise RuntimeError(f"列举七牛云存储桶失败: {info}")
        items.extend(ret.get("items", []))
        if eof:
            break
        marker = ret.get("marker")
    return items


async def sync_bucket(with_covers: bool = False):
    await init_db()
    items = list_all_bucket_items()
    domain = qiniu_client._ensure_domain()

    imported_ids: list[int] = []
    skipped = 0

    async with async_session_maker() as db:
        # 查找管理员或第一个用户作为默认上传者
        uploader = (
            await db.execute(select(User).order_by(User.is_admin.desc(), User.id.asc()).limit(1))
        ).scalar_one_or_none()
        if not uploader:
            raise RuntimeError("数据库中没有可用用户，请先初始化管理员账号")

        # 现有分类映射
        existing_cats = (await db.execute(select(Category))).scalars().all()
        cat_map: dict[str, Category] = {c.name: c for c in existing_cats}

        # 现有文件 key 集合（去重）
        existing_keys = set((await db.execute(select(File.qiniu_key))).scalars().all())

        # 先收集并创建分类
        folders_found = []
        for item in items:
            key = item.get("key", "")
            if key.startswith("缓存图/"):
                continue
            if "/" in key:
                folder = key.split("/", 1)[0].strip()
                if folder and folder not in folders_found:
                    folders_found.append(folder)

        ordered_folders = [f for f in CATEGORY_ORDER if f in folders_found] + [
            f for f in folders_found if f not in CATEGORY_ORDER
        ]
        for idx, folder in enumerate(ordered_folders, start=1):
            if folder not in cat_map:
                cat = Category(name=folder, sort_order=idx)
                db.add(cat)
                await db.flush()
                cat_map[folder] = cat

        # 导入文件记录
        for item in items:
            key = item.get("key", "")
            if not key or key.endswith("/") or key.startswith("缓存图/"):
                continue

            basename = key.rsplit("/", 1)[-1]
            stem, ext = os.path.splitext(basename)
            if ext.lower() not in ALLOWED_EXTS:
                continue

            if key in existing_keys:
                skipped += 1
                continue

            folder = key.split("/", 1)[0].strip() if "/" in key else ""
            cat_id = cat_map[folder].id if folder in cat_map else None
            encoded_key = quote(key, safe="/")

            new_file = File(
                name=stem or basename,
                description=f"{folder}学习资料" if folder else "",
                category_id=cat_id,
                qiniu_key=key,
                file_url=f"{domain}/{encoded_key}",
                file_size=int(item.get("fsize") or 0),
                file_type=item.get("mimeType") or "application/pdf",
                uploader_id=uploader.id,
                status="approved",
                reviewed_by_ai=True,
                ai_reason="从七牛云存储桶同步导入",
            )
            db.add(new_file)
            await db.flush()
            imported_ids.append(new_file.id)
            existing_keys.add(key)

        await db.commit()

    print(f"同步完成: 新增 {len(imported_ids)} 条资料, 跳过已存在 {skipped} 条, 分类共 {len(cat_map)} 个")

    if with_covers and imported_ids:
        from app.api.files import pregenerate_preview_and_cover

        sem = asyncio.Semaphore(5)

        async def _gen(fid: int):
            async with sem:
                await pregenerate_preview_and_cover(fid)

        await asyncio.gather(*(_gen(fid) for fid in imported_ids))
        print(f"封面与首页预览预生成完成: {len(imported_ids)} 条")

    await engine.dispose()


if __name__ == "__main__":
    gen_covers = "--with-covers" in sys.argv
    asyncio.run(sync_bucket(with_covers=gen_covers))
