"""
cases.py
Implementation of the Cases API endpoints.
"""
import uuid
import json
from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.db import get_db, Case
from app.routers.auth import get_guest_or_user

router = APIRouter(prefix="/cases", tags=["Cases"])

# ── Schemas ────────────────────────────────────────────────────────────

class CaseCreate(BaseModel):
    content_type: str
    platform_found: str
    is_intimate: bool
    content_url: Optional[str] = None

class CaseUpdate(BaseModel):
    status: Optional[str] = None
    content_url: Optional[str] = None

class CaseResponse(BaseModel):
    id: str
    user_id: Optional[str] = None
    content_type: str = "video"
    platform_found: str = ""
    is_intimate: bool = False
    status: str
    content_url: Optional[str] = None
    archived_url: Optional[str] = None
    evidence_pdf_url: Optional[str] = None
    dmca_text: Optional[str] = None
    legal_sections: Optional[List[str]] = []
    notification_sent: bool = False
    verdict: Optional[str] = None
    confidence: Optional[int] = None
    file_hash: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# ── Routes ─────────────────────────────────────────────────────────────

@router.post("", response_model=CaseResponse)
async def create_case(data: CaseCreate, auth_dict: dict = Depends(get_guest_or_user), db: AsyncSession = Depends(get_db)):
    is_guest = auth_dict.get("is_guest", False)
    user_id = auth_dict.get("user_id") if not is_guest else None
    guest_id = auth_dict.get("guest_id") if is_guest else None

    # Map frontend payload to db.py schema
    new_case = Case(
        user_id=user_id,
        guest_id=guest_id,
        platform=data.platform_found,
        is_intimate=data.is_intimate,
        content_url=data.content_url,
        status="open",
        # mapping content_type via description or workflow state since it is missing in user's db.py
        description=data.content_type  
    )

    db.add(new_case)
    await db.commit()
    await db.refresh(new_case)

    return _map_case_to_response(new_case)

@router.get("", response_model=List[CaseResponse])
async def get_cases(auth_dict: dict = Depends(get_guest_or_user), db: AsyncSession = Depends(get_db)):
    is_guest = auth_dict.get("is_guest", False)
    
    if is_guest:
        stmt = select(Case).filter(Case.guest_id == auth_dict.get("guest_id"))
    else:
        stmt = select(Case).filter(Case.user_id == auth_dict.get("user_id"))
        
    result = await db.execute(stmt)
    cases = result.scalars().all()
    
    return [_map_case_to_response(c) for c in cases]

@router.get("/{case_id}", response_model=CaseResponse)
async def get_case(case_id: str, auth_dict: dict = Depends(get_guest_or_user), db: AsyncSession = Depends(get_db)):
    stmt = select(Case).filter(Case.id == case_id)
    result = await db.execute(stmt)
    db_case = result.scalars().first()
    
    if not db_case:
        raise HTTPException(status_code=404, detail="Case not found")
        
    is_guest = auth_dict.get("is_guest", False)
    if is_guest:
        if db_case.guest_id != auth_dict.get("guest_id"):
            raise HTTPException(status_code=403, detail="Not authorized")
    else:
        if db_case.user_id != auth_dict.get("user_id"):
            raise HTTPException(status_code=403, detail="Not authorized")

    return _map_case_to_response(db_case)

@router.patch("/{case_id}", response_model=CaseResponse)
async def update_case(case_id: str, data: CaseUpdate, auth_dict: dict = Depends(get_guest_or_user), db: AsyncSession = Depends(get_db)):
    stmt = select(Case).filter(Case.id == case_id)
    result = await db.execute(stmt)
    db_case = result.scalars().first()
    
    if not db_case:
        raise HTTPException(status_code=404, detail="Case not found")
        
    is_guest = auth_dict.get("is_guest", False)
    if is_guest and db_case.guest_id != auth_dict.get("guest_id"):
        raise HTTPException(status_code=403, detail="Not authorized")
    elif not is_guest and db_case.user_id != auth_dict.get("user_id"):
        raise HTTPException(status_code=403, detail="Not authorized")

    if data.status is not None:
        db_case.status = data.status
    if data.content_url is not None:
        db_case.content_url = data.content_url
        
    await db.commit()
    await db.refresh(db_case)
    return _map_case_to_response(db_case)

def _map_case_to_response(db_case: Case) -> dict:
    return {
        "id": db_case.id,
        "user_id": db_case.user_id or db_case.guest_id or "",
        "content_type": db_case.description or "video",
        "platform_found": db_case.platform,
        "is_intimate": db_case.is_intimate,
        "status": db_case.status,
        "content_url": db_case.content_url,
        "archived_url": "",
        "evidence_pdf_url": "",
        "dmca_text": "",
        "legal_sections": [],
        "notification_sent": False,
        "verdict": db_case.verdict,
        "confidence": db_case.confidence,
        "file_hash": db_case.file_hash,
        "created_at": db_case.created_at,
        "updated_at": db_case.updated_at or db_case.created_at
    }
