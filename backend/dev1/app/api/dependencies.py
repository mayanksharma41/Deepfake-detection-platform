from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.core.config import settings
from app.db.database import get_db
from app.db.models import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/v1/auth/login")

async def get_current_user(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
        sub: str = payload.get("sub")
        is_guest: bool = payload.get("is_guest", False)
        if sub is None or is_guest:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
        
    result = await db.execute(select(User).filter(User.id == sub))
    user = result.scalars().first()
    if user is None:
        raise credentials_exception
    return user

async def get_guest_or_user(token: str = Depends(oauth2_scheme), db: AsyncSession = Depends(get_db)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=["HS256"])
        sub: str = payload.get("sub")
        is_guest: bool = payload.get("is_guest", False)
        
        if sub is None:
            raise credentials_exception
            
        if is_guest:
            return {"guest_id": sub, "is_guest": True}
            
    except JWTError:
        raise credentials_exception
        
    result = await db.execute(select(User).filter(User.id == sub))
    user = result.scalars().first()
    if user is None:
        raise credentials_exception
    return {"user_id": user.id, "user": user, "is_guest": False}
