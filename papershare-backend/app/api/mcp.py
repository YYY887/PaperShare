from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
import json
import secrets

from fastapi import APIRouter, Body, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_with_ban_check
from app.core.database import get_db
from app.core.security import create_access_token, decode_token
from app.models import Category, File, User

router = APIRouter()

MCP_SERVER_INFO = {
    "name": "papershare-mcp",
    "version": "1.1.0",
}

MCP_AUTH_HOURS = 24
AUTH_CODE_TTL_MINUTES = 10

# 内存级一次性授权会话（auth_code -> 会话状态），领取后即销毁
_AUTH_SESSIONS: Dict[str, Dict[str, Any]] = {}
# 24小时授权凭证（不透明 grant_id -> 用户与过期时间）
_ACTIVE_GRANTS: Dict[str, Dict[str, Any]] = {}


def _cleanup_expired_auth_sessions() -> None:
    now = datetime.now(timezone.utc)
    expired = [
        code
        for code, info in _AUTH_SESSIONS.items()
        if info.get("expires_at") and info["expires_at"] < now
    ]
    for code in expired:
        _AUTH_SESSIONS.pop(code, None)

    expired_grants = [
        gid
        for gid, info in _ACTIVE_GRANTS.items()
        if info.get("expires_at") and info["expires_at"] < now
    ]
    for gid in expired_grants:
        _ACTIVE_GRANTS.pop(gid, None)


MCP_TOOLS: List[Dict[str, Any]] = [
    {
        "name": "request_user_auth",
        "description": "【前置必选】生成一次性 24 小时授权链接（/mcp-auth?code=...）。所有 PaperShare 查询或个人操作均须在用户完成授权后进行。",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "check_auth_status",
        "description": "【前置必选】检查一次性授权码是否已由用户在浏览器确认；若已确认，将一次性返回有效期 24 小时的 mcp_token。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "code": {
                    "type": "string",
                    "description": "request_user_auth 返回的授权码（如 PS-XXXXXX）",
                }
            },
            "required": ["code"],
        },
    },
    {
        "name": "search_materials",
        "description": "按关键词和学科分类检索 PaperShare 中已审核通过的校园学习资料（需先完成 24 小时授权）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "mcp_token": {
                    "type": "string",
                    "description": "通过 check_auth_status 获得的 24 小时授权凭证",
                },
                "keyword": {
                    "type": "string",
                    "description": "搜索关键词（课程名、试卷、知识点等），留空则返回最新资料",
                },
                "category_id": {
                    "type": "integer",
                    "description": "可选的学科分类 ID（可先调用 list_categories 获取）",
                },
                "limit": {
                    "type": "integer",
                    "description": "返回数量上限，范围 1-20，默认 10",
                    "default": 10,
                },
            },
            "required": ["mcp_token"],
        },
    },
    {
        "name": "get_material_detail",
        "description": "根据资料 ID 获取单份已审核资料的完整元数据、所属分类、文件大小、预览图链接与详情页地址（需先完成 24 小时授权）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "mcp_token": {
                    "type": "string",
                    "description": "通过 check_auth_status 获得的 24 小时授权凭证",
                },
                "file_id": {
                    "type": "integer",
                    "description": "资料 ID",
                },
            },
            "required": ["mcp_token", "file_id"],
        },
    },
    {
        "name": "list_categories",
        "description": "获取 PaperShare 所有启用的学科分类及其已审核资料数量（需先完成 24 小时授权）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "mcp_token": {
                    "type": "string",
                    "description": "通过 check_auth_status 获得的 24 小时授权凭证",
                },
            },
            "required": ["mcp_token"],
        },
    },
    {
        "name": "get_platform_stats",
        "description": "获取 PaperShare 平台公开资料总量、累计下载量与热门/最新资料概览（需先完成 24 小时授权）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "mcp_token": {
                    "type": "string",
                    "description": "通过 check_auth_status 获得的 24 小时授权凭证",
                },
            },
            "required": ["mcp_token"],
        },
    },
    {
        "name": "get_my_profile",
        "description": "凭 24 小时一次性授权凭证查询用户当前积分、今日剩余上传额度及最近上传记录。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "mcp_token": {
                    "type": "string",
                    "description": "通过 check_auth_status 获得的 24 小时授权凭证",
                }
            },
            "required": ["mcp_token"],
        },
    },
    {
        "name": "download_material",
        "description": "凭 24 小时授权凭证获取指定资料的签名下载直链（复用站内积分/限免开关与 5 分钟 5 次限流规则）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "mcp_token": {
                    "type": "string",
                    "description": "通过 check_auth_status 获得的 24 小时授权凭证",
                },
                "file_id": {
                    "type": "integer",
                    "description": "要下载的资料 ID",
                },
            },
            "required": ["mcp_token", "file_id"],
        },
    },
]


def _jsonrpc_ok(req_id: Any, result: Any) -> Dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "result": result}


def _jsonrpc_error(req_id: Any, code: int, message: str) -> Dict[str, Any]:
    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": code, "message": message},
    }


def _format_size(size_bytes: Optional[int]) -> str:
    size = float(size_bytes or 0)
    for unit in ("B", "KB", "MB", "GB"):
        if size < 1024 or unit == "GB":
            return f"{size:.1f} {unit}" if unit != "B" else f"{int(size)} B"
        size /= 1024
    return f"{int(size_bytes or 0)} B"


def _serialize_material(
    item: File, category_name: Optional[str], base_url: str
) -> Dict[str, Any]:
    origin = base_url.rstrip("/")
    return {
        "id": item.id,
        "name": item.name,
        "description": item.description or "",
        "category": category_name or "未分类",
        "category_id": item.category_id,
        "file_size": item.file_size or 0,
        "file_size_text": _format_size(item.file_size),
        "download_count": item.download_count or 0,
        "like_count": item.like_count or 0,
        "created_at": item.created_at.isoformat() if item.created_at else None,
        "detail_url": f"{origin}/file/{item.id}",
        "cover_url": f"{origin}/api/files/{item.id}/cover",
    }


def _verify_mcp_grant(args: Dict[str, Any]) -> int:
    """所有业务工具执行前均需校验 24 小时一次性授权凭证"""
    grant_token = str(args.get("mcp_token") or "").strip()
    if not grant_token:
        raise ValueError("未授权：请先调用 request_user_auth 生成授权链接，待用户在浏览器确认后通过 check_auth_status 获取 24 小时凭证")

    grant = _ACTIVE_GRANTS.get(grant_token)
    if grant and grant.get("expires_at") and grant["expires_at"] >= datetime.now(timezone.utc):
        return int(grant["user_id"])

    payload = decode_token(grant_token)
    if payload and payload.get("scope") == "mcp":
        try:
            return int(payload.get("sub"))
        except (TypeError, ValueError):
            pass

    raise ValueError("授权凭证无效或已超过 24 小时有效期，请重新调用 request_user_auth 发起授权")


async def _exec_tool(
    name: str, args: Dict[str, Any], db: AsyncSession, base_url: str
) -> Dict[str, Any]:
    _cleanup_expired_auth_sessions()

    authed_user_id: Optional[int] = None
    if name not in ("request_user_auth", "check_auth_status"):
        authed_user_id = _verify_mcp_grant(args)

    if name == "list_categories":
        stmt = (
            select(Category, func.count(File.id))
            .outerjoin(
                File,
                (File.category_id == Category.id) & (File.status == "approved"),
            )
            .where(Category.is_active == True)
            .group_by(Category.id)
            .order_by(Category.sort_order.asc(), Category.id.asc())
        )
        rows = (await db.execute(stmt)).all()
        categories = [
            {
                "id": cat.id,
                "name": cat.name,
                "file_count": int(cnt or 0),
            }
            for cat, cnt in rows
        ]
        return {"categories": categories, "total": len(categories)}

    if name == "search_materials":
        keyword = str(args.get("keyword") or "").strip()
        category_id = args.get("category_id")
        try:
            limit = max(1, min(20, int(args.get("limit") or 10)))
        except (TypeError, ValueError):
            limit = 10

        stmt = (
            select(File, Category.name)
            .outerjoin(Category, File.category_id == Category.id)
            .where(File.status == "approved")
        )
        if keyword:
            like_kw = f"%{keyword}%"
            stmt = stmt.where(
                or_(File.name.ilike(like_kw), File.description.ilike(like_kw))
            )
        if category_id is not None:
            try:
                stmt = stmt.where(File.category_id == int(category_id))
            except (TypeError, ValueError):
                pass

        stmt = stmt.order_by(File.download_count.desc(), File.id.desc()).limit(limit)
        rows = (await db.execute(stmt)).all()
        items = [
            _serialize_material(f, cat_name, base_url) for f, cat_name in rows
        ]
        return {"items": items, "count": len(items), "keyword": keyword}

    if name == "get_material_detail":
        try:
            file_id = int(args["file_id"])
        except (KeyError, TypeError, ValueError):
            raise ValueError("缺少或无效的 file_id 参数")

        stmt = (
            select(File, Category.name)
            .outerjoin(Category, File.category_id == Category.id)
            .where(File.id == file_id, File.status == "approved")
        )
        row = (await db.execute(stmt)).first()
        if not row:
            raise ValueError(f"未找到 ID 为 {file_id} 的已审核资料")
        f, cat_name = row
        return _serialize_material(f, cat_name, base_url)

    if name == "get_platform_stats":
        total_files = await db.scalar(
            select(func.count(File.id)).where(File.status == "approved")
        )
        total_downloads = await db.scalar(
            select(func.coalesce(func.sum(File.download_count), 0)).where(
                File.status == "approved"
            )
        )
        top_stmt = (
            select(File, Category.name)
            .outerjoin(Category, File.category_id == Category.id)
            .where(File.status == "approved")
            .order_by(File.download_count.desc(), File.id.desc())
            .limit(5)
        )
        top_rows = (await db.execute(top_stmt)).all()
        return {
            "total_approved_files": int(total_files or 0),
            "total_downloads": int(total_downloads or 0),
            "top_materials": [
                _serialize_material(f, cat_name, base_url)
                for f, cat_name in top_rows
            ],
        }

    if name == "request_user_auth":
        code = f"PS-{secrets.token_hex(3).upper()}"
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=AUTH_CODE_TTL_MINUTES)
        _AUTH_SESSIONS[code] = {
            "status": "pending",
            "expires_at": expires_at,
            "mcp_token": None,
            "token_expires_at": None,
            "username": None,
        }
        origin = base_url.rstrip("/")
        return {
            "code": code,
            "auth_url": f"{origin}/mcp-auth?code={code}",
            "token_ttl_hours": MCP_AUTH_HOURS,
            "code_expires_in_minutes": AUTH_CODE_TTL_MINUTES,
            "instruction": "请将 auth_url 发送给用户在浏览器打开并点击确认授权（有效期 24 小时），随后调用 check_auth_status(code) 领取一次性 Token。",
        }

    if name == "check_auth_status":
        code = str(args.get("code") or "").strip().upper()
        if not code or code not in _AUTH_SESSIONS:
            return {"authorized": False, "status": "expired_or_invalid"}
        session = _AUTH_SESSIONS[code]
        if session["status"] != "approved":
            return {"authorized": False, "status": session["status"]}
        # 一次性领取，领取后立即移除该授权码
        _AUTH_SESSIONS.pop(code, None)
        return {
            "authorized": True,
            "status": "approved",
            "mcp_token": session["mcp_token"],
            "expires_in_hours": MCP_AUTH_HOURS,
            "expires_at": session["token_expires_at"],
            "username": session["username"],
        }

    if name == "get_my_profile":
        user = await db.scalar(select(User).where(User.id == authed_user_id))
        if not user or not user.is_active:
            raise ValueError("用户不存在或已停用")

        today_start = datetime.combine(date.today(), datetime.min.time())
        today_used = await db.scalar(
            select(func.count(File.id)).where(
                File.uploader_id == user.id,
                File.created_at >= today_start,
            )
        )
        recent_rows = (
            await db.execute(
                select(File)
                .where(File.uploader_id == user.id)
                .order_by(File.id.desc())
                .limit(5)
            )
        ).scalars().all()
        return {
            "username": user.username,
            "points": user.points or 0,
            "daily_upload_used": int(today_used or 0),
            "daily_upload_limit": 5,
            "daily_upload_remaining": max(0, 5 - int(today_used or 0)),
            "recent_uploads": [
                {
                    "id": f.id,
                    "name": f.name,
                    "status": f.status,
                    "download_count": f.download_count or 0,
                }
                for f in recent_rows
            ],
        }

    if name == "download_material":
        try:
            file_id = int(args["file_id"])
        except (KeyError, TypeError, ValueError):
            raise ValueError("缺少或无效的 file_id 参数")

        user = await db.scalar(select(User).where(User.id == authed_user_id))
        if not user or not user.is_active:
            raise ValueError("用户不存在或已停用")

        from app.api.files import download_file

        try:
            res = await download_file(file_id=file_id, db=db, current_user=user)
        except HTTPException as exc:
            raise ValueError(str(exc.detail))

        dl_url = str(res.get("download_url") or "")
        if dl_url.startswith("/"):
            dl_url = f"{base_url.rstrip('/')}{dl_url}"

        return {
            "file_id": file_id,
            "download_url": dl_url,
            "remaining_points": res.get("remaining_points"),
            "is_new_download": res.get("is_new_download"),
        }

    raise ValueError(f"未知工具: {name}")


@router.get("/auth/session/{code}")
async def get_auth_session_status(code: str):
    """前端授权页查询一次性授权码是否有效"""
    _cleanup_expired_auth_sessions()
    clean_code = code.strip().upper()
    session = _AUTH_SESSIONS.get(clean_code)
    if not session:
        return {"valid": False, "status": "expired"}
    return {
        "valid": True,
        "status": session["status"],
        "expires_in_hours": MCP_AUTH_HOURS,
    }


@router.post("/auth/approve")
async def approve_mcp_auth(
    payload: Optional[Dict[str, Any]] = Body(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user_with_ban_check),
):
    """用户确认 24 小时一次性 MCP 授权（必须携带有效的 AI 会话 code）"""
    _cleanup_expired_auth_sessions()
    body = payload or {}
    code = str(body.get("code") or "").strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="缺少授权会话编号，请通过 AI 客户端生成专用授权链接访问")

    session = _AUTH_SESSIONS.get(code)
    if not session:
        raise HTTPException(status_code=400, detail="授权链接已过期或无效，请让 AI 重新生成")
    if session.get("status") == "approved":
        raise HTTPException(status_code=400, detail="该授权链接已确认过，请勿重复使用")

    expires_delta = timedelta(hours=MCP_AUTH_HOURS)
    expires_at_dt = datetime.now(timezone.utc) + expires_delta
    expires_at = expires_at_dt.isoformat()
    grant_id = f"psg_{secrets.token_urlsafe(24)}"
    _ACTIVE_GRANTS[grant_id] = {
        "user_id": current_user.id,
        "username": current_user.username,
        "expires_at": expires_at_dt,
    }

    session["status"] = "approved"
    session["mcp_token"] = grant_id
    session["token_expires_at"] = expires_at
    session["username"] = current_user.username

    return {
        "approved": True,
        "code": code,
        "expires_in_hours": MCP_AUTH_HOURS,
        "expires_at": expires_at,
        "username": current_user.username,
    }


@router.get("")
@router.get("/")
async def mcp_info(request: Request):
    """MCP 服务信息与快速接入配置"""
    base_url = str(request.base_url).rstrip("/")
    endpoint = f"{base_url}/mcp"
    return {
        "name": MCP_SERVER_INFO["name"],
        "version": MCP_SERVER_INFO["version"],
        "transport": "streamable-http",
        "endpoint": endpoint,
        "auth_url": f"{base_url}/mcp-auth",
        "auth_ttl_hours": MCP_AUTH_HOURS,
        "tools": [t["name"] for t in MCP_TOOLS],
        "client_config": {
            "mcpServers": {
                "papershare": {
                    "type": "http",
                    "url": endpoint,
                }
            }
        },
    }


@router.post("")
@router.post("/")
async def mcp_rpc(request: Request, db: AsyncSession = Depends(get_db)):
    """Streamable HTTP MCP JSON-RPC 2.0 端点"""
    try:
        payload = await request.json()
    except Exception:
        return JSONResponse(
            status_code=400,
            content=_jsonrpc_error(None, -32700, "Parse error: invalid JSON"),
        )

    req_id = payload.get("id")
    method = payload.get("method")
    params = payload.get("params") or {}
    base_url = str(request.base_url).rstrip("/")

    if method == "notifications/initialized":
        return JSONResponse(status_code=202, content={})

    if method == "ping":
        return _jsonrpc_ok(req_id, {})

    if method == "initialize":
        client_ver = params.get("protocolVersion") or "2024-11-05"
        return _jsonrpc_ok(
            req_id,
            {
                "protocolVersion": client_ver,
                "capabilities": {"tools": {}},
                "serverInfo": MCP_SERVER_INFO,
            },
        )

    if method == "tools/list":
        return _jsonrpc_ok(req_id, {"tools": MCP_TOOLS})

    if method == "tools/call":
        tool_name = params.get("name")
        tool_args = params.get("arguments") or {}
        if not tool_name:
            return _jsonrpc_error(req_id, -32602, "Missing tool name")
        try:
            result = await _exec_tool(tool_name, tool_args, db, base_url)
            return _jsonrpc_ok(
                req_id,
                {
                    "content": [
                        {
                            "type": "text",
                            "text": json.dumps(result, ensure_ascii=False, indent=2),
                        }
                    ],
                    "isError": False,
                },
            )
        except ValueError as ve:
            return _jsonrpc_ok(
                req_id,
                {
                    "content": [{"type": "text", "text": str(ve)}],
                    "isError": True,
                },
            )
        except Exception as exc:
            return _jsonrpc_ok(
                req_id,
                {
                    "content": [{"type": "text", "text": f"工具执行异常: {exc}"}],
                    "isError": True,
                },
            )

    return _jsonrpc_error(req_id, -32601, f"Method not found: {method}")
