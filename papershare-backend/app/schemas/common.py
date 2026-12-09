from pydantic import BaseModel
from datetime import datetime, date
from typing import Optional

class PointRecordResponse(BaseModel):
    id: int
    points: int
    balance: int
    type: str
    description: Optional[str]
    created_at: datetime

class SignInResponse(BaseModel):
    success: bool
    message: str
    points_earned: int
    total_points: int
    sign_date: date
