"""
evidence.py — DEV 2 Evidence Router.

Endpoints:
  POST /api/v1/evidence/archive        — Archive a URL via Wayback Machine
  POST /api/v1/evidence/pdf            — Generate evidence PDF for a case
  GET  /api/v1/evidence/{case_id}/pdf  — Download the evidence PDF

All heavy work is delegated to app.agents.evidence_agent.
"""
from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, HttpUrl, field_validator

from app.agents.evidence_agent import (
    archive_url,
    generate_dmca_notice,
    generate_evidence_pdf,
)

logger = logging.getLogger("deepguard.evidence_router")

router = APIRouter(prefix="/evidence", tags=["Evidence"])

# ──────────────────────────────────────────────────────────────────────────────
# Request / Response schemas
# ──────────────────────────────────────────────────────────────────────────────

class ArchiveRequest(BaseModel):
    content_url: str  # URL to archive (string — validation via httpx)
    case_id: str


class ArchiveResponse(BaseModel):
    case_id: str
    original_url: str
    archived_url: str
    archived_at: str


class EvidencePDFRequest(BaseModel):
    case_id: str
    content_url: Optional[str] = None
    archived_url: Optional[str] = None
    file_hash: Optional[str] = None
    pdf_hash: Optional[str] = None
    verdict: Optional[str] = "uncertain"
    confidence: Optional[float] = 0.0
    face_score: Optional[float] = 0.0
    gan_score: Optional[float] = 0.0
    temporal_score: Optional[float] = 0.0
    metadata_score: Optional[float] = 0.0
    platform: Optional[str] = "Unknown"
    victim_name: Optional[str] = None
    victim_email: Optional[str] = None
    heatmap_path: Optional[str] = None


class EvidencePDFResponse(BaseModel):
    case_id: str
    pdf_url: str
    pdf_hash: str
    message: str
    generated_at: str


# ──────────────────────────────────────────────────────────────────────────────
# POST /evidence/archive
# ──────────────────────────────────────────────────────────────────────────────
@router.post("/archive", response_model=ArchiveResponse, summary="Archive URL via Wayback Machine")
async def archive_content_url(body: ArchiveRequest) -> ArchiveResponse:
    """
    Submit a URL to the Internet Archive Wayback Machine and return the
    archived snapshot URL.

    - Timeout: 30 s
    - Falls back to a constructed URL if the archive.org header is missing.
    """
    from datetime import datetime, timezone
    archived = await archive_url(body.content_url)
    now_iso = datetime.now(timezone.utc).isoformat()
    logger.info("Archived %s → %s  [case=%s]", body.content_url, archived, body.case_id)
    return ArchiveResponse(
        case_id=body.case_id,
        original_url=body.content_url,
        archived_url=archived,
        archived_at=now_iso,
    )


# ──────────────────────────────────────────────────────────────────────────────
# POST /evidence/pdf
# ──────────────────────────────────────────────────────────────────────────────
@router.post("/pdf", response_model=EvidencePDFResponse, summary="Generate evidence PDF")
async def generate_pdf_endpoint(body: EvidencePDFRequest) -> EvidencePDFResponse:
    """
    Render the Jinja2 evidence report template and convert to PDF (WeasyPrint).

    Saves to:  pdfs/<case_id>/evidence.pdf
    Returns:   pdf_url (relative), pdf_hash (SHA-256 of PDF).
    """
    case_data = body.model_dump()
    try:
        result = generate_evidence_pdf(case_data)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    from datetime import datetime, timezone
    now_iso = datetime.now(timezone.utc).isoformat()
    logger.info("PDF generated for case %s → %s", body.case_id, result["pdf_url"])
    return EvidencePDFResponse(
        case_id=body.case_id,
        pdf_url=result["pdf_url"],
        pdf_hash=result["pdf_hash"],
        message="Evidence PDF generated successfully.",
        generated_at=now_iso,
    )


# ──────────────────────────────────────────────────────────────────────────────
# GET /evidence/{case_id}/pdf
# ──────────────────────────────────────────────────────────────────────────────

# Compute backend root (two levels up from this file: routers → app → backend)
_BACKEND_ROOT = Path(__file__).resolve().parents[2]
_PDFS_DIR = _BACKEND_ROOT / "pdfs"


@router.get("/{case_id}/pdf", summary="Download evidence PDF")
async def download_pdf(case_id: str) -> FileResponse:
    """
    Download the generated evidence PDF for *case_id*.

    Returns HTTP 404 if the PDF has not yet been generated.
    """
    import re
    safe_id = re.sub(r"[^a-zA-Z0-9_\-]", "_", case_id)
    pdf_path = _PDFS_DIR / safe_id / "evidence.pdf"

    if not pdf_path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Evidence PDF not found for case '{case_id}'. Generate it first via POST /evidence/pdf.",
        )

    return FileResponse(
        path=str(pdf_path),
        media_type="application/pdf",
        filename=f"deepguard_evidence_{case_id}.pdf",
    )


# ──────────────────────────────────────────────────────────────────────────────
# POST /evidence/dmca  (bonus — DMCA notice download as plain text)
# ──────────────────────────────────────────────────────────────────────────────

class DMCARequest(BaseModel):
    case_id: str
    platform: str
    content_url: str
    archived_url: Optional[str] = ""
    file_hash: Optional[str] = ""
    pdf_hash: Optional[str] = ""
    verdict: Optional[str] = "deepfake"
    confidence: Optional[float] = 0.0
    victim_name: str
    victim_email: str


class DMCAResponse(BaseModel):
    case_id: str
    dmca_text: str
    generated_at: str


@router.post("/dmca", response_model=DMCAResponse, summary="Generate DMCA takedown notice")
async def generate_dmca_endpoint(body: DMCARequest):
    """
    Generate a DMCA takedown notice pre-filled with case data.

    Returns JSON with the DMCA text for frontend consumption.
    """
    from datetime import datetime, timezone
    data = body.model_dump()
    try:
        text = generate_dmca_notice(data)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    now_iso = datetime.now(timezone.utc).isoformat()
    return DMCAResponse(
        case_id=body.case_id,
        dmca_text=text,
        generated_at=now_iso,
    )
