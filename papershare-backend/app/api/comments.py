from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from pydantic import BaseModel
from typing import Optional
from app.core import get_db
from app.models import Comment, Like, File, User
from app.api.deps import get_current_user
from .comment_reviewer import review_comment

router = APIRouter()

class CommentCreate(BaseModel):
    content: str
    is_report: bool = False  # 是否举报文件不符实
    parent_id: Optional[int] = None  # 回复的评论ID
    reply_to_user_id: Optional[int] = None  # 回复的用户ID

class CommentResponse(BaseModel):
    id: int
    file_id: int
    user_id: int
    username: str
    avatar: Optional[str]
    content: str
    is_report: bool
    created_at: str
    
    class Config:
        from_attributes = True

@router.post("/{file_id}/comments")
async def create_comment(
    file_id: int,
    data: CommentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """发表评论"""
    # 检查文件是否存在
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    
    if file.status != "approved":
        raise HTTPException(status_code=400, detail="该文件暂不可评论")
    
    # AI审核评论
    is_flagged = False
    flag_reason = None
    should_flag_file = False
    
    review_result = await review_comment(data.content, data.is_report)
    if review_result:
        is_flagged = review_result.get("is_inappropriate", False)
        flag_reason = review_result.get("reason", "")
        should_flag_file = review_result.get("should_flag_file", False)
    
    # 如果评论不当，拒绝发表
    if is_flagged and not data.is_report:
        raise HTTPException(status_code=400, detail=f"评论包含不当内容: {flag_reason}")
    
    # 创建评论
    comment = Comment(
        file_id=file_id,
        user_id=current_user.id,
        content=data.content,
        parent_id=data.parent_id,
        reply_to_user_id=data.reply_to_user_id,
        is_flagged=is_flagged,
        flag_reason=flag_reason,
        is_report=data.is_report
    )
    db.add(comment)
    
    # 更新文件评论数
    file.comment_count = (file.comment_count or 0) + 1
    
    # 如果是举报或AI判断需要下架，将文件设为待审核
    if data.is_report or should_flag_file:
        file.status = "pending"
        file.reject_reason = f"用户举报/评论触发审核: {data.content[:100]}"
    
    await db.commit()
    await db.refresh(comment)
    
    return {
        "success": True,
        "comment": {
            "id": comment.id,
            "content": comment.content,
            "is_report": comment.is_report,
            "created_at": comment.created_at.isoformat() if comment.created_at else None
        },
        "file_flagged": data.is_report or should_flag_file
    }

@router.get("/{file_id}/comments")
async def get_comments(
    file_id: int,
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db)
):
    """获取文件评论列表（包含回复）"""
    from sqlalchemy.orm import aliased
    
    ReplyToUser = aliased(User)
    
    # 获取所有评论
    result = await db.execute(
        select(Comment, User)
        .join(User, Comment.user_id == User.id)
        .where(Comment.file_id == file_id)
        .order_by(Comment.created_at.asc())
        .offset(skip)
        .limit(limit)
    )
    rows = result.all()
    
    # 获取所有被回复用户的信息
    reply_user_ids = [c.reply_to_user_id for c, u in rows if c.reply_to_user_id]
    reply_users = {}
    if reply_user_ids:
        reply_result = await db.execute(select(User).where(User.id.in_(reply_user_ids)))
        for u in reply_result.scalars().all():
            reply_users[u.id] = u.username
    
    # 构建评论树
    comments_map = {}
    root_comments = []
    
    for comment, user in rows:
        comment_data = {
            "id": comment.id,
            "file_id": comment.file_id,
            "user_id": comment.user_id,
            "username": user.username,
            "avatar": user.avatar,
            "content": comment.content,
            "is_report": comment.is_report,
            "parent_id": comment.parent_id,
            "reply_to_user_id": comment.reply_to_user_id,
            "reply_to_username": reply_users.get(comment.reply_to_user_id) if comment.reply_to_user_id else None,
            "created_at": comment.created_at.isoformat() if comment.created_at else None,
            "replies": []
        }
        comments_map[comment.id] = comment_data
        
        if comment.parent_id is None:
            root_comments.append(comment_data)
        else:
            parent = comments_map.get(comment.parent_id)
            if parent:
                parent["replies"].append(comment_data)
    
    # 按时间倒序排列根评论
    root_comments.reverse()
    
    # 从File表获取真实评论数，或使用根评论数
    file_result = await db.execute(select(File).where(File.id == file_id))
    file = file_result.scalar_one_or_none()
    total = file.comment_count if file else len(root_comments)
    
    return {"comments": root_comments, "total": total}

class CommentUpdate(BaseModel):
    content: str

@router.put("/{file_id}/comments/{comment_id}")
async def update_comment(
    file_id: int,
    comment_id: int,
    data: CommentUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """编辑评论（仅自己）"""
    result = await db.execute(
        select(Comment).where(and_(Comment.id == comment_id, Comment.file_id == file_id))
    )
    comment = result.scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=404, detail="评论不存在")
    
    if comment.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="只能编辑自己的评论")
    
    # AI审核新内容
    review_result = await review_comment(data.content, comment.is_report)
    if review_result and review_result.get("is_inappropriate") and not comment.is_report:
        raise HTTPException(status_code=400, detail=f"评论包含不当内容: {review_result.get('reason', '')}")
    
    comment.content = data.content
    await db.commit()
    
    return {"success": True, "content": comment.content}

@router.delete("/{file_id}/comments/{comment_id}")
async def delete_comment(
    file_id: int,
    comment_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """删除评论（仅自己或管理员）"""
    result = await db.execute(
        select(Comment).where(and_(Comment.id == comment_id, Comment.file_id == file_id))
    )
    comment = result.scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=404, detail="评论不存在")
    
    if comment.user_id != current_user.id and not current_user.is_admin:
        raise HTTPException(status_code=403, detail="无权删除此评论")
    
    # 计算要删除的评论数（包括回复）
    delete_count = 1
    
    # 如果是根评论，同时删除其所有回复
    if comment.parent_id is None:
        replies_result = await db.execute(
            select(Comment).where(Comment.parent_id == comment_id)
        )
        replies = replies_result.scalars().all()
        delete_count += len(replies)
        for reply in replies:
            await db.delete(reply)
    
    # 更新文件评论数
    file_result = await db.execute(select(File).where(File.id == file_id))
    file = file_result.scalar_one_or_none()
    if file:
        file.comment_count = max(0, (file.comment_count or 0) - delete_count)
    
    await db.delete(comment)
    await db.commit()
    
    return {"success": True}

# 点赞相关
@router.post("/{file_id}/like")
async def like_file(
    file_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """点赞文件"""
    # 检查文件是否存在
    result = await db.execute(select(File).where(File.id == file_id))
    file = result.scalar_one_or_none()
    if not file:
        raise HTTPException(status_code=404, detail="文件不存在")
    
    # 检查是否已点赞
    like_result = await db.execute(
        select(Like).where(and_(Like.file_id == file_id, Like.user_id == current_user.id))
    )
    existing_like = like_result.scalar_one_or_none()
    
    if existing_like:
        # 取消点赞
        await db.delete(existing_like)
        file.like_count = max(0, (file.like_count or 0) - 1)
        await db.commit()
        return {"success": True, "liked": False, "like_count": file.like_count}
    else:
        # 添加点赞
        like = Like(file_id=file_id, user_id=current_user.id)
        db.add(like)
        file.like_count = (file.like_count or 0) + 1
        await db.commit()
        return {"success": True, "liked": True, "like_count": file.like_count}

@router.get("/{file_id}/like")
async def get_like_status(
    file_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """获取点赞状态"""
    result = await db.execute(
        select(Like).where(and_(Like.file_id == file_id, Like.user_id == current_user.id))
    )
    existing_like = result.scalar_one_or_none()
    
    file_result = await db.execute(select(File).where(File.id == file_id))
    file = file_result.scalar_one_or_none()
    
    return {
        "liked": existing_like is not None,
        "like_count": file.like_count if file else 0
    }
