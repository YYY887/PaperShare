import asyncio
import json
import re
import uuid
from datetime import datetime
from html import escape
from pathlib import Path
from typing import Any

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from sqlalchemy import desc, select

from app.api.deps import get_current_user_with_ban_check
from app.core import decode_token
from app.core.config import settings
from app.core.database import async_session
from app.core.email import send_email
from app.models import ChatMessage as DBChatMessage
from app.models import User

router = APIRouter()

MAX_MESSAGES = 120
MAX_IMAGE_SIZE = 5 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/gif", "image/webp"}
ASSETS_DIR = Path(__file__).resolve().parents[2] / "static" / "assets" / "chat"
FORBIDDEN_WORDS = {
    "傻逼", "傻屄", "煞笔", "蠢货", "智障", "脑残", "废物", "垃圾",
    "妈的", "他妈", "你妈", "草你", "操你", "去死", "滚蛋",
    "fuck", "shit", "bitch", "asshole",
}

connections: dict[int, dict[str, Any]] = {}


def user_payload(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "username": user.username,
        "avatar": user.avatar,
        "is_admin": user.is_admin,
    }


def assistant_payload() -> dict[str, Any]:
    return {
        "id": 0,
        "username": "AI 小助手",
        "avatar": "",
        "is_admin": False,
        "assistant": True,
    }


def normalize_text(value: str) -> str:
    return re.sub(r"[\s\W_]+", "", value.lower(), flags=re.UNICODE)


def find_forbidden_word(content: str) -> str | None:
    compact = normalize_text(content)
    return next((word for word in FORBIDDEN_WORDS if normalize_text(word) in compact), None)


def quote_payload(message: dict[str, Any] | None) -> dict[str, Any] | None:
    if not message:
        return None

    content = "[图片]" if message.get("content_type") == "image" else str(message.get("content", ""))
    return {
        "id": message["id"],
        "user": message["user"],
        "content": content[:120],
        "content_type": message.get("content_type", "text"),
        "created_at": message.get("created_at"),
    }


def make_message(
    user: dict[str, Any],
    content: str,
    content_type: str = "text",
    reply_to: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "id": uuid.uuid4().hex,
        "user": user,
        "content": content,
        "content_type": content_type,
        "reply_to": reply_to,
        "created_at": datetime.utcnow().isoformat(),
    }


def serialize_message(row: DBChatMessage) -> dict[str, Any]:
    reply_to = None
    if row.reply_snapshot:
        try:
            reply_to = json.loads(row.reply_snapshot)
        except json.JSONDecodeError:
            reply_to = None

    return {
        "id": row.public_id,
        "user": {
            "id": row.user_id or 0,
            "username": row.username,
            "avatar": row.avatar,
            "assistant": row.is_assistant,
        },
        "content": row.content,
        "content_type": row.content_type,
        "reply_to": reply_to,
        "created_at": row.created_at.isoformat() if row.created_at else datetime.utcnow().isoformat(),
    }


async def load_recent_messages(limit: int = MAX_MESSAGES) -> list[dict[str, Any]]:
    async with async_session() as db:
        result = await db.execute(
            select(DBChatMessage).order_by(desc(DBChatMessage.id)).limit(limit)
        )
        rows = list(reversed(result.scalars().all()))
    return [serialize_message(row) for row in rows]


async def find_message(message_id: str | None) -> dict[str, Any] | None:
    if not message_id:
        return None

    async with async_session() as db:
        result = await db.execute(
            select(DBChatMessage).where(DBChatMessage.public_id == message_id)
        )
        row = result.scalar_one_or_none()
    return serialize_message(row) if row else None


async def save_message(message: dict[str, Any]) -> None:
    user = message["user"]
    reply_to = message.get("reply_to")
    async with async_session() as db:
        db.add(DBChatMessage(
            public_id=message["id"],
            user_id=None if user.get("assistant") else user.get("id"),
            username=user.get("username") or "匿名用户",
            avatar=user.get("avatar") or "",
            is_assistant=bool(user.get("assistant")),
            content=message["content"],
            content_type=message.get("content_type", "text"),
            reply_to_public_id=reply_to.get("id") if reply_to else None,
            reply_snapshot=json.dumps(reply_to, ensure_ascii=False) if reply_to else None,
        ))
        await db.commit()


async def authenticate_chat_user(token: str | None) -> tuple[User | None, str | None]:
    if not token:
        return None, "缺少 token"

    payload = decode_token(token)
    if not payload:
        return None, "token 解码失败或已过期"

    user_id = payload.get("sub")
    if not user_id:
        return None, "token 缺少用户 ID"

    try:
        user_id_int = int(user_id)
    except (TypeError, ValueError):
        return None, f"非法用户 ID: {user_id}"

    async with async_session() as db:
        result = await db.execute(select(User).where(User.id == user_id_int))
        user = result.scalar_one_or_none()
        if not user:
            return None, f"用户不存在: {user_id_int}"
        if not user.is_active:
            return None, f"用户已禁用: {user_id_int}"
        return user, None


async def get_user_from_token(token: str | None) -> User | None:
    user, _ = await authenticate_chat_user(token)
    return user


def online_users() -> list[dict[str, Any]]:
    return [item["user"] for item in connections.values()]


async def send_json(websocket: WebSocket, payload: dict[str, Any]) -> None:
    await websocket.send_text(json.dumps(payload, ensure_ascii=False))


async def broadcast(payload: dict[str, Any]) -> None:
    stale: list[int] = []

    for user_id, item in connections.items():
        try:
            await send_json(item["socket"], payload)
        except Exception:
            stale.append(user_id)

    for user_id in stale:
        connections.pop(user_id, None)


async def publish_message(message: dict[str, Any]) -> None:
    await save_message(message)
    await broadcast({"type": "message", "message": message})


async def notify_reply_if_offline(sender: User, original: dict[str, Any] | None, content: str) -> None:
    if not original:
        return

    target = original.get("user") or {}
    target_id = target.get("id")
    if not target_id or target_id == sender.id or target.get("assistant") or target_id in connections:
        return

    async with async_session() as db:
        result = await db.execute(select(User).where(User.id == int(target_id)))
        target_user = result.scalar_one_or_none()

    if not target_user or not target_user.email:
        return

    quoted = "[图片]" if original.get("content_type") == "image" else str(original.get("content", ""))
    html = f"""
<!DOCTYPE html>
<html lang="zh-CN">
<body style="margin:0;padding:0;background:#f5f5f5;font-family:'Microsoft YaHei',Arial,sans-serif;">
  <div style="max-width:560px;margin:32px auto;background:#fff;border:1px solid #e5e5e5;border-radius:12px;overflow:hidden;">
    <div style="padding:24px 28px;border-bottom:1px solid #eeeeee;">
      <div style="font-size:18px;font-weight:700;color:#111;">PaperShare 聊天提醒</div>
      <div style="margin-top:6px;font-size:13px;color:#666;">有人在聊天室引用了你的消息</div>
    </div>
    <div style="padding:28px;">
      <p style="margin:0 0 18px;color:#333;font-size:15px;line-height:1.7;">{escape(sender.username)} 回复了你：</p>
      <div style="padding:14px 16px;background:#f7f7f7;border-left:3px solid #111;border-radius:8px;color:#555;font-size:13px;line-height:1.6;">{escape(quoted[:180])}</div>
      <div style="margin-top:16px;padding:14px 16px;border:1px solid #e8e8e8;border-radius:8px;color:#222;font-size:14px;line-height:1.7;">{escape(content[:300])}</div>
      <p style="margin:22px 0 0;color:#888;font-size:12px;">登录 PaperShare 后可在聊天室查看完整对话。</p>
    </div>
  </div>
</body>
</html>
"""
    await send_email(target_user.email, "PaperShare 聊天消息提醒", html, "PaperShare")


async def broadcast_presence() -> None:
    await broadcast({
        "type": "presence",
        "online_count": len(connections),
        "users": online_users(),
    })


async def ask_assistant(question: str, username: str) -> str:
    if not settings.AI_API_KEY:
        return "AI 服务还没有配置，请联系管理员设置 API Key。"

    recent_messages = await load_recent_messages(12)
    recent = [
        f"{item['user']['username']}: {item['content']}"
        for item in recent_messages
        if item.get("content_type") == "text"
    ]

    prompt = (
        "你是 PaperShare 学习资料共享平台的聊天室小助手。"
        "请用简洁、友好的中文回答，优先帮助用户找资料、上传资料、组队匹配、积分规则和学习问题。"
        "不要编造平台不存在的功能；不确定时建议用户查看首页、个人中心或联系管理员。"
    )

    async with httpx.AsyncClient(timeout=45.0) as client:
        response = await client.post(
            settings.AI_CHAT_COMPLETIONS_URL,
            headers={
                "Authorization": f"Bearer {settings.AI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": settings.AI_MODEL,
                "messages": [
                    {"role": "system", "content": prompt},
                    {
                        "role": "user",
                        "content": (
                            f"最近聊天：\n{chr(10).join(recent)}\n\n"
                            f"{username} 问：{question}"
                        ),
                    },
                ],
                "temperature": 0.4,
                "max_tokens": 700,
            },
        )

    if response.status_code != 200:
        return "AI 服务暂时不可用，请稍后再试。"

    data = response.json()
    return data["choices"][0]["message"]["content"].strip()


@router.get("/history")
async def chat_history(current_user: User = Depends(get_current_user_with_ban_check)):
    return {
        "messages": await load_recent_messages(),
        "online_count": len(connections),
        "users": online_users(),
        "me": user_payload(current_user),
    }


@router.post("/images")
async def upload_chat_image(
    image: UploadFile = File(...),
    current_user: User = Depends(get_current_user_with_ban_check),
):
    if image.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="只支持 jpg、png、gif、webp 图片")

    data = await image.read()
    if len(data) > MAX_IMAGE_SIZE:
        raise HTTPException(status_code=400, detail="图片不能超过 5MB")

    suffix = Path(image.filename or "").suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".gif", ".webp"}:
        suffix = ".jpg"

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{current_user.id}-{uuid.uuid4().hex}{suffix}"
    target = ASSETS_DIR / filename
    target.write_bytes(data)

    return {"url": f"/uploads/chat/{filename}"}


@router.websocket("/ws")
async def chat_ws(websocket: WebSocket):
    user, auth_error = await authenticate_chat_user(websocket.query_params.get("token"))
    if not user:
        reason = auth_error or "认证失败"
        print(f"聊天室 WebSocket 拒绝：{reason}")
        await websocket.accept()
        await send_json(websocket, {"type": "error", "error": reason})
        await websocket.close(code=4401, reason=reason)
        return

    await websocket.accept()
    profile = user_payload(user)
    connections[user.id] = {"socket": websocket, "user": profile}

    try:
        await send_json(websocket, {
            "type": "init",
            "messages": await load_recent_messages(),
            "online_count": len(connections),
            "users": online_users(),
        })
        await broadcast_presence()
    except WebSocketDisconnect:
        connections.pop(user.id, None)
        return

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                continue

            content = str(data.get("content", "")).strip()
            content_type = data.get("content_type", "text")
            mention_assistant = content_type == "text" and content.lstrip().startswith("@小助手")
            original = await find_message(data.get("reply_to_id"))
            reply_to = quote_payload(original)

            if content_type not in {"text", "image"} or not content:
                continue
            if content_type == "text" and len(content) > 1000:
                content = content[:1000]

            forbidden = find_forbidden_word(content) if content_type == "text" else None
            if forbidden:
                await send_json(websocket, {
                    "type": "error",
                    "error": "消息包含不合适的用语，请调整后再发送。",
                })
                continue

            sent_message = make_message(profile, content, content_type, reply_to)
            await publish_message(sent_message)

            if original:
                asyncio.create_task(notify_reply_if_offline(user, original, content))

            if mention_assistant:
                question = content.lstrip()[4:].strip() or "你好"

                async def reply() -> None:
                    answer = await ask_assistant(question, user.username)
                    await publish_message(make_message(assistant_payload(), answer, "text", quote_payload(sent_message)))

                asyncio.create_task(reply())
    except WebSocketDisconnect:
        pass
    finally:
        if connections.get(user.id, {}).get("socket") is websocket:
            connections.pop(user.id, None)
        await broadcast_presence()
