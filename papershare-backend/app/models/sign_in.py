from sqlalchemy import Column, Integer, Date, ForeignKey, UniqueConstraint
from sqlalchemy.sql import func
from app.core.database import Base

class SignInRecord(Base):
    __tablename__ = "sign_in_records"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    sign_date = Column(Date, nullable=False, index=True)
    points_earned = Column(Integer, default=0)
    consecutive_days = Column(Integer, default=1)
    
    __table_args__ = (
        UniqueConstraint('user_id', 'sign_date', name='unique_user_sign_date'),
    )
