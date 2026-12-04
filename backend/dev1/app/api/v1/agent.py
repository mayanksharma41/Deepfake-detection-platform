"""
agent.py — Agent API Router

POST /agent/chat              — one-shot Q&A + HITL approval
POST /agent/run               — autonomous 8-step case analysis
GET  /agent/history/{session} — persisted chat log
GET  /agent/memory            — all cases in semantic memory
GET  /agent/memory/{case_id}  — single case from semantic memory
"""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
from app.agents.react_agent import chat_with_agent, run_autonomous_agent, get_chat_history
from app.agents.semantic_memory import list_all_cases, get_case, search_cases

router = APIRouter(prefix="/agent", tags=["agent"])


class ChatRequest(BaseModel):
    session_id: str
    message: str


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


class RunResponse(BaseModel):
    session_id: str
    case_id: str
    responses: List[Dict[str, Any]]


@router.post("/chat", response_model=ChatResponse)
async def chat_endpoint(request: ChatRequest):
    """One-shot chat — follow-up Q&A and HITL approval responses."""
    try:
        responses = await chat_with_agent(request.session_id, request.message)
        return {"responses": responses}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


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
        }
        responses = await run_autonomous_agent(request.session_id, case_context)
        return {"session_id": request.session_id, "case_id": request.case_id, "responses": responses}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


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
