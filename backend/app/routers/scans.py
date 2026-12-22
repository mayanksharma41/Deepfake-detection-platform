"""
scans.py — Deepfake Scan API endpoints.

POST /scans/upload  — Upload a file and start async scan.
GET  /scans/{id}    — Poll scan result by scan_id OR case_id.
"""
import uuid
import hashlib
import tempfile
import os
import asyncio
import logging
import json
from datetime import datetime
from typing import Dict, Any

from fastapi import APIRouter, UploadFile, File, Form, BackgroundTasks, HTTPException, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select

from app.services.scan_engine import evaluate_image, evaluate_image_async, evaluate_audio, evaluate_video
from app.config import get_settings
from app.db import get_db, Case, User, AsyncSessionLocal
from app.agents.semantic_memory import upsert_case
from app.routers.auth import get_guest_or_user

logger = logging.getLogger("deepguard.scans")

router = APIRouter(tags=["Scans"])


def compute_file_hash(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


# ── Background scan worker ────────────────────────────────────────────────────

async def process_scan_background(
    scan_id: str,
    case_id: str,
    file_path: str,
    content_type: str,
    file_hash: str,
) -> None:
    """
    Runs the ML detection engine in a thread executor so it does not block
    the uvicorn event loop, then persists results to the database.
    """
    import time
    scan_start = time.time()
    logger.info("[DEBUG] Background scan started: scan_id=%s  case_id=%s  type=%s", scan_id, case_id, content_type)

    async with AsyncSessionLocal() as db:
        try:
            # ── Fetch case ────────────────────────────────────────────────────
            logger.info("[DEBUG] Fetching case from database...")
            stmt = select(Case).filter(Case.id == case_id)
            result = await db.execute(stmt)
            case = result.scalars().first()
            logger.info("[DEBUG] Case fetched, took %.2fs", time.time() - scan_start)

            if not case:
                logger.error("Case %s not found — aborting scan %s", case_id, scan_id)
                return

            # ── Store file_hash ────────────────────────────────────────────────
            case.file_hash = file_hash
            await db.commit()
            logger.info("[DEBUG] File hash stored, took %.2fs", time.time() - scan_start)

            # ── Run ML evaluation (sync functions in thread pool) ────────────────
            logger.info("[DEBUG] Starting ML evaluation...")
            eval_start = time.time()
            try:
                if content_type.startswith("image/"):
                    logger.info("[DEBUG] Detected image type, reading file...")
                    with open(file_path, "rb") as f:
                        img_bytes = f.read()
                    logger.info("[DEBUG] File read (%d bytes), took %.2fs", len(img_bytes), time.time() - eval_start)
                    logger.info("[DEBUG] Starting evaluate_image...")
                    scores: Dict[str, Any] = await asyncio.to_thread(evaluate_image, img_bytes)
                    logger.info("[DEBUG] evaluate_image completed, took %.2fs", time.time() - eval_start)

                elif content_type.startswith("audio/"):
                    logger.info("[DEBUG] Detected audio type, starting evaluate_audio...")
                    scores = await asyncio.to_thread(evaluate_audio, file_path)
                    logger.info("[DEBUG] evaluate_audio completed, took %.2fs", time.time() - eval_start)

                elif content_type.startswith("video/"):
                    logger.info("[DEBUG] Detected video type, starting evaluate_video...")
                    scores = await asyncio.to_thread(evaluate_video, file_path)
                    logger.info("[DEBUG] evaluate_video completed, took %.2fs", time.time() - eval_start)

                else:
                    # Unknown type — try treating as image
                    logger.info("[DEBUG] Unknown type, treating as image...")
                    with open(file_path, "rb") as f:
                        raw = f.read()
                    scores = await asyncio.to_thread(evaluate_image, raw)
                    logger.info("[DEBUG] evaluate_image (fallback) completed, took %.2fs", time.time() - eval_start)

            except Exception as eval_err:
                logger.error("Evaluation error for scan %s: %s", scan_id, eval_err, exc_info=True)
                scores = {
                    "gan_fingerprint_score": 0,
                    "face_inconsistency_score": 0,
                    "temporal_score": 0,
                    "metadata_score": 0,
                }

            logger.info("[DEBUG] ML evaluation completed, scores: %s, took %.2fs", scores, time.time() - eval_start)

            # ── Compute confidence & verdict ──────────────────────────────────
            gan      = float(scores.get("gan_fingerprint_score",   0))
            face     = float(scores.get("face_inconsistency_score", 0))
            temporal = float(scores.get("temporal_score",           0))
            metadata = float(scores.get("metadata_score",           0))

            if content_type.startswith("video/"):
                confidence = (gan * 0.4) + (face * 0.3) + (temporal * 0.2) + (metadata * 0.1)
            elif content_type.startswith("audio/"):
                confidence = (gan * 0.8) + (metadata * 0.2)
            else:
                confidence = (gan * 0.5) + (face * 0.4) + (metadata * 0.1)

            confidence = round(confidence, 1)

            verdict = "authentic"
            if confidence > 70:
                verdict = "deepfake"
            elif confidence > 40:
                verdict = "uncertain"

            if get_settings().lightweight_scanner:
                verdict = "uncertain"

            # ── Persist ───────────────────────────────────────────────────────
            case.verdict      = verdict
            case.confidence   = int(confidence)
            case.status       = "done"
            case.scan_results = json.dumps(scores)
            await db.commit()
            await db.refresh(case)

            # ── Sync to semantic memory for agent ───────────────────────────────
            upsert_case({
                "case_id": case.id,
                "user_id": case.user_id or "",
                "platform": case.platform,
                "is_intimate": case.is_intimate or False,
                "is_minor": case.is_minor or False,
                "status": case.status,
                "confidence": case.confidence or 0,
                "verdict": case.verdict or "",
                "file_hash": case.file_hash or "",
                "content_url": case.content_url or "",
                "description": case.description or "",
                "sections": "",
                "archived_url": "",
                "pdf_url": "",
            })

            # ── Auto-trigger LangGraph workflow ──────────────────────────────
            try:
                import httpx
                workflow_payload = {
                    "platform": case.platform,
                    "content_url": case.content_url or "",
                    "is_intimate": case.is_intimate or False,
                    "is_minor": case.is_minor or False,
                    "verdict": case.verdict or "",
                    "confidence": float(case.confidence) if case.confidence else 0.0,
                    "user_id": case.user_id or "",
                    "file_hash": case.file_hash or "",
                }
                async with httpx.AsyncClient(timeout=60.0) as client:
                    await client.post(
                        f"http://127.0.0.1:8000/api/v1/workflow/{case.id}/start",
                        json=workflow_payload,
                    )
                logger.info("Auto-triggered workflow for case %s", case.id)
            except Exception as wf_err:
                logger.warning("Could not auto-trigger workflow for case %s: %s", case.id, wf_err)

            logger.info(
                "[DEBUG] Scan %s complete: verdict=%s  confidence=%.1f  total_time=%.2fs",
                scan_id, verdict, confidence, time.time() - scan_start,
            )

        except Exception as e:
            logger.error("Scan %s failed: %s", scan_id, e, exc_info=True)
            # Mark case as failed so the frontend stops polling
            try:
                stmt = select(Case).filter(Case.id == case_id)
                result = await db.execute(stmt)
                case = result.scalars().first()
                if case:
                    case.status = "failed"
                    await db.commit()
            except Exception as db_err:
                logger.error("Could not mark case %s as failed: %s", case_id, db_err)

        finally:
            if os.path.exists(file_path):
                try:
                    os.remove(file_path)
                except OSError:
                    pass


# ── Upload endpoint ────────────────────────────────────────────────────────────

@router.post("/scans/upload")
async def upload_file(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    case_id: str = Form(default=""),
    db: AsyncSession = Depends(get_db),
    auth_info: dict = Depends(get_guest_or_user),
):
    scan_id = f"scan-{uuid.uuid4()}"
    limit = 20 * 1024 * 1024
    content = await file.read(limit + 1)
    if len(content) > limit:
        raise HTTPException(status_code=413, detail="Uploads are limited to 20 MB.")
    file_hash = compute_file_hash(content)

    logger.info(
        "Upload received: filename=%s  size=%d  case_id=%s",
        file.filename, len(content), case_id or "(none)",
    )

    # ── Extract user_id from auth info ──────────────────────────────────────
    user_id = auth_info.get("user_id")
    guest_id = auth_info.get("guest_id")

    # ── Resolve / create case ─────────────────────────────────────────────────
    case = None
    if case_id:
        stmt = select(Case).filter(Case.id == case_id)
        result = await db.execute(stmt)
        case = result.scalars().first()
        if case is None or not owns_scan_case(case, auth_info):
            raise HTTPException(status_code=404, detail="Case not found")

    if not case:
        new_id = case_id if case_id else str(uuid.uuid4())
        case = Case(id=new_id, platform="unknown", status="open", user_id=user_id, guest_id=guest_id)
        db.add(case)
        await db.commit()
        await db.refresh(case)
        case_id = case.id
        # Sync to semantic memory immediately
        upsert_case({
            "case_id": case.id,
            "user_id": user_id,
            "platform": case.platform,
            "is_intimate": case.is_intimate or False,
            "is_minor": case.is_minor or False,
            "status": case.status,
            "confidence": case.confidence or 0,
            "verdict": case.verdict or "",
            "file_hash": case.file_hash or "",
            "content_url": case.content_url or "",
            "description": case.description or "",
            "sections": "",
            "archived_url": "",
            "pdf_url": "",
        })
        logger.info("Auto-created case %s for scan %s", case_id, scan_id)

    # ── Mark as running ───────────────────────────────────────────────────────
    case.status  = "running"
    case.scan_id = scan_id
    await db.commit()

    # ── Write temp file ───────────────────────────────────────────────────────
    suffix = os.path.splitext(file.filename or "upload")[1] or ".bin"
    fd, tmp_path = tempfile.mkstemp(suffix=suffix)
    with os.fdopen(fd, "wb") as fp:
        fp.write(content)

    content_type = file.content_type or "application/octet-stream"
    logger.info(
        "Queued background scan: scan_id=%s  case_id=%s  content_type=%s  tmp=%s",
        scan_id, case_id, content_type, tmp_path,
    )

    # ── Schedule background task ──────────────────────────────────────────────
    background_tasks.add_task(
        process_scan_background,
        scan_id, case_id, tmp_path, content_type, file_hash,
    )

    return JSONResponse(status_code=202, content={
        "scan_id":   scan_id,
        "case_id":   case_id,
        "status":    "running",
        "file_hash": file_hash,
    })


# ── Sync endpoint ───────────────────────────────────────────────────────────────

@router.post("/scans/sync-to-memory")
async def sync_to_memory(db: AsyncSession = Depends(get_db)):
    """Sync all PostgreSQL cases to semantic memory SQLite database."""
    if get_settings().lightweight_scanner:
        raise HTTPException(status_code=404)
    stmt = select(Case)
    result = await db.execute(stmt)
    cases = result.scalars().all()
    
    synced = 0
    for case in cases:
        upsert_case({
            "case_id": case.id,
            "user_id": case.user_id or "",
            "platform": case.platform,
            "is_intimate": case.is_intimate or False,
            "is_minor": case.is_minor or False,
            "status": case.status,
            "confidence": case.confidence or 0,
            "verdict": case.verdict or "",
            "file_hash": case.file_hash or "",
            "content_url": case.content_url or "",
            "description": case.description or "",
            "sections": "",
            "archived_url": "",
            "pdf_url": "",
        })
        synced += 1
    
    return {"synced": synced, "message": f"Synced {synced} cases to semantic memory"}


# ── Poll endpoint ──────────────────────────────────────────────────────────────

def owns_scan_case(case: Case, auth: dict) -> bool:
    if auth.get("is_guest"):
        return bool(auth.get("guest_id") and auth["guest_id"] == case.guest_id)
    return bool(auth.get("user_id") and auth["user_id"] == case.user_id)


@router.get("/scans/{id}")
async def get_scan_result(
    id: str,
    db: AsyncSession = Depends(get_db),
    auth: dict = Depends(get_guest_or_user),
):
    """Lookup by scan_id OR case_id."""
    from sqlalchemy import or_
    stmt = select(Case).filter(or_(Case.id == id, Case.scan_id == id))
    result = await db.execute(stmt)
    case = result.scalars().first()

    if case is None or not owns_scan_case(case, auth):
        raise HTTPException(status_code=404, detail="Scan or Case not found")

    scores: dict = {}
    if case.scan_results:
        try:
            scores = json.loads(case.scan_results)
        except Exception:
            pass

    return {
        "scan_id":                case.scan_id,
        "case_id":                case.id,
        "status":                 case.status,
        "platform":               case.platform,
        "verdict":                case.verdict,
        "confidence":             case.confidence,
        "is_intimate":            case.is_intimate,
        "is_minor":               case.is_minor,
        "file_hash":              case.file_hash,
        "face_inconsistency_score": scores.get("face_inconsistency_score", 0),
        "gan_fingerprint_score":  scores.get("gan_fingerprint_score",      0),
        "temporal_score":         scores.get("temporal_score",             0),
        "metadata_score":         scores.get("metadata_score",             0),
        "scanned_at": (
            case.updated_at.isoformat()
            if case.updated_at
            else case.created_at.isoformat()
        ),
        "created_at": case.created_at.isoformat(),
    }
