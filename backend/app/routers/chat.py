"""
chat.py — Dev 3 Legal Chatbot Router.

Endpoints:
  POST /api/v1/chat/session   — create or resume a chat session
  POST /api/v1/chat/{id}/message  — send a message, get response
  GET  /api/v1/chat/{id}/stream   — SSE streaming of response tokens

System prompt loaded from settings (configurable via LEGAL_CHATBOT_SYSTEM_PROMPT env var).
Gemini API key loaded from settings — never hardcoded.
Language auto-detection via langdetect — Hindi triggers Hindi response.
"""
from __future__ import annotations

import asyncio
import json
import logging
import uuid
from typing import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.config import get_settings

logger = logging.getLogger("deepguard.chat")

router = APIRouter(prefix="/chat", tags=["Legal Chatbot"])

# ── In-memory session store (Dev 1 will replace with DB) ─────────────
# Structure: { session_id: { "case_id": str, "messages": [...] } }
_SESSIONS: dict[str, dict] = {}

# ── Gemini client singleton ───────────────────────────────────────────
_gemini_client = None


def _get_gemini():
    """Lazily initialise Gemini client using API key from settings."""
    global _gemini_client

    if _gemini_client is None:
        settings = get_settings()

        if not settings.gemini_api_key:
            raise HTTPException(
                status_code=500,
                detail="GEMINI_API_KEY not configured in .env"
            )

        import google.generativeai as genai  # type: ignore

        genai.configure(api_key=settings.gemini_api_key)
        _gemini_client = genai.GenerativeModel("gemini-3.6-flash")

    return _gemini_client


# ── Language detection ────────────────────────────────────────────────
def _detect_language(text: str) -> str:
    """Return 'hi' for Hindi, 'en' for everything else."""
    try:
        from langdetect import detect  # type: ignore

        lang = detect(text)
        return "hi" if lang == "hi" else "en"
    except Exception:
        return "en"


# ── Schemas ───────────────────────────────────────────────────────────
class CreateSessionRequest(BaseModel):
    case_id: str | None = None
    case_summary: str | None = None  # Optional context injected into system prompt


class CreateSessionResponse(BaseModel):
    session_id: str
    case_id: str | None


class MessageRequest(BaseModel):
    content: str


class MessageResponse(BaseModel):
    session_id: str
    role: str
    content: str
    detected_language: str
    # Law chips extracted from response
    referenced_sections: list[str]


# ── Helpers ───────────────────────────────────────────────────────────
def _extract_sections(text: str) -> list[str]:
    """Extract IT Act section references from AI response text."""
    import re

    pattern = r"(?:IT Act|DPDP Act|IPC|BNS)[^\d]*§?\s*(\d+[A-Z]?)"
    matches = re.findall(pattern, text, re.IGNORECASE)
    return list({f"§{m}" for m in matches})


def _build_system_prompt(case_summary: str | None) -> str:
    settings = get_settings()
    prompt = settings.legal_chatbot_system_prompt
    if case_summary:
        prompt += f"\n\nCurrent case context: {case_summary}"
    return prompt


async def _call_gemini(
    session_id: str,
    user_message: str,
    detected_lang: str,
) -> str:
    """Call Gemini Flash with full conversation history. Returns text."""
    session = _SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found")

    model = _get_gemini()
    settings = get_settings()

    system_prompt = _build_system_prompt(session.get("case_summary"))

    # Build history for Gemini
    history = [
        {"role": "user", "parts": [system_prompt + "\n\nUser: " + user_message]}
    ]
    # Prepend conversation history (alternating user/model)
    history_messages = session["messages"]
    if history_messages:
        history = []
        for msg in history_messages:
            role = "user" if msg["role"] == "user" else "model"
            history.append({"role": role, "parts": [msg["content"]]})
        # Add current message
        history.append({"role": "user", "parts": [user_message]})

    lang_instruction = ""
    if detected_lang == "hi":
        lang_instruction = "\n\n[IMPORTANT: The user wrote in Hindi. Respond entirely in Hindi.]"

    # Prepend system message
    full_prompt = system_prompt + lang_instruction + "\n\n"

    if history_messages:
        # Use chat.send_message with history
        chat = model.start_chat(history=history[:-1])
        response = await asyncio.to_thread(
            chat.send_message, user_message + lang_instruction
        )
    else:
        response = await asyncio.to_thread(
            model.generate_content, full_prompt + "User: " + user_message
        )

    return response.text


async def _stream_gemini(
    session: dict,
    user_message: str,
    detected_lang: str,
) -> AsyncIterator[str]:
    """Stream Gemini response token by token via SSE."""
    model = _get_gemini()
    system_prompt = _build_system_prompt(session.get("case_summary"))
    lang_instruction = (
        "\n\n[IMPORTANT: The user wrote in Hindi. Respond entirely in Hindi.]"
        if detected_lang == "hi"
        else ""
    )
    full_prompt = system_prompt + lang_instruction + "\nUser: " + user_message

    history_messages = session.get("messages", [])
    try:
        if history_messages:
            history = [
                {
                    "role": "user" if m["role"] == "user" else "model",
                    "parts": [m["content"]],
                }
                for m in history_messages
            ]
            chat = model.start_chat(history=history)
            response_iter = await asyncio.to_thread(
                lambda: chat.send_message(
                    user_message + lang_instruction, stream=True
                )
            )
        else:
            response_iter = await asyncio.to_thread(
                lambda: model.generate_content(full_prompt, stream=True)
            )

        for chunk in response_iter:
            if chunk.text:
                yield chunk.text
    except Exception as exc:
        logger.error("Gemini streaming error: %s", exc)
        yield f"\n\n[Error generating response: {exc}]"


# ── Routes ─────────────────────────────────────────────────────────────────
@router.post("/session", response_model=CreateSessionResponse, status_code=201)
async def create_chat_session(req: CreateSessionRequest) -> CreateSessionResponse:
    """Create a new legal chatbot session, optionally linked to a case."""
    session_id = str(uuid.uuid4())
    _SESSIONS[session_id] = {
        "case_id": req.case_id,
        "case_summary": req.case_summary,
        "messages": [],
    }
    logger.info("Chat session created: %s (case: %s)", session_id, req.case_id)
    return CreateSessionResponse(session_id=session_id, case_id=req.case_id)


@router.post("/{session_id}/message", response_model=MessageResponse)
async def send_message(
    session_id: str, req: MessageRequest
) -> MessageResponse:
    """
    Send a message to the legal chatbot.
    Returns the full response (non-streaming).
    Use GET /{session_id}/stream for SSE streaming.
    """
    if session_id not in _SESSIONS:
        raise HTTPException(status_code=404, detail="Chat session not found")

    session = _SESSIONS[session_id]
    detected_lang = _detect_language(req.content)

    # Append user message to history
    session["messages"].append({"role": "user", "content": req.content})

    # Call Gemini
    response_text = await _call_gemini(session_id, req.content, detected_lang)

    # Append assistant message to history
    session["messages"].append({"role": "assistant", "content": response_text})

    sections = _extract_sections(response_text)

    return MessageResponse(
        session_id=session_id,
        role="assistant",
        content=response_text,
        detected_language=detected_lang,
        referenced_sections=sections,
    )


@router.get("/{session_id}/stream")
async def stream_message(session_id: str, request: Request) -> StreamingResponse:
    """
    SSE endpoint — streams the last pending message token by token.
    The client sends the message via POST /{session_id}/message first,
    then connects here, OR the client can pass message as a query param.

    Query param: ?message=<encoded_message>
    """
    if session_id not in _SESSIONS:
        raise HTTPException(status_code=404, detail="Chat session not found")

    message = request.query_params.get("message", "")
    if not message:
        raise HTTPException(status_code=400, detail="'message' query param required")

    session = _SESSIONS[session_id]
    detected_lang = _detect_language(message)

    # Append user message
    session["messages"].append({"role": "user", "content": message})

    async def event_generator() -> AsyncIterator[str]:
        full_response = ""
        async for chunk in _stream_gemini(session, message, detected_lang):
            full_response += chunk
            # SSE format: data: <json>\n\n
            payload = json.dumps({"token": chunk, "done": False})
            yield f"data: {payload}\n\n"

        # Final event with full response + metadata
        sections = _extract_sections(full_response)
        # Append assistant message to history
        session["messages"].append(
            {"role": "assistant", "content": full_response}
        )
        done_payload = json.dumps(
            {
                "token": "",
                "done": True,
                "full_response": full_response,
                "detected_language": detected_lang,
                "referenced_sections": sections,
            }
        )
        yield f"data: {done_payload}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/{session_id}/history")
async def get_history(session_id: str) -> dict:
    """Retrieve full message history for a session."""
    if session_id not in _SESSIONS:
        raise HTTPException(status_code=404, detail="Chat session not found")
    session = _SESSIONS[session_id]
    return {
        "session_id": session_id,
        "case_id": session.get("case_id"),
        "message_count": len(session["messages"]),
        "messages": session["messages"],
    }
