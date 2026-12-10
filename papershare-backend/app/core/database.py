from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import QueuePool
from .config import settings

# 优化连接池配置，解决连接不稳定问题
engine = create_async_engine(
    settings.DATABASE_URL, 
    echo=False,
    pool_size=10,           # 连接池大小
    max_overflow=20,        # 最大溢出连接数
    pool_timeout=30,        # 获取连接超时时间
    pool_recycle=1800,      # 连接回收时间（30分钟）
    pool_pre_ping=True,     # 每次使用前检查连接是否有效
)
async_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
async_session_maker = async_session  # 别名，供后台任务使用

class Base(DeclarativeBase):
    pass

async def get_db():
    async with async_session() as session:
        try:
            yield session
        finally:
            await session.close()

async def init_db():
    from sqlalchemy import text

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        for col_sql in (
            "ALTER TABLE files ADD COLUMN cover_key VARCHAR(255) NULL",
            "ALTER TABLE files ADD COLUMN preview_key VARCHAR(255) NULL",
        ):
            try:
                await conn.execute(text(col_sql))
            except Exception:
                pass
