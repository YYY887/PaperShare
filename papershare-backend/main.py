from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from contextlib import asynccontextmanager
from pathlib import Path
from app.core import init_db
from app.api import api_router
import sys
import os
import signal
import subprocess

# ========== CLI 管理命令 ==========
PID_FILE = Path(__file__).parent / "papershare.pid"
LOG_FILE = Path(__file__).parent / "papershare.log"


def _get_pid():
    if PID_FILE.exists():
        pid = int(PID_FILE.read_text().strip())
        try:
            os.kill(pid, 0)
            return pid
        except OSError:
            PID_FILE.unlink(missing_ok=True)
    return None


def cmd_start():
    pid = _get_pid()
    if pid:
        print(f"[INFO] 服务已在运行 (PID: {pid})")
        return
    script = Path(__file__).resolve()
    project_dir = script.parent
    proc = subprocess.Popen(
        [sys.executable, str(script)],
        cwd=project_dir,
        stdout=open(LOG_FILE, "a"),
        stderr=subprocess.STDOUT,
        start_new_session=True,
    )
    PID_FILE.write_text(str(proc.pid))
    print(f"[INFO] 服务已启动 (PID: {proc.pid})")
    print(f"[INFO] 日志: {LOG_FILE}")


def cmd_stop():
    pid = _get_pid()
    if pid:
        os.kill(pid, signal.SIGTERM)
        PID_FILE.unlink(missing_ok=True)
        print(f"[INFO] 已停止 (PID: {pid})")
        return
    # PID 文件丢了但端口可能还被占用，尝试通过端口杀
    from app.core.config import settings
    port = settings.PORT
    try:
        import subprocess
        result = subprocess.run(
            ["fuser", f"{port}/tcp"],
            capture_output=True, text=True
        )
        pids = result.stdout.strip().split()
        if pids:
            for p in pids:
                try:
                    os.kill(int(p.strip()), signal.SIGTERM)
                except (ValueError, OSError):
                    pass
            print(f"[INFO] 已通过端口停止进程: {pids}")
            return
    except FileNotFoundError:
        # fuser 不可用，尝试 lsof
        try:
            result = subprocess.run(
                ["lsof", "-ti", f":{port}"],
                capture_output=True, text=True
            )
            pids = result.stdout.strip().split()
            if pids:
                for p in pids:
                    try:
                        os.kill(int(p.strip()), signal.SIGTERM)
                    except (ValueError, OSError):
                        pass
                print(f"[INFO] 已通过端口停止进程: {pids}")
                return
        except FileNotFoundError:
            pass
    print("[WARN] 服务未运行")


def cmd_restart():
    cmd_stop()
    import time
    time.sleep(1)
    cmd_start()


def cmd_status():
    pid = _get_pid()
    if pid:
        print(f"[INFO] 运行中 (PID: {pid})")
    else:
        print("[INFO] 未运行")


def cmd_log(lines=50):
    if LOG_FILE.exists():
        with open(LOG_FILE) as f:
            all_lines = f.readlines()
            for line in all_lines[-lines:]:
                print(line, end="")
    else:
        print("[WARN] 日志文件不存在")


def handle_cli():
    args = sys.argv[1:]
    if not args:
        return False  # 无参数 → 正常启动服务器

    cmd = args[0].lstrip("-")
    if cmd == "start":
        cmd_start()
    elif cmd == "stop":
        cmd_stop()
    elif cmd == "restart":
        cmd_restart()
    elif cmd == "status":
        cmd_status()
    elif cmd == "log":
        n = int(args[1]) if len(args) > 1 else 50
        cmd_log(n)
    else:
        print("用法: uv run main.py [--start|--stop|--restart|--status|--log [行数]]")
    return True


if handle_cli():
    sys.exit(0)


# ========== FastAPI 应用 ==========

async def ensure_init_admin():
    """若 .env 配置了 INIT_ADMIN_USERNAME/PASSWORD 且账号尚不存在，则自动初始化管理员。"""
    from sqlalchemy import select
    from app.core.config import settings
    from app.core.database import async_session_maker
    from app.core.security import get_password_hash
    from app.models.user import User

    username = (settings.INIT_ADMIN_USERNAME or "").strip()
    password = (settings.INIT_ADMIN_PASSWORD or "").strip()
    email = (settings.INIT_ADMIN_EMAIL or "").strip() or f"{username}@example.com"
    if not username or not password:
        return

    async with async_session_maker() as db:
        existing = await db.execute(
            select(User).where((User.username == username) | (User.email == email))
        )
        if existing.scalar_one_or_none():
            return

        admin_user = User(
            username=username,
            email=email,
            hashed_password=get_password_hash(password),
            is_active=True,
            is_admin=True,
        )
        db.add(admin_user)
        await db.commit()
        print(f"✓ 已根据环境变量初始化管理员账号: {username}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    await ensure_init_admin()
    yield

app = FastAPI(
    title="PaperShare API",
    description="资料分享平台后端API",
    version="1.0.0",
    lifespan=lifespan
)

# CORS配置
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API 路由
app.include_router(api_router, prefix="/api")

# MCP (Model Context Protocol) 路由
from app.api.mcp import router as mcp_router
app.include_router(mcp_router, prefix="/mcp", tags=["MCP"])

# 静态文件目录
STATIC_DIR = Path(__file__).parent / "static"
WEB_DIR = STATIC_DIR / "web"
ADMIN_DIR = STATIC_DIR / "admin"

# 挂载上传文件等静态资源（本地存储模式挂载 LOCAL_STORAGE_DIR，否则挂载 static/assets）
from app.core.qiniu_client import qiniu_client
ASSETS_DIR = STATIC_DIR / "assets"
if qiniu_client.is_local and qiniu_client.local_dir and qiniu_client.local_dir.exists():
    app.mount("/uploads", StaticFiles(directory=qiniu_client.local_dir), name="uploads")
    print(f"✓ 本地存储目录已挂载: {qiniu_client.local_dir}")
elif ASSETS_DIR.exists():
    app.mount("/uploads", StaticFiles(directory=ASSETS_DIR), name="uploads")
    print(f"✓ 静态资源目录已挂载: {ASSETS_DIR}")

# 挂载 admin 静态资源（js/css）
if ADMIN_DIR.exists() and (ADMIN_DIR / "assets").exists():
    app.mount("/admin/assets", StaticFiles(directory=ADMIN_DIR / "assets"), name="admin-assets")
    print(f"✓ Admin 静态资源已挂载: {ADMIN_DIR / 'assets'}")

# 挂载 web 前端静态资源（js/css）
if WEB_DIR.exists() and (WEB_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=WEB_DIR / "assets"), name="web-assets")
    print(f"✓ Web 静态资源已挂载: {WEB_DIR / 'assets'}")


@app.get("/health")
async def health():
    version_file = Path(__file__).parent / "version.json"
    version_info = {"version": "dev"}
    if version_file.exists():
        try:
            import json
            version_info = json.loads(version_file.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"status": "healthy", **version_info}


@app.get("/admin/{full_path:path}")
@app.get("/admin")
async def serve_admin(request: Request, full_path: str = ""):
    """Admin SPA — /admin 下所有路由返回 admin/index.html"""
    # 尝试精确匹配静态文件
    if full_path:
        file_path = ADMIN_DIR / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path)

    # SPA 回退
    index_file = ADMIN_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return JSONResponse({"detail": "Admin not deployed"}, status_code=404)


@app.get("/{full_path:path}")
async def serve_web(request: Request, full_path: str = ""):
    """Web 前端 SPA — 根路径下所有非 /api、非 /admin 路由"""
    # 精确匹配静态文件（如 favicon.ico）
    if full_path:
        file_path = WEB_DIR / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path)

    # SPA 回退
    index_file = WEB_DIR / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return JSONResponse({"detail": "Frontend not deployed"}, status_code=404)


if __name__ == "__main__":
    import uvicorn
    from app.core.config import settings
    uvicorn.run("main:app", host="0.0.0.0", port=settings.PORT)
