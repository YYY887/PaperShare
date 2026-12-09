from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.sql import func

from app.core.database import Base


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    public_id = Column(String(64), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    username = Column(String(50), nullable=False)
    avatar = Column(String(500), default="")
    is_assistant = Column(Boolean, default=False)
    content = Column(Text, nullable=False)
    content_type = Column(String(20), default="text")
    reply_to_public_id = Column(String(64), nullable=True, index=True)
    reply_snapshot = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
