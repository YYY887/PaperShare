from fastapi import APIRouter
from .auth import router as auth_router
from .users import router as users_router
from .files import router as files_router
from .points import router as points_router
from .categories import router as categories_router
from .admin import router as admin_router
from .comments import router as comments_router
from .ads import router as ads_router
from .team_recruits import router as team_recruits_router
from .app_downloads import router as app_downloads_router
from .chat import router as chat_router
from .recommendations import router as recommendations_router

api_router = APIRouter()
api_router.include_router(auth_router, prefix="/auth", tags=["认证"])
api_router.include_router(users_router, prefix="/users", tags=["用户"])
api_router.include_router(files_router, prefix="/files", tags=["文件"])
api_router.include_router(points_router, prefix="/points", tags=["积分"])
api_router.include_router(categories_router, prefix="/categories", tags=["分类"])
api_router.include_router(admin_router, prefix="/admin", tags=["后台管理"])
api_router.include_router(comments_router, prefix="/files", tags=["评论点赞"])
api_router.include_router(ads_router, prefix="/ads", tags=["广告"])
api_router.include_router(team_recruits_router, prefix="/team-recruits", tags=["匹配大厅"])
api_router.include_router(app_downloads_router, prefix="/app-downloads", tags=["软件下载"])
api_router.include_router(chat_router, prefix="/chat", tags=["聊天室"])
api_router.include_router(recommendations_router, prefix="/recommendations", tags=["智能推荐"])
