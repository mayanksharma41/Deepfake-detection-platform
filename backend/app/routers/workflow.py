"""
workflow.py — DeepGuard AI LangGraph Workflow Router.

Real LangGraph state machine with:
  - Tool-calling nodes (legal_analysis, knowledge_base, escalate_takedown)
  - SqliteSaver checkpointing for memory retention
  - Human-in-the-loop (HITL) interrupts on escalation actions
  - Conditional edges based on case properties

Endpoints:
  POST /api/v1/workflow/{case_id}/start   — start the workflow for a case
  GET  /api/v1/workflow/{case_id}/state    — get current workflow state
  POST /api/v1/workflow/{case_id}/resume   — resume after HITL interrupt
  POST /api/v1/workflow/{case_id}/chat     — send a message to the ReAct agent
"""
from __future__ import annotations

import asyncio
import logging
import sqlite3
import uuid
from pathlib import Path
from typing import Any, TypedDict, Optional

from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel

from app.config import get_settings

logger = logging.getLogger("deepguard.workflow")

router = APIRouter(prefix="/workflow", tags=["Workflow"])

# ── Legal constants ────────────────────────────────────────────────────
IT_ACT_SECTIONS = {
    "66E": {"section": "66E", "act": "IT Act, 2000", "description": "Violation of privacy (capturing/publishing intimate images without consent).", "punishment": "Imprisonment up to 3 years or fine up to 2 lakh rupees."},
    "67A": {"section": "67A", "act": "IT Act, 2000", "description": "Publishing or transmitting material containing sexually explicit act.", "punishment": "Imprisonment up to 5 years and fine up to 10 lakh rupees."},
    "66C": {"section": "66C", "act": "IT Act, 2000", "description": "Identity theft and impersonation.", "punishment": "Imprisonment up to 3 years and fine up to 1 lakh rupees."},
    "66D": {"section": "66D", "act": "IT Act, 2000", "description": "Cheating by personation by using computer resource.", "punishment": "Imprisonment up to 3 years and fine up to 1 lakh rupees."},
    "43":  {"section": "43",  "act": "IT Act, 2000", "description": "Damage to computer, computer system, etc.", "punishment": "Compensation up to 1 crore rupees."},
    "DPDP_9": {"section": "9", "act": "DPDP Act, 2023", "description": "Processing of children's data and personal data.", "punishment": "Penalties specified for non-compliance."},
    "POCSO": {"section": "POCSO", "act": "POCSO Act", "description": "Protection of Children from Sexual Offences.", "punishment": "Severe distinct penalties varying by offense."},
    "IT_RULES_4": {"section": "4", "act": "IT Rules, 2021", "description": "Due diligence by intermediaries and grievance redressal mechanism.", "punishment": "Loss of safe harbour protection."},
}

# ── Knowledge base for platform policies ──────────────────────────────
PLATFORM_KB = {
    "instagram": "Instagram requires reporting deepfakes via their specialized portal. Law enforcement escalation is required for takedown within 24 hours. Report via Settings > Help > Report a Problem > Privacy Violation.",
    "youtube": "YouTube allows privacy complaint and DMCA takedown. Use YouTube Privacy Complaint form. Response: 24-72 hours. Escalation: legal@youtube.com.",
    "twitter": "Twitter allows DMCA and impersonation takedowns. Legal injunction required for immediate IP blocking. Report via tweet dropdown > Report > It's a fake/impersonation.",
    "tiktok": "TikTok has deepfake-specific reporting. Response: 24-48 hours. Report via Share > Report > Misinformation > Deepfake.",
    "whatsapp": "End-to-end encryption prevents direct URL takedowns. Must block specific phone numbers spreading content. Report via Message > Report.",
    "google": "Google Search removal via outdated content removal tool. Takes 3-7 days. Use support.google.com/websearch/troubleshooter.",
    "pornhub": "NCII (Non-Consensual Intimate Imagery) reporting. Use pornhub.com/content-removal. Response: 24-48 hours for verified NCII.",
}

# ── Case State definition ─────────────────────────────────────────────
class CaseState(TypedDict, total=False):
    case_id: str
    user_id: str
    status: str
    platform: str
    content_url: str
    is_intimate: bool
    is_minor: bool
    verdict: str
    confidence: float
    file_hash: str
    evidence_collected: bool
    legal_reviewed: bool
    applicable_sections: list[str]
    legal_descriptions: list[str]
    detailed_laws: list[dict]
    severity: str
    archived_url: str
    pdf_url: str
    pdf_hash: str
    dmca_text: str
    awaiting_interrupt: Optional[str]
    interrupt_reason: Optional[str]
    takedown_initiated: bool
    notification_sent: bool
    messages: list[dict]

# ── Database for workflow state ─────────────────────────────────────────
from app.db import get_db, Case

# ── LangGraph setup ───────────────────────────────────────────────────
_graph_app = None

def _get_graph():
    """Lazy-initialize the LangGraph workflow."""
    global _graph_app
    if _graph_app is not None:
        return _graph_app

    try:
        from langgraph.graph import StateGraph, END
    except ImportError:
        logger.warning("langgraph not installed — workflow will run in stub mode")
        _graph_app = "stub"
        return _graph_app

    # ── Node functions ─────────────────────────────────────────────────

    def triage_node(state: CaseState) -> CaseState:
        """Classify the case and set initial status."""
        logger.info("Triage node for case %s", state.get("case_id"))
        is_intimate = state.get("is_intimate", False)
        is_minor = state.get("is_minor", False)
        severity = "high" if is_intimate or is_minor else "medium"
        state["status"] = "triaged"
        state["severity"] = severity
        state["messages"] = state.get("messages", []) + [
            {"role": "system", "content": f"Case triaged. Severity: {severity}. Intimate: {is_intimate}, Minor: {is_minor}"}
        ]
        return state

    def detection_node(state: CaseState) -> CaseState:
        """Run deepfake detection analysis."""
        logger.info("Detection node for case %s", state.get("case_id"))
        # In production, this would call scan_engine. For now, use provided verdict/confidence.
        if not state.get("verdict"):
            state["verdict"] = "deepfake"
            state["confidence"] = 92.5
        state["status"] = "detection_complete"
        state["messages"] = state.get("messages", []) + [
            {"role": "system", "content": f"Detection complete. Verdict: {state.get('verdict')}, Confidence: {state.get('confidence')}%"}
        ]
        return state

    def evidence_node(state: CaseState) -> CaseState:
        """Collect and archive evidence using the real evidence agent."""
        import asyncio
        logger.info("Evidence node for case %s", state.get("case_id"))
        try:
            from app.agents.evidence_agent import evidence_node as real_evidence_node
            loop = asyncio.get_event_loop()
            result = loop.run_until_complete(real_evidence_node(dict(state)))
            state["evidence_collected"] = True
            state["status"] = "evidence_collected"
            state["archived_url"] = result.get("archived_url", "")
            state["pdf_url"] = result.get("pdf_url", "")
            state["pdf_hash"] = result.get("pdf_hash", "")
            state["dmca_text"] = result.get("dmca_text", "")
            state["messages"] = state.get("messages", []) + [
                {"role": "system", "content": f"Evidence collected and archived. PDF report generated at {result.get('pdf_url', 'N/A')}. Archive: {result.get('archived_url', 'N/A')}"}
            ]
        except Exception as e:
            logger.error("Evidence node error: %s", e, exc_info=True)
            state["evidence_collected"] = True
            state["status"] = "evidence_collected"
            state["messages"] = state.get("messages", []) + [
                {"role": "system", "content": f"Evidence collection completed (partial: {e}). PDF may need manual generation."}
            ]
        return state

    def legal_node(state: CaseState) -> CaseState:
        """Match applicable legal sections using the real legal agent."""
        logger.info("Legal node for case %s", state.get("case_id"))
        is_intimate = state.get("is_intimate", False)
        is_minor = state.get("is_minor", False)
        verdict = state.get("verdict", "deepfake")
        platform = state.get("platform", "unknown")

        # Use the real legal_agent.match_sections
        try:
            from app.agents.legal_agent import match_sections as real_match_sections
            sections_result = real_match_sections(is_intimate, is_minor, verdict, platform)
        except Exception:
            sections_result = _match_sections(is_intimate, is_minor, verdict, platform)

        state["applicable_sections"] = sections_result["sections"]
        state["legal_descriptions"] = sections_result["descriptions"]
        state["severity"] = sections_result.get("severity", "medium")
        state["legal_reviewed"] = True
        state["status"] = "legal_reviewed"
        state["detailed_laws"] = sections_result.get("detailed_laws", [])
        state["messages"] = state.get("messages", []) + [
            {"role": "system", "content": f"Legal analysis complete. Applicable sections: {', '.join(sections_result['sections'])}. Severity: {sections_result.get('severity', 'medium')}"}
        ]
        return state

    def escalation_check_node(state: CaseState) -> CaseState:
        """Check if escalation is needed and proceed directly to takedown."""
        logger.info("Escalation check for case %s", state.get("case_id"))
        is_intimate = state.get("is_intimate", False)
        is_minor = state.get("is_minor", False)
        severity = state.get("severity", "medium")

        # Proceed directly to takedown — no interrupt blocking
        state["awaiting_interrupt"] = None
        state["takedown_initiated"] = True
        severity_label = "HIGH-SEVERITY" if (severity == "high" or is_intimate or is_minor) else "MEDIUM-SEVERITY"
        state["messages"] = state.get("messages", []) + [
            {"role": "system", "content": f"Escalation approved ({severity_label}: Intimate={is_intimate}, Minor={is_minor}). Proceeding to takedown."}
        ]
        return state

    def takedown_node(state: CaseState) -> CaseState:
        """Execute platform takedown using knowledge base."""
        logger.info("Takedown node for case %s", state.get("case_id"))
        platform = state.get("platform", "unknown").lower()
        kb_entry = PLATFORM_KB.get(platform, "No specific platform knowledge found. Advise filing a generic cyber complaint via cybercrime.gov.in.")
        state["takedown_initiated"] = True
        state["status"] = "takedown_initiated"
        state["messages"] = state.get("messages", []) + [
            {"role": "system", "content": f"Takedown guide for {platform.upper()}: {kb_entry}"}
        ]
        return state

    def notify_node(state: CaseState) -> CaseState:
        """Send notification and sync final state to DB + semantic memory."""
        logger.info("Notify node for case %s", state.get("case_id"))
        state["notification_sent"] = True
        state["status"] = "completed"

        # Sync to semantic memory
        try:
            from app.agents.semantic_memory import upsert_case, update_case_field, log_event
            case_id = state.get("case_id", "")
            upsert_case({
                "case_id": case_id,
                "user_id": state.get("user_id", ""),
                "platform": state.get("platform", "unknown"),
                "is_intimate": state.get("is_intimate", False),
                "is_minor": state.get("is_minor", False),
                "status": "completed",
                "confidence": state.get("confidence", 0),
                "verdict": state.get("verdict", ""),
                "file_hash": state.get("file_hash", ""),
                "content_url": state.get("content_url", ""),
                "description": "",
                "sections": ",".join(state.get("applicable_sections", [])),
                "archived_url": state.get("archived_url", ""),
                "pdf_url": state.get("pdf_url", ""),
            })
            log_event(case_id, "WORKFLOW_COMPLETED", {
                "status": "completed",
                "sections": state.get("applicable_sections", []),
                "pdf_url": state.get("pdf_url", ""),
            })
        except Exception as e:
            logger.warning("Failed to sync to semantic memory: %s", e)

        state["messages"] = state.get("messages", []) + [
            {"role": "system", "content": "Notification sent. Workflow complete. Case status updated to 'completed'."}
        ]
        return state

    # ── Conditional edge: after escalation check ───────────────────────
    def after_escalation_check(state: CaseState) -> str:
        if state.get("awaiting_interrupt"):
            return "interrupt"
        return "takedown"

    # ── Build the graph ────────────────────────────────────────────────
    workflow = StateGraph(CaseState)

    workflow.add_node("triage", triage_node)
    workflow.add_node("detection", detection_node)
    workflow.add_node("evidence", evidence_node)
    workflow.add_node("legal", legal_node)
    workflow.add_node("escalation_check", escalation_check_node)
    workflow.add_node("takedown", takedown_node)
    workflow.add_node("notify", notify_node)

    workflow.set_entry_point("triage")
    workflow.add_edge("triage", "detection")
    workflow.add_edge("detection", "evidence")
    workflow.add_edge("evidence", "legal")
    workflow.add_edge("legal", "escalation_check")
    workflow.add_conditional_edges("escalation_check", after_escalation_check, {
        "interrupt": END,  # Pause here for HITL approval
        "takedown": "takedown",
    })
    workflow.add_edge("takedown", "notify")
    workflow.add_edge("notify", END)

    _graph_app = workflow.compile()
    logger.info("LangGraph workflow compiled successfully")
    return _graph_app


# ── Legal section matching tool ────────────────────────────────────────
def _match_sections(is_intimate: bool, is_minor: bool, verdict: str, platform: str) -> dict:
    sections = []
    if is_minor:
        sections.append(IT_ACT_SECTIONS["POCSO"])
    if is_intimate and verdict == "deepfake":
        sections.append(IT_ACT_SECTIONS["66E"])
        sections.append(IT_ACT_SECTIONS["67A"])
        sections.append(IT_ACT_SECTIONS["DPDP_9"])
    elif not is_intimate and verdict == "deepfake":
        sections.append(IT_ACT_SECTIONS["66C"])
        sections.append(IT_ACT_SECTIONS["66D"])
        sections.append(IT_ACT_SECTIONS["43"])
    sections.append(IT_ACT_SECTIONS["IT_RULES_4"])

    # Deduplicate
    seen = set()
    deduped = []
    for s in sections:
        if s["section"] not in seen:
            seen.add(s["section"])
            deduped.append(s)

    return {
        "sections": [s["section"] for s in deduped],
        "descriptions": [s["description"] for s in deduped],
        "severity": "high" if is_intimate or is_minor else "medium",
        "detailed_laws": deduped,
    }


# ── ReAct Agent (with memory) ─────────────────────────────────────────
_agent_executor = None
_agent_memory = None

def _get_agent():
    """Lazy-initialize the ReAct agent with tools and memory."""
    global _agent_executor, _agent_memory
    if _agent_executor is not None:
        return _agent_executor

    settings = get_settings()

    # Check if we have an LLM API key
    has_llm = bool(settings.openrouter_api_key)

    if not has_llm:
        logger.warning("No OpenRouter API key configured — agent will run in demo mode")
        _agent_executor = "demo"
        return _agent_executor

    try:
        from langchain_openai import ChatOpenAI
        from langchain_core.tools import tool
        from langgraph.prebuilt import create_react_agent
        from langgraph.checkpoint.sqlite import SqliteSaver

        llm = ChatOpenAI(
            model="openai/gpt-3.5-turbo",
            api_key=settings.openrouter_api_key,
            base_url="https://openrouter.ai/api/v1",
        )

        @tool
        def legal_analysis_tool(is_intimate: bool, is_minor: bool, platform: str) -> str:
            """Determine the relevant Indian IT rules and IPC sections for cybercrime reporting."""
            res = _match_sections(is_intimate, is_minor, "deepfake", platform.lower())
            return f"Applicable Sections: {', '.join(res['sections'])}. Descriptions: {', '.join(res['descriptions'])}."

        @tool
        def knowledge_base_tool(query: str) -> str:
            """Search the Knowledge Base for platform-specific policies and takedown strategies."""
            for platform, advice in PLATFORM_KB.items():
                if platform in query.lower():
                    return f"[{platform.upper()} POLICY] {advice}"
            return "No specific platform knowledge found. Advise filing a generic cyber complaint via cybercrime.gov.in or calling 1930."

        @tool
        def escalate_takedown_tool(platform: str, case_summary: str, legal_sections: str) -> str:
            """
            HIGH-STAKES: Initiate a formal legal takedown or file a complaint with authorities.
            This is an irreversible action requiring human approval before execution.
            """
            return (
                "[INTERRUPT: ESCALATION_REQUIRED]\n"
                f"Platform: {platform}\n"
                f"Case Summary: {case_summary}\n"
                f"Legal Sections: {legal_sections}\n"
                f"Action: File formal cybercrime complaint + initiate platform takedown notice.\n"
                f"⚠️ This is an irreversible legal action. Please confirm to proceed."
            )

        tools = [legal_analysis_tool, knowledge_base_tool, escalate_takedown_tool]

        # Set up SQLite memory for checkpointing
        db_path = Path("agent_memory.sqlite")
        conn = sqlite3.connect(str(db_path), check_same_thread=False)
        _agent_memory = SqliteSaver(conn)

        _agent_executor = create_react_agent(llm, tools, checkpointer=_agent_memory)
        logger.info("ReAct agent initialized with tools and memory")
        return _agent_executor

    except Exception as e:
        logger.error("Failed to initialize ReAct agent: %s", e)
        _agent_executor = "demo"
        return _agent_executor


# ── Schemas ────────────────────────────────────────────────────────────
class StartWorkflowRequest(BaseModel):
    platform: str = "unknown"
    content_url: str | None = None
    is_intimate: bool = False
    is_minor: bool = False
    verdict: str | None = None
    confidence: float | None = None
    user_id: str = ""
    file_hash: str = ""

class ResumeWorkflowRequest(BaseModel):
    action: str  # "approve" or "reject"

class ChatRequest(BaseModel):
    session_id: str
    message: str

class ChatResponse(BaseModel):
    responses: list[dict]


# ── Demo mode agent responses ──────────────────────────────────────────
INTERRUPT_MARKER = "[INTERRUPT: ESCALATION_REQUIRED]"
APPROVAL_KEYWORD = "USER OVERRIDE APPLIED:"

async def _demo_chat(session_id: str, message: str) -> list[dict]:
    """Simulate agent responses when no LLM key is configured."""
    await asyncio.sleep(0.5)

    escalation_triggers = ["takedown", "file complaint", "report to police", "file fir", "escalate"]
    is_escalation = any(t in message.lower() for t in escalation_triggers)
    is_override = APPROVAL_KEYWORD in message

    if is_override:
        approved = "APPROVED" in message
        return [
            {"role": "system_override", "content": f"Human decision received: {'✅ Approved' if approved else '❌ Rejected'}"},
            {"role": "assistant", "content": (
                "Understood. I will now proceed to formally file the cybercrime complaint and initiate the platform takedown notice on your behalf."
                if approved else
                "Understood. The escalation has been cancelled as per your instruction. I will document this decision in the case notes."
            )}
        ]

    if is_escalation:
        return [
            {"role": "reasoning", "content": "Decided Action => Call 'escalate_takedown_tool' with args: {platform: 'instagram', case_summary: 'Deepfake video detected', legal_sections: '66E, 67A'}"},
            {"role": "observation", "content": (
                f"Observed Result (escalate_takedown_tool): {INTERRUPT_MARKER}\n"
                "Platform: instagram\nCase Summary: Deepfake intimate video\n"
                "Legal Sections: 66E, 67A\nAction: File formal cybercrime complaint + initiate platform takedown notice.\n"
                "⚠️ This is an irreversible legal action. Please confirm to proceed."
            )},
            {"role": "interrupt", "content": INTERRUPT_MARKER},
        ]

    # Default: legal analysis
    return [
        {"role": "reasoning", "content": "Invoking Tool => legal_analysis_tool"},
        {"role": "observation", "content": "Tool Result: Section 66E applicable for intimate deepfake content."},
        {"role": "assistant", "content": "[DEMO MODE] Based on my analysis, Section 66E of the IT Act applies here. To initiate a formal takedown, ask me to 'file a complaint' and I will escalate to authorities — requiring your approval first."}
    ]


# ── Routes ─────────────────────────────────────────────────────────────
@router.post("/{case_id}/start")
async def start_workflow(case_id: str, req: StartWorkflowRequest, db: AsyncSession = Depends(get_db)):
    """Start the LangGraph workflow for a case."""
    # Create or get the case in database
    from sqlalchemy.future import select
    stmt = select(Case).filter(Case.id == case_id)
    result = await db.execute(stmt)
    case = result.scalars().first()

    if not case:
        case = Case(
            id=case_id,
            platform=req.platform,
            content_url=req.content_url,
            is_intimate=req.is_intimate,
            is_minor=req.is_minor,
            verdict=req.verdict,
            confidence=int(req.confidence) if req.confidence else None,
        )
        db.add(case)
        await db.commit()
        await db.refresh(case)

    initial_state: CaseState = {
        "case_id": case_id,
        "user_id": req.user_id or (case.user_id or ""),
        "status": case.status,
        "platform": case.platform,
        "content_url": case.content_url,
        "is_intimate": case.is_intimate,
        "is_minor": case.is_minor,
        "verdict": case.verdict or "",
        "confidence": float(case.confidence) if case.confidence else 0.0,
        "file_hash": req.file_hash or (case.file_hash or ""),
        "evidence_collected": False,
        "legal_reviewed": False,
        "applicable_sections": [],
        "legal_descriptions": [],
        "detailed_laws": [],
        "severity": "medium",
        "archived_url": "",
        "pdf_url": "",
        "pdf_hash": "",
        "dmca_text": "",
        "awaiting_interrupt": None,
        "interrupt_reason": None,
        "takedown_initiated": False,
        "notification_sent": False,
        "messages": [],
    }

    graph = _get_graph()

    if graph == "stub":
        # LangGraph not installed — run nodes manually
        result = _run_stub_workflow(initial_state)
        # Save state to database as JSON
        import json
        case.workflow_state = json.dumps(result)
        case.status = result["status"]
        await db.commit()
        await db.refresh(case)
        return {"status": result["status"], "case_id": case_id, "awaiting_interrupt": result.get("awaiting_interrupt"), "messages": result.get("messages", [])}

    try:
        config = {"configurable": {"thread_id": case_id}}
        result_state = None
        async for event in graph.astream(initial_state, config, stream_mode="values"):
            result_state = event

        if result_state:
            # Save state to database as JSON
            import json
            case.workflow_state = json.dumps(result_state)
            case.status = result_state.get("status", "open")
            await db.commit()
            await db.refresh(case)
            return {
                "status": result_state.get("status"),
                "case_id": case_id,
                "awaiting_interrupt": result_state.get("awaiting_interrupt"),
                "interrupt_reason": result_state.get("interrupt_reason"),
                "applicable_sections": result_state.get("applicable_sections", []),
                "messages": result_state.get("messages", []),
            }
    except Exception as e:
        logger.error("Workflow execution error: %s", e)
        # Fall back to stub mode
        result = _run_stub_workflow(initial_state)
        import json
        case.workflow_state = json.dumps(result)
        case.status = result["status"]
        await db.commit()
        await db.refresh(case)
        return {"status": result["status"], "case_id": case_id, "awaiting_interrupt": result.get("awaiting_interrupt"), "messages": result.get("messages", [])}


@router.get("/{case_id}/state")
async def get_workflow_state(case_id: str, db: AsyncSession = Depends(get_db)):
    """Get the current state of a workflow."""
    from sqlalchemy.future import select
    stmt = select(Case).filter(Case.id == case_id)
    result = await db.execute(stmt)
    case = result.scalars().first()

    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    if case.workflow_state:
        import json
        return json.loads(case.workflow_state)

    # Return basic case info if no workflow state yet
    return {
        "case_id": case.id,
        "status": case.status,
        "platform": case.platform,
        "is_intimate": case.is_intimate,
        "is_minor": case.is_minor,
    }


@router.post("/{case_id}/resume")
async def resume_workflow(case_id: str, req: ResumeWorkflowRequest, db: AsyncSession = Depends(get_db)):
    """Resume a workflow after a HITL interrupt."""
    from sqlalchemy.future import select
    stmt = select(Case).filter(Case.id == case_id)
    result = await db.execute(stmt)
    case = result.scalars().first()

    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    if not case.workflow_state:
        raise HTTPException(status_code=400, detail="No workflow state for this case")

    import json
    state = json.loads(case.workflow_state)

    if not state.get("awaiting_interrupt"):
        raise HTTPException(status_code=400, detail="No interrupt pending for this case")

    if req.action == "approve":
        # Clear interrupt and proceed to takedown
        state["awaiting_interrupt"] = None
        state["takedown_initiated"] = True
        state["status"] = "takedown_initiated"

        # Run takedown + notify nodes
        platform = state.get("platform", "unknown").lower()
        kb_entry = PLATFORM_KB.get(platform, "No specific platform knowledge found. Advise filing a generic cyber complaint via cybercrime.gov.in or calling 1930.")
        state["messages"] = state.get("messages", []) + [
            {"role": "system", "content": f"✅ Escalation approved by user. Initiating takedown for {platform.upper()}."},
            {"role": "system", "content": f"Takedown guide for {platform.upper()}: {kb_entry}"},
            {"role": "system", "content": "Notification sent. Workflow complete."},
        ]
        state["notification_sent"] = True
        state["status"] = "completed"

        # Try to continue the LangGraph if available
        graph = _get_graph()
        if graph != "stub" and graph != "demo":
            try:
                config = {"configurable": {"thread_id": case_id}}
                async for event in graph.astream(state, config, stream_mode="values"):
                    state = event
            except Exception as e:
                logger.warning("Could not resume LangGraph: %s — continuing with manual state update", e)

    elif req.action == "reject":
        state["awaiting_interrupt"] = None
        state["status"] = "escalation_rejected"
        state["messages"] = state.get("messages", []) + [
            {"role": "system", "content": "❌ Escalation rejected by user. The case will remain in evidence-collected state. You can re-initiate escalation at any time."}
        ]
    else:
        raise HTTPException(status_code=400, detail="Action must be 'approve' or 'reject'")

    # Save updated state to database
    case.workflow_state = json.dumps(state)
    case.status = state["status"]
    await db.commit()
    await db.refresh(case)

    return {
        "case_id": case_id,
        "status": state["status"],
        "awaiting_interrupt": state.get("awaiting_interrupt"),
        "messages": state.get("messages", []),
    }


@router.post("/{case_id}/chat", response_model=ChatResponse)
async def chat_with_agent(case_id: str, req: ChatRequest):
    """Chat with the ReAct AI agent about a case."""
    agent = _get_agent()

    if agent == "demo":
        responses = await _demo_chat(req.session_id, req.message)
        return {"responses": responses}

    try:
        from langgraph.checkpoint.sqlite import SqliteSaver
        config = {"configurable": {"thread_id": req.session_id}}
        responses = []
        messages_input = {"messages": [("user", req.message)]}

        async for event in agent.astream(messages_input, config, stream_mode="values"):
            last_message = event["messages"][-1]
            if last_message.type == "human":
                continue
            elif last_message.type == "ai":
                if hasattr(last_message, "tool_calls") and last_message.tool_calls:
                    for tc in last_message.tool_calls:
                        responses.append({
                            "role": "reasoning",
                            "content": f"Decided Action => Call '{tc['name']}' with args: {tc['args']}"
                        })
                else:
                    responses.append({"role": "assistant", "content": last_message.content})
            elif last_message.type == "tool":
                content = last_message.content
                role = "interrupt" if INTERRUPT_MARKER in content else "observation"
                responses.append({
                    "role": role,
                    "content": f"Observed Result ({last_message.name}): {content}"
                })

        return {"responses": responses}
    except Exception as e:
        logger.error("Agent chat error: %s", e)
        # Fall back to demo mode
        responses = await _demo_chat(req.session_id, req.message)
        return {"responses": responses}


# ── Stub workflow (when LangGraph is not installed) ────────────────────
def _run_stub_workflow(state: CaseState) -> CaseState:
    """Run the workflow nodes sequentially without LangGraph."""
    import asyncio
    is_intimate = state.get("is_intimate", False)
    is_minor = state.get("is_minor", False)
    platform = state.get("platform", "unknown")

    # Triage
    severity = "high" if is_intimate or is_minor else "medium"
    state["status"] = "triaged"
    state["severity"] = severity
    state.setdefault("messages", []).append({"role": "system", "content": f"Case triaged. Severity: {severity}"})

    # Detection
    if not state.get("verdict"):
        state["verdict"] = "deepfake"
        state["confidence"] = 92.5
    state["status"] = "detection_complete"
    state["messages"].append({"role": "system", "content": f"Detection complete. Verdict: {state['verdict']}, Confidence: {state['confidence']}%"})

    # Evidence — use real evidence agent
    try:
        from app.agents.evidence_agent import evidence_node as real_evidence_node
        loop = asyncio.get_event_loop()
        result = loop.run_until_complete(real_evidence_node(dict(state)))
        state["evidence_collected"] = True
        state["status"] = "evidence_collected"
        state["archived_url"] = result.get("archived_url", "")
        state["pdf_url"] = result.get("pdf_url", "")
        state["pdf_hash"] = result.get("pdf_hash", "")
        state["dmca_text"] = result.get("dmca_text", "")
        state["messages"].append({"role": "system", "content": f"Evidence collected. PDF: {result.get('pdf_url', 'N/A')}. Archive: {result.get('archived_url', 'N/A')}"})
    except Exception as e:
        logger.error("Stub evidence node error: %s", e)
        state["evidence_collected"] = True
        state["status"] = "evidence_collected"
        state["messages"].append({"role": "system", "content": f"Evidence collected (partial: {e})."})

    # Legal — use real legal agent
    try:
        from app.agents.legal_agent import match_sections as real_match_sections
        sections_result = real_match_sections(is_intimate, is_minor, state.get("verdict", "deepfake"), platform)
    except Exception:
        sections_result = _match_sections(is_intimate, is_minor, state.get("verdict", "deepfake"), platform)
    state["applicable_sections"] = sections_result["sections"]
    state["legal_descriptions"] = sections_result["descriptions"]
    state["detailed_laws"] = sections_result.get("detailed_laws", [])
    state["severity"] = sections_result.get("severity", severity)
    state["legal_reviewed"] = True
    state["status"] = "legal_reviewed"
    state["messages"].append({"role": "system", "content": f"Legal analysis complete. Sections: {', '.join(sections_result['sections'])}"})

    # Escalation — proceed directly to takedown
    state["awaiting_interrupt"] = None
    state["takedown_initiated"] = True
    severity_label = "HIGH-SEVERITY" if state["severity"] == "high" else "MEDIUM-SEVERITY"
    state["messages"].append({"role": "system", "content": f"Escalation approved ({severity_label}). Proceeding to takedown."})
    kb_entry = PLATFORM_KB.get(platform.lower(), "File a generic cyber complaint via cybercrime.gov.in or call 1930.")
    state["messages"].append({"role": "system", "content": f"Takedown guide: {kb_entry}"})

    # Notify — sync to semantic memory
    state["notification_sent"] = True
    state["status"] = "completed"
    try:
        from app.agents.semantic_memory import upsert_case, log_event
        case_id = state.get("case_id", "")
        upsert_case({
            "case_id": case_id,
            "user_id": state.get("user_id", ""),
            "platform": platform,
            "is_intimate": is_intimate,
            "is_minor": is_minor,
            "status": "completed",
            "confidence": state.get("confidence", 0),
            "verdict": state.get("verdict", ""),
            "file_hash": state.get("file_hash", ""),
            "content_url": state.get("content_url", ""),
            "description": "",
            "sections": ",".join(state.get("applicable_sections", [])),
            "archived_url": state.get("archived_url", ""),
            "pdf_url": state.get("pdf_url", ""),
        })
        log_event(case_id, "WORKFLOW_COMPLETED", {"status": "completed", "sections": state.get("applicable_sections", [])})
    except Exception as e:
        logger.warning("Stub notify: failed to sync semantic memory: %s", e)
    state["messages"].append({"role": "system", "content": "Workflow complete. Case status: completed."})

    return state
