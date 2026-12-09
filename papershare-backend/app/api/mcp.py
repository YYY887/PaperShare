from typing import Any, Dict, List, Optional
import json

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models import Category, File

router = APIRouter()

MCP_SERVER_INFO = {
    "name": "papershare-mcp",
    "version": "1.0.0",
}

MCP_TOOLS: List[Dict[str, Any]] = [
    {
        "name": "search_materials",
        "description": "按关键词和学科分类检索 PaperShare 中已审核通过的校园学习资料，返回资料名称、简介、分类、下载/点赞数及详情页链接。",
        "inputSchema": {
            "type": "object",
            "properties": {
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
        },
    },
    {
        "name": "get_material_detail",
        "description": "根据资料 ID 获取单份已审核资料的完整元数据、所属分类、文件大小、预览图链接与详情页地址。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "file_id": {
                    "type": "integer",
                    "description": "资料 ID",
                }
            },
            "required": ["file_id"],
        },
    },
    {
        "name": "list_categories",
        "description": "获取 PaperShare 所有启用的学科分类及其已审核资料数量。",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "get_platform_stats",
        "description": "获取 PaperShare 平台公开资料总量、累计下载量与热门/最新资料概览。",
        "inputSchema": {
            "type": "object",
            "properties": {},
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


async def _exec_tool(
    name: str, args: Dict[str, Any], db: AsyncSession, base_url: str
) -> Dict[str, Any]:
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

    raise ValueError(f"未知工具: {name}")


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
