from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional
from app.agents.legal_agent import match_sections, generate_legal_narrative
from app.core.legal_constants import IT_ACT_SECTIONS

router = APIRouter(prefix="/legal", tags=["legal"])

class SectionsRequest(BaseModel):
    is_intimate: bool = False
    is_minor: bool = False
    verdict: str = "open"
    platform: str = "unknown"
    content_type: str = "video"

class NarrativeRequest(BaseModel):
    case_details: str
    matched_sections: List[str]

@router.post("/sections")
async def get_sections(request: SectionsRequest):
    return match_sections(
        request.is_intimate,
        request.is_minor,
        request.verdict,
        request.platform,
        request.content_type
    )

@router.post("/narrative")
async def get_narrative(request: NarrativeRequest):
    narrative = await generate_legal_narrative(
        request.case_details,
        request.matched_sections
    )
    return {"narrative": narrative}

@router.get("/laws")
async def get_laws():
    return {"laws": IT_ACT_SECTIONS}

@router.get("/ngos")
async def get_ngos():
    return {
        "ngos": [
            {"name": "Cyber Peace Foundation", "website": "cyberpeace.org"},
            {"name": "Akancha Against Harassment", "website": "akanchasrivastava.com"}
        ]
    }
