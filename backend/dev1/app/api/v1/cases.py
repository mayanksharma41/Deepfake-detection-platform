from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from typing import List, Dict

from app.db.database import get_db
from app.db.models import Case
from app.schemas.case import CaseCreate, CaseResponse, CaseUpdate
from app.api.dependencies import get_guest_or_user
from app.agents.semantic_memory import upsert_case as _mem_upsert

router = APIRouter(prefix="/cases", tags=["cases"])

@router.post("", response_model=CaseResponse)
async def create_case(
    case_data: CaseCreate,
    auth: Dict = Depends(get_guest_or_user),
    db: AsyncSession = Depends(get_db)
):
    case_args = case_data.model_dump()
    if auth.get("is_guest"):
        case_args["guest_id"] = auth.get("guest_id")
    else:
        case_args["user_id"] = auth.get("user_id")

    new_case = Case(**case_args)
    db.add(new_case)
    await db.commit()
    await db.refresh(new_case)

    # Seed semantic memory so agent can immediately query this case
    _mem_upsert({
        "case_id": new_case.id,
        "platform": new_case.platform or "",
        "is_intimate": new_case.is_intimate,
        "is_minor": new_case.is_minor,
        "status": new_case.status,
        "content_url": new_case.content_url or "",
        "description": new_case.description or "",
    })
    return new_case

@router.get("", response_model=List[CaseResponse])
async def list_cases(
    auth: Dict = Depends(get_guest_or_user),
    db: AsyncSession = Depends(get_db)
):
    if auth.get("is_guest"):
        stmt = select(Case).filter(Case.guest_id == auth.get("guest_id"))
    else:
        stmt = select(Case).filter(Case.user_id == auth.get("user_id"))

    result = await db.execute(stmt)
    return result.scalars().all()

@router.get("/{case_id}", response_model=CaseResponse)
async def get_case(
    case_id: str,
    auth: Dict = Depends(get_guest_or_user),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Case).filter(Case.id == case_id)
    result = await db.execute(stmt)
    case = result.scalars().first()
    
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
        
    if (auth.get("is_guest") and case.guest_id != auth.get("guest_id")) or \
       (not auth.get("is_guest") and case.user_id != auth.get("user_id")):
        raise HTTPException(status_code=403, detail="Not authorized to view this case")
        
    return case

@router.patch("/{case_id}", response_model=CaseResponse)
async def update_case(
    case_id: str,
    update_data: CaseUpdate,
    auth: Dict = Depends(get_guest_or_user),
    db: AsyncSession = Depends(get_db)
):
    stmt = select(Case).filter(Case.id == case_id)
    result = await db.execute(stmt)
    case = result.scalars().first()
    
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
        
    if (auth.get("is_guest") and case.guest_id != auth.get("guest_id")) or \
       (not auth.get("is_guest") and case.user_id != auth.get("user_id")):
        raise HTTPException(status_code=403, detail="Not authorized to update this case")
        
    for key, value in update_data.model_dump(exclude_unset=True).items():
        setattr(case, key, value)
        
    await db.commit()
    await db.refresh(case)
    return case
