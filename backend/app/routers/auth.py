"""
auth.py — DeepGuard AI Auth Router.

Endpoints:
  POST /api/v1/auth/signup   — create account with email + phone + password
  POST /api/v1/auth/login     — login with email + password, get JWT
  POST /api/v1/auth/guest-token — get a limited guest token (1 scan, 24hr)
  GET  /api/v1/auth/me        — get current user profile
"""
from __future__ import annotations

import uuid
import logging
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status, Response, Cookie, Header
from jose import jwt, JWTError
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from passlib.context import CryptContext

from app.config import get_settings
from app.db import get_db, User

logger = logging.getLogger("deepguard.auth")

router = APIRouter(prefix="/auth", tags=["Auth"])

pwd_context = CryptContext(schemes=["argon2", "bcrypt"], deprecated="auto")

# ── Schemas ────────────────────────────────────────────────────────────
class SignupRequest(BaseModel):
    email: EmailStr = Field(..., description="Email address")
    phone: str = Field(..., description="Phone number with country code", pattern=r"^\+91[6-9]\d{9}$")
    password: str = Field(..., min_length=8, description="Password (min 8 characters)")
    full_name: str | None = Field(None, description="Full name")

class LoginRequest(BaseModel):
    email: EmailStr = Field(..., description="Email address")
    password: str = Field(..., description="Password")

class UserProfile(BaseModel):
    id: str
    email: str
    phone: str
    full_name: str | None
    role: str
    created_at: datetime

    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfile

class GuestTokenResponse(BaseModel):
    guest_token: str
    expires_at: datetime

# ── JWT helpers ────────────────────────────────────────────────────────
def _create_access_token(subject: str) -> str:
    settings = get_settings()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    to_encode = {"exp": expire, "sub": str(subject)}
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)

def _create_guest_token(max_scans: int = 1) -> dict:
    guest_id = str(uuid.uuid4())
    settings = get_settings()
    expire = datetime.now(timezone.utc) + timedelta(hours=24)
    to_encode = {
        "exp": expire,
        "sub": guest_id,
        "is_guest": True,
        "max_scans": max_scans,
    }
    token = jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)
    return {"guest_token": token, "expires_at": expire, "guest_id": guest_id}

# ── Password helpers ────────────────────────────────────────────────────
def _hash_password(password: str) -> str:
    return pwd_context.hash(password)

def _verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

# ── Dependency: get current user from JWT ─────────────────────────────
from fastapi.security import OAuth2PasswordBearer

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/login")

async def get_current_user(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)) -> User:
    settings = get_settings()
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        sub: str = payload.get("sub")
        is_guest: bool = payload.get("is_guest", False)
        if sub is None or is_guest:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    stmt = select(User).filter(User.id == sub)
    result = await db.execute(stmt)
    user = result.scalars().first()
    
    if not user:
        raise credentials_exception
    
    return user

async def get_guest_or_user(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)) -> dict:
    settings = get_settings()
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        sub: str = payload.get("sub")
        is_guest: bool = payload.get("is_guest", False)
        if sub is None:
            raise credentials_exception
        if is_guest:
            return {"guest_id": sub, "is_guest": True}
    except JWTError:
        raise credentials_exception

    stmt = select(User).filter(User.id == sub)
    result = await db.execute(stmt)
    user = result.scalars().first()
    
    if not user:
        raise credentials_exception
    
    return {"user_id": user.id, "user": user, "is_guest": False}

# ── Routes ─────────────────────────────────────────────────────────────
@router.post("/signup", response_model=TokenResponse)
async def signup(data: SignupRequest, response: Response, db: AsyncSession = Depends(get_db)):
    # Check duplicate email
    stmt = select(User).filter(User.email == data.email)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    # Check duplicate phone
    stmt = select(User).filter(User.phone == data.phone)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Phone number already registered")

    user = User(
        email=data.email,
        phone=data.phone,
        full_name=data.full_name,
        password_hash=_hash_password(data.password),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    access_token = _create_access_token(user.id)
    
    # Set httpOnly cookie
    settings = get_settings()
    response.set_cookie(
        key="jwt_token",
        value=access_token,
        httponly=True,
        secure=settings.app_env == "production",
        samesite="lax",
        max_age=settings.access_token_expire_minutes * 60,
        path="/"
    )
    
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserProfile(
            id=user.id,
            email=user.email,
            phone=user.phone,
            full_name=user.full_name,
            role=user.role,
            created_at=user.created_at,
        ),
    )

@router.post("/login", response_model=TokenResponse)
async def login(data: LoginRequest, response: Response, db: AsyncSession = Depends(get_db)):
    stmt = select(User).filter(User.email == data.email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user or not _verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    access_token = _create_access_token(user.id)
    
    # Set httpOnly cookie
    settings = get_settings()
    response.set_cookie(
        key="jwt_token",
        value=access_token,
        httponly=True,
        secure=settings.app_env == "production",
        samesite="lax",
        max_age=settings.access_token_expire_minutes * 60,
        path="/"
    )
    
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserProfile(
            id=user.id,
            email=user.email,
            phone=user.phone,
            full_name=user.full_name,
            role=user.role,
            created_at=user.created_at,
        ),
    )

@router.post("/guest-token", response_model=GuestTokenResponse)
async def guest_token():
    result = _create_guest_token(max_scans=1)
    return GuestTokenResponse(guest_token=result["guest_token"], expires_at=result["expires_at"])

@router.get("/me", response_model=UserProfile)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserProfile(
        id=current_user.id,
        email=current_user.email,
        phone=current_user.phone,
        full_name=current_user.full_name,
        role=current_user.role,
        created_at=current_user.created_at,
    )

@router.post("/logout")
async def logout(response: Response):
    response.delete_cookie(key="jwt_token", path="/")
    return {"message": "Logged out successfully"}

@router.get("/verify")
async def verify_auth(
    jwt_token: str | None = Cookie(None),
    authorization: str | None = Header(None),
    db: AsyncSession = Depends(get_db),
):
    """Verify a browser's bearer token or session cookie."""
    if authorization and authorization.lower().startswith("bearer "):
        jwt_token = authorization[7:].strip()
    if not jwt_token:
        return {"authenticated": False}
    
    try:
        settings = get_settings()
        payload = jwt.decode(jwt_token, settings.secret_key, algorithms=[settings.algorithm])
        sub: str = payload.get("sub")
        is_guest: bool = payload.get("is_guest", False)
        
        if sub is None:
            return {"authenticated": False}
        
        if is_guest:
            return {"authenticated": True, "is_guest": True, "guest_id": sub}
        
        # Get user details
        stmt = select(User).filter(User.id == sub)
        result = await db.execute(stmt)
        user = result.scalars().first()
        
        if not user:
            return {"authenticated": False}
        
        return {
            "authenticated": True,
            "is_guest": False,
            "user": {
                "id": user.id,
                "email": user.email,
                "phone": user.phone,
                "full_name": user.full_name,
                "role": user.role,
            }
        }
    except JWTError:
        return {"authenticated": False}
