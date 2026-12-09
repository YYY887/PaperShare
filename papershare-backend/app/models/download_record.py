from sqlalchemy import Column, Integer, DateTime, ForeignKey
from sqlalchemy.sql import func
from app.core.database import Base

class DownloadRecord(Base):
    __tablename__ = "download_records"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    file_id = Column(Integer, ForeignKey("files.id"), nullable=False)
    points_cost = Column(Integer, default=5)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
