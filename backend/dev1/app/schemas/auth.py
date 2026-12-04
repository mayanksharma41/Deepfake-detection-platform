from pydantic import BaseModel, Field, EmailStr
from typing import Optional
from datetime import datetime

class SignupRequest(BaseModel):
    email: EmailStr = Field(..., description="Email address")
    phone: str = Field(..., description="Phone number with country code", pattern=r"^\+91[6-9]\d{9}$")
    password: str = Field(..., min_length=8, description="Password (min 8 characters)")
    full_name: Optional[str] = Field(None, description="Full name")

class LoginRequest(BaseModel):
    email: EmailStr = Field(..., description="Email address")
    password: str = Field(..., description="Password")

class UserProfile(BaseModel):
    id: str
    phone: str
    email: str
    full_name: Optional[str] = None
    created_at: datetime
    role: str

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfile

class GuestTokenResponse(BaseModel):
    guest_token: str
    expires_at: datetime
