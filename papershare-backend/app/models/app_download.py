from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime
from sqlalchemy.sql import func
from app.core.database import Base


class AppDownload(Base):
    __tablename__ = "app_downloads"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)  # 应用名称
    description = Column(Text)  # 应用描述/详情
    platform = Column(String(20), nullable=False)  # ios / android
    version = Column(String(50), default="")  # 版本号
    download_url = Column(String(500), nullable=False)  # 下载链接
    icon_url = Column(String(500), default="")  # 应用图标
    screenshots = Column(Text, default="")  # 截图 URL，逗号分隔
    download_count = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
    sort_order = Column(Integer, default=0)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
