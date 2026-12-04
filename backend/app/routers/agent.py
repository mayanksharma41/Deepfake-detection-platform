"""
agent.py — Agent API Router

POST /agent/chat              — one-shot Q&A + HITL approval
POST /agent/run               — autonomous 8-step case analysis
POST /agent/analyze-image     — image analysis with context + complaint generation
GET  /agent/history/{session} — persisted chat log
GET  /agent/memory            — all cases in semantic memory
GET  /agent/memory/{case_id}  — single case from semantic memory
"""

from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Depends
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.agents.react_agent import chat_with_agent, run_autonomous_agent, get_chat_history
from app.agents.semantic_memory import list_all_cases, get_case, search_cases
from app.services.scan_engine import evaluate_image
from app.services.complaint_generator import detect_platform, generate_complaint_letter
from app.agents.evidence_agent import archive_url, generate_evidence_pdf, generate_dmca_notice
from app.services.stopncii_service import StopNCIIService
from app.db import get_db, Case, StopNCIISubmission
import hashlib
import tempfile
import os
import asyncio
import uuid

router = APIRouter(prefix="/agent", tags=["agent"])


class ChatRequest(BaseModel):
    session_id: str
    message: str
    user_id: Optional[str] = ""


class ChatResponse(BaseModel):
    responses: List[Dict[str, Any]]


class RunRequest(BaseModel):
    session_id: str
    case_id: str
    platform: str
    confidence: Optional[float] = 0.0
    is_intimate: Optional[bool] = False
    is_minor: Optional[bool] = False
    content_url: Optional[str] = ""
    user_id: Optional[str] = ""


class RunResponse(BaseModel):
    session_id: str
    case_id: str
    responses: List[Dict[str, Any]]


@router.post("/chat", response_model=ChatResponse)
async def chat_endpoint(request: ChatRequest):
    """One-shot chat — follow-up Q&A and HITL approval responses."""
    try:
        responses = await chat_with_agent(request.session_id, request.message, user_id=request.user_id)
        return {"responses": responses}
    except Exception as e:
        import logging
        logger = logging.getLogger("deepguard.agent")
        logger.error(f"Agent chat error: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Agent error: {str(e)}")


@router.post("/run", response_model=RunResponse)
async def autonomous_run_endpoint(request: RunRequest):
    """
    Kick off autonomous 8-step agent run for a case.
    Agent reads semantic memory → applies legal sections → generates PDF →
    drafts complaint → verifies each step → raises HITL for escalation.
    """
    try:
        case_context = {
            "case_id": request.case_id,
            "platform": request.platform,
            "confidence": request.confidence,
            "is_intimate": request.is_intimate,
            "is_minor": request.is_minor,
            "content_url": request.content_url,
            "user_id": request.user_id,
        }
        responses = await run_autonomous_agent(request.session_id, case_context)
        return {"session_id": request.session_id, "case_id": request.case_id, "responses": responses}
    except Exception as e:
        # Return partial results with error info instead of 500
        return {"session_id": request.session_id, "case_id": request.case_id, "responses": [{"role": "system", "content": f"Agent error: {str(e)}"}]}


@router.get("/history/{session_id}")
async def get_history_endpoint(session_id: str):
    """Retrieve full persisted chat history for a session."""
    try:
        history = get_chat_history(session_id)
        return {"session_id": session_id, "messages": history, "count": len(history)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/memory")
async def get_all_memory(limit: int = 20):
    """Return all cases stored in the agent's semantic memory."""
    try:
        cases = list_all_cases(limit=limit)
        return {"cases": cases, "count": len(cases)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/memory/search")
async def search_memory(q: str = "", platform: str = "", status: str = ""):
    """Search semantic memory by keyword / platform / status."""
    try:
        results = search_cases(
            query=q,
            platform=platform or None,
            status=status or None,
        )
        return {"results": results, "count": len(results)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/memory/{case_id}")
async def get_memory_case(case_id: str):
    """Get a specific case from semantic memory."""
    case = get_case(case_id)
    if not case:
        raise HTTPException(status_code=404, detail=f"Case {case_id} not in semantic memory")
    return case


@router.post("/analyze-image")
async def analyze_image_with_context(
    file: UploadFile = File(...),
    context: str = Form(...),
    is_intimate: bool = Form(False),
    is_minor: bool = Form(False),
    user_id: str = Form(None),
    guest_id: str = Form(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Analyze uploaded image with user context and generate complaint letter.
    
    Also auto-archives URL, generates evidence PDF, drafts DMCA notice,
    and submits to StopNCII if intimate content.
    
    All data is saved to the database in the cases table for integration
    with the existing dashboard.
    
    Args:
        file: Uploaded image file
        context: User's description (e.g., "line whatsapp non sexual")
        is_intimate: Whether content is intimate
        is_minor: Whether content involves a minor
        user_id: Optional user ID for authenticated users
        guest_id: Optional guest ID for unauthenticated users
        db: Database session from dependency injection
    
    Returns:
        Complete analysis results with complaint letter, evidence PDF, DMCA notice, and platform links
    """
    import logging
    from datetime import datetime
    logger = logging.getLogger("deepguard.agent")
    
    # Generate case ID for this analysis
    case_id = str(uuid.uuid4())
    
    try:
        # Read file content
        content = await file.read()
        file_hash = hashlib.sha256(content).hexdigest()
        
        # Detect platform from context
        platform = detect_platform(context)
        
        # Run image analysis
        logger.info(f"Analyzing image: {file.filename}, platform: {platform}")
        scores = await asyncio.to_thread(evaluate_image, content)
        
        # Calculate confidence and verdict
        gan = float(scores.get("gan_fingerprint_score", 0))
        face = float(scores.get("face_inconsistency_score", 0))
        metadata = float(scores.get("metadata_score", 0))
        
        confidence = (gan * 0.5) + (face * 0.4) + (metadata * 0.1)
        confidence = round(confidence, 1)
        
        if confidence > 70:
            verdict = "deepfake"
        elif confidence > 40:
            verdict = "uncertain"
        else:
            verdict = "authentic"
        
        # Generate complaint letter
        complaint_data = generate_complaint_letter(
            platform=platform,
            file_hash=file_hash,
            confidence=confidence,
            verdict=verdict,
            is_intimate=is_intimate,
            is_minor=is_minor,
            description=context,
        )
        
        # Count legal sections
        legal_sections_count = len(complaint_data["legal_sections"])
        
        # AUTO-ARCHIVE URL (simulated - in production would extract from context)
        content_url = f"https://{platform}.com/content/{case_id}"  # Placeholder URL
        archived_url = await archive_url(content_url)
        logger.info(f"URL archived: {archived_url}")
        
        # AUTO-GENERATE EVIDENCE PDF
        case_data = {
            "case_id": case_id,
            "platform": platform,
            "content_url": content_url,
            "archived_url": archived_url,
            "file_hash": file_hash,
            "verdict": verdict,
            "confidence": confidence,
            "face_score": face,
            "gan_score": gan,
            "metadata_score": metadata,
            "temporal_score": 0,  # Not available in current scan engine
            "victim_name": "Victim Name",  # Would be user-provided
            "victim_email": "victim@email.com",  # Would be user-provided
        }
        pdf_result = generate_evidence_pdf(case_data)
        logger.info(f"Evidence PDF generated: {pdf_result['pdf_path']}")
        
        # AUTO-DRAFT DMCA NOTICE
        dmca_data = {
            **case_data,
            "pdf_hash": pdf_result.get("pdf_hash", ""),
        }
        dmca_notice = generate_dmca_notice(dmca_data)
        logger.info(f"DMCA notice generated for case {case_id}")
        
        # STOPNCII SUBMISSION (if intimate content)
        stopncii_result = None
        stopncii_submission_id = None
        if is_intimate:
            try:
                stopncii_service = StopNCIIService(db)
                stopncii_result = await stopncii_service.submit_hash(
                    case_id=case_id,
                    image_url=content_url,
                    image_data=content
                )
                stopncii_submission_id = stopncii_result.get("id")
                logger.info(f"StopNCII hash submitted: {stopncii_result['image_hash'][:16]}…")
            except Exception as e:
                logger.warning(f"StopNCII submission failed: {e}")
                stopncii_result = {"error": str(e)}
        
        # Build audit trail
        audit_actions = []
        audit_actions.append("Image analysis completed")
        audit_actions.append(f"URL archived: {archived_url}")
        audit_actions.append(f"Evidence PDF generated: {pdf_result['pdf_url']}")
        audit_actions.append("DMCA notice drafted")
        if stopncii_result and "error" not in stopncii_result:
            audit_actions.append("StopNCII hash submitted")
        
        # SAVE TO DATABASE
        try:
            logger.info(f"Saving case {case_id} to database with user_id={user_id}, guest_id={guest_id}")
            new_case = Case(
                id=case_id,
                platform=platform,
                content_url=content_url,
                is_intimate=is_intimate,
                is_minor=is_minor,
                description=context,
                verdict=verdict,
                confidence=int(confidence),
                scan_results=str(scores),
                file_hash=file_hash,
                archived_url=archived_url,
                pdf_url=pdf_result["pdf_url"],
                pdf_hash=pdf_result["pdf_hash"],
                dmca_notice=dmca_notice,
                complaint_letter=complaint_data["complaint_letter"],
                legal_sections=legal_sections_count,
                severity=complaint_data["severity"],
                audit_actions=audit_actions,
                report_link=complaint_data["report_link"],
                help_center=complaint_data["help_center"],
                status="completed",
                user_id=user_id if user_id else None,
                guest_id=guest_id if guest_id else None
            )
            db.add(new_case)
            await db.commit()
            await db.refresh(new_case)
            logger.info(f"Case {case_id} successfully saved to database with ID: {new_case.id}")
        except Exception as db_error:
            logger.error(f"Database save failed for case {case_id}: {str(db_error)}", exc_info=True)
            await db.rollback()
            # Continue without saving to DB - don't fail the entire analysis
            logger.warning("Continuing with analysis response despite database save failure")
        
        # Return complete analysis
        return {
            "case_id": case_id,
            "platform": complaint_data["platform_name"],
            "status": "completed",
            "confidence": confidence,
            "verdict": verdict,
            "is_intimate": is_intimate,
            "is_minor": is_minor,
            "legal_sections": legal_sections_count,
            "file_hash": file_hash,
            "content_url": content_url,
            "archived_url": archived_url,
            "pdf_url": pdf_result["pdf_url"],
            "pdf_hash": pdf_result["pdf_hash"],
            "dmca_notice": dmca_notice,
            "description": context,
            "last_updated": datetime.now().isoformat(),
            "audit_trail": f"{len(audit_actions)} action(s) logged",
            "audit_actions": audit_actions,
            "complaint_letter": complaint_data["complaint_letter"],
            "report_link": complaint_data["report_link"],
            "help_center": complaint_data["help_center"],
            "severity": complaint_data["severity"],
            "stopncii_submission": stopncii_result,
            "analysis_scores": {
                "gan_fingerprint_score": scores.get("gan_fingerprint_score", 0),
                "face_inconsistency_score": scores.get("face_inconsistency_score", 0),
                "metadata_score": scores.get("metadata_score", 0),
            }
        }
        
    except Exception as e:
        await db.rollback()
        logger.error(f"Image analysis failed: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")
