from pydantic_settings import BaseSettings
from functools import lru_cache
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]

class Settings(BaseSettings):
    # 服务端口
    PORT: int = 8020

    # 数据库
    DATABASE_URL: str = "mysql+aiomysql://root:password@localhost:3306/papershare"
    
    # JWT
    SECRET_KEY: str = "your-secret-key-change-this"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    
    # 存储策略: qiniu（七牛云）或 local（本地磁盘）
    STORAGE_TYPE: str = "qiniu"
    LOCAL_STORAGE_DIR: str = "static/uploads"
    PUBLIC_BASE_URL: str = ""  # 可选，本地存储对外访问基础 URL（留空则返回相对路径 /uploads/...）

    # 七牛云
    QINIU_ACCESS_KEY: str = ""
    QINIU_SECRET_KEY: str = ""
    QINIU_BUCKET_NAME: str = ""
    QINIU_DOMAIN: str = ""
    
    # 积分配置
    SIGN_IN_POINTS: int = 10
    UPLOAD_REWARD_POINTS: int = 5  # 上传审核通过奖励   
    DOWNLOAD_COST_POINTS: int = 5  # 下载消耗积分
    DOWNLOAD_REWARD_POINTS: int = 1  # 上传者被下载获得积分
    
    # OpenAI 兼容 AI 配置
    # 例如：
    # OPENAI_BASE_URL=https://api.openai.com/v1
    # OPENAI_API_KEY=sk-xxx
    # OPENAI_MODEL=gpt-4o-mini
    OPENAI_API_KEY: str = ""
    OPENAI_BASE_URL: str = "https://api.deepseek.com/v1"
    OPENAI_MODEL: str = "deepseek-chat"

    # 旧版硅基流动配置，保留兼容；未配置 OPENAI_* 时自动使用这里
    SILICONFLOW_API_KEY: str = ""
    SILICONFLOW_MODEL: str = "Qwen/Qwen2.5-7B-Instruct"

    @property
    def AI_API_KEY(self) -> str:
        return self.OPENAI_API_KEY or self.SILICONFLOW_API_KEY

    @property
    def AI_MODEL(self) -> str:
        return self.OPENAI_MODEL or self.SILICONFLOW_MODEL

    @property
    def AI_BASE_URL(self) -> str:
        return (self.OPENAI_BASE_URL or "https://api.openai.com/v1").rstrip("/")

    @property
    def AI_CHAT_COMPLETIONS_URL(self) -> str:
        base_url = self.AI_BASE_URL
        if base_url.endswith("/chat/completions"):
            return base_url
        return f"{base_url}/chat/completions"
    
    # 邮件配置
    SMTP_HOST: str = "smtp.example.com"
    SMTP_PORT: int = 465
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@qianqiuhe.com"
    SMTP_FROM_NAME: str = "千秋盒"

    # 初始化管理员配置（可选，留空则不自动创建）
    INIT_ADMIN_USERNAME: str = ""
    INIT_ADMIN_PASSWORD: str = ""
    INIT_ADMIN_EMAIL: str = "admin@example.com"

    # GitHub Release 自动更新仓库
    GITHUB_REPO: str = "YYY887/PaperShare"
    
    class Config:
        env_file = str(BASE_DIR / ".env")
        case_sensitive = False  # 允许不区分大小写

@lru_cache()
def get_settings():
    return Settings()

settings = get_settings()
