from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, func
from pydantic import BaseModel
from typing import Optional
from app.core import get_db
from app.models import Category, User, File
from app.api.deps import get_admin_user, get_current_user

router = APIRouter()

class CategoryCreate(BaseModel):
    name: str
    icon: Optional[str] = ""
    sort_order: Optional[int] = 0

class CategoryResponse(BaseModel):
    id: int
    name: str
    icon: Optional[str] = None
    sort_order: int = 0
    
    class Config:
        from_attributes = True

@router.get("/")
async def list_categories(db: AsyncSession = Depends(get_db)):
    """获取所有启用的分类"""
    try:
        result = await db.execute(
            select(Category)
            .where(Category.is_active == True)  # noqa: E712
            .order_by(Category.sort_order, Category.id)
        )
        categories = result.scalars().all()
        return [{
            "id": c.id,
            "name": c.name,
            "icon": c.icon or "",
            "sort_order": c.sort_order
        } for c in categories]
    except Exception as e:
        print(f"获取分类列表错误: {e}")
        # 如果表不存在，返回空列表
        return []

@router.post("/", response_model=CategoryResponse)
async def create_category(
    data: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """登录用户即可创建分类（用于上传时即时新增科目）"""
    name = (data.name or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="分类名称不能为空")
    if len(name) > 30:
        raise HTTPException(status_code=400, detail="分类名称过长（最多 30 字）")

    # 检查是否已存在
    result = await db.execute(select(Category).where(Category.name == name))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="分类已存在")

    # 默认排序号 = 当前最大 sort_order + 1（确保新增的排在末尾且早于"其他资料"）
    max_sort = await db.scalar(
        select(func.coalesce(func.max(Category.sort_order), 0)).where(
            Category.sort_order < 99
        )
    )
    sort_order = data.sort_order if data.sort_order else int(max_sort or 0) + 1

    category = Category(
        name=name,
        icon="",
        sort_order=sort_order,
        is_active=True,
    )
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return {
        "id": category.id,
        "name": category.name,
        "icon": category.icon or "",
        "sort_order": category.sort_order
    }

@router.delete("/{category_id}")
async def delete_category(
    category_id: int,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员删除分类"""
    result = await db.execute(select(Category).where(Category.id == category_id))
    category = result.scalar_one_or_none()
    if not category:
        raise HTTPException(status_code=404, detail="分类不存在")
    
    # 检查是否有文件使用此分类
    file_count = await db.scalar(select(func.count(File.id)).where(File.category_id == category_id))
    if file_count > 0:
        raise HTTPException(status_code=400, detail=f"该分类下还有 {file_count} 个文件，无法删除")
    
    # 删除分类
    await db.execute(
        select(Category).where(Category.id == category_id)
    )
    await db.delete(category)
    await db.commit()
 

@router.put("/{category_id}", response_model=CategoryResponse)
async def update_category(
    category_id: int,
    data: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    admin: User = Depends(get_admin_user)
):
    """管理员更新分类"""
    result = await db.execute(select(Category).where(Category.id == category_id))
    category = result.scalar_one_or_none()
    if not category:
        raise HTTPException(status_code=404, detail="分类不存在")
    
    # 检查名称是否重复（排除自己）
    if data.name != category.name:
        existing = await db.execute(select(Category).where(Category.name == data.name))
        if existing.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="分类名称已存在")
    
    category.name = data.name
    category.icon = data.icon or ""
    category.sort_order = data.sort_order or 0
    
    await db.commit()
    await db.refresh(category)
    return {
        "id": category.id,
        "name": category.name,
        "icon": category.icon,
        "sort_order": category.sort_order
    }

@router.post("/init")
async def init_categories(db: AsyncSession = Depends(get_db)):
    """已废弃：分类不再使用默认初始化（避免覆盖科目分类）"""
    return {"message": "ignored", "count": 0}
