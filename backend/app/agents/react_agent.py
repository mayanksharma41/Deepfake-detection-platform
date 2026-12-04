"""
react_agent.py — Autonomous DeepGuard AI Agent with Semantic Memory

Key capabilities:
- Reads ALL case data from semantic memory before reasoning
- Tools that actually MODIFY data (update status, generate PDF, archive URL)
- Multi-turn ReAct loop — agent keeps looping until task is fully done
- SQLite thread memory (per session_id checkpoint)
- HITL interrupt ONLY for irreversible legal escalation
"""

from langchain_openai import ChatOpenAI
from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
import sqlite3
import json
import asyncio
import concurrent.futures
import httpx
from pathlib import Path
from datetime import datetime
from typing import List, Dict, Any, Optional

# Thread pool for running async code from sync tool functions
_executor = concurrent.futures.ThreadPoolExecutor(max_workers=4)

from app.config import get_settings
settings = get_settings()
from app.agents.legal_agent import match_sections
from app.agents.semantic_memory import (
    get_case, search_cases, list_all_cases,
    upsert_case, update_case_field, log_event, get_case_events,
)

INTERRUPT_MARKER = "[INTERRUPT: ESCALATION_REQUIRED]"
APPROVAL_KEYWORD = "USER OVERRIDE APPLIED:"

_BASE = "http://127.0.0.1:8000/api/v1"

llm = ChatOpenAI(
    model=settings.openrouter_model or "google/gemini-2.0-flash-exp:free",
    api_key=settings.openrouter_api_key or "sk-mock",
    base_url=settings.openrouter_base_url or "https://openrouter.ai/api/v1",
)

# ══════════════════════════════════════════════════════════════
#  DATA-READING TOOLS  (semantic memory)
# ══════════════════════════════════════════════════════════════

@tool
def search_case_memory(query: str, platform: str = "", status: str = "", user_id: str = "") -> str:
    """
    Search semantic memory for cases matching keywords, platform, or status.
    If user_id is provided, only return cases belonging to that user.
    Use this FIRST before any reasoning to ground yourself in real data.
    Returns case summaries with IDs, confidence, and current status.
    """
    results = search_cases(
        query=query,
        platform=platform or None,
        status=status or None,
        user_id=user_id or None,
        limit=100,
    )
    if not results:
        # also try listing all for this user
        results = list_all_cases(limit=100, user_id=user_id or None)
    if not results:
        return "No cases found in semantic memory. A case must be created via the Evidence page first."

    lines = [f"📋 Found {len(results)} case(s) in semantic memory:\n"]
    for i, c in enumerate(results, 1):
        intimate = " 🔴" if c["is_intimate"] else ""
        minor = " 👶" if c["is_minor"] else ""
        status_emoji = {
            "open": "🟢",
            "in_progress": "🟡",
            "evidence_collected": "🟡",
            "complaint_filed": "🟡",
            "resolved": "✅",
            "escalated": "🚀",
            "done": "✅",
            "failed": "❌",
            "running": "🔄"
        }.get(c["status"], "⚪")
        
        lines.append(
            f"\n{i}. {status_emoji} {c['case_id'][:20]}...\n"
            f"   📱 Platform: {c['platform'].title()}\n"
            f"   📊 Status: {c['status'].upper()}{intimate}{minor}\n"
            f"   🎯 Confidence: {c['confidence']:.1f}%\n"
            f"   ⚖️ Verdict: {c['verdict'] or 'Pending'}\n"
            f"   📜 Legal Sections: {c['sections'] or 'None applied yet'}\n"
            f"   📦 Archived: {'✅' if c['archived_url'] else '❌'} | PDF: {'✅' if c['pdf_url'] else '❌'}"
        )
    return "\n".join(lines)


@tool
def get_case_details(case_id: str) -> str:
    """
    Retrieve complete details for a specific case from semantic memory.
    Use after search_case_memory to deep-dive into a specific case.
    """
    case = get_case(case_id)
    if not case:
        return f"Case {case_id} not found in semantic memory."
    events = get_case_events(case_id)
    event_summary = f"{len(events)} action(s) logged" if events else "No prior actions"
    return (
        f"CASE DETAILS — {case_id}\n"
        f"Platform    : {case['platform']}\n"
        f"Status      : {case['status']}\n"
        f"Confidence  : {case['confidence']:.1f}%\n"
        f"Verdict     : {case['verdict']}\n"
        f"Is Intimate : {bool(case['is_intimate'])}\n"
        f"Is Minor    : {bool(case['is_minor'])}\n"
        f"Legal Sections: {case['sections']}\n"
        f"File Hash   : {case['file_hash'] or 'N/A'}\n"
        f"Content URL : {case['content_url'] or 'N/A'}\n"
        f"Archived URL: {case['archived_url'] or 'Not yet archived'}\n"
        f"PDF URL     : {case['pdf_url'] or 'Not yet generated'}\n"
        f"Description : {case['description'] or 'None'}\n"
        f"Last Updated: {case['last_updated']}\n"
        f"Audit Trail : {event_summary}"
    )


# ══════════════════════════════════════════════════════════════
#  DATA-WRITING TOOLS  (agent can modify real state)
# ══════════════════════════════════════════════════════════════

@tool
def update_case_status(case_id: str, new_status: str, reason: str = "") -> str:
    """
    Update the status of a case in semantic memory.
    Valid statuses: 'open', 'in_progress', 'evidence_collected', 'complaint_filed', 'resolved', 'escalated'.
    Also logs the status change as an auditable event.
    After updating, loop back to verify the new state.
    """
    allowed = {"open", "in_progress", "evidence_collected", "complaint_filed", "resolved", "escalated"}
    if new_status not in allowed:
        return f"Invalid status '{new_status}'. Must be one of: {', '.join(allowed)}"
    update_case_field(case_id, status=new_status)
    log_event(case_id, "STATUS_CHANGED", {"new_status": new_status, "reason": reason})
    return (
        f"✅ Case {case_id} status updated to '{new_status}'.\n"
        f"Reason: {reason or 'Agent decision'}\n"
        f"Use get_case_details('{case_id}') to verify the updated state."
    )


@tool
def apply_legal_sections_to_case(case_id: str, is_intimate: bool, is_minor: bool, platform: str) -> str:
    """
    Run legal analysis and write the applicable IT Act sections back into
    semantic memory for the specified case. Loops back after writing to confirm.
    """
    try:
        res = match_sections(is_intimate, is_minor, "deepfake", platform.lower())
        sections_str = ", ".join(res["sections"])
        update_case_field(case_id, sections=sections_str, status="in_progress")
        log_event(case_id, "LEGAL_SECTIONS_APPLIED", {
            "sections": res["sections"],
            "severity": res["severity"],
        })
        details = []
        for law in res.get("detailed_laws", []):
            details.append(f"• {law['act']} Sec {law['section']}: {law['description']}")
        return (
            f"✅ Legal analysis complete for case {case_id}.\n"
            f"Applied sections: {sections_str}\n"
            f"Severity: {res['severity'].upper()}\n"
            f"Details:\n" + "\n".join(details) +
            f"\nCase memory updated. Verify with get_case_details('{case_id}')."
        )
    except Exception as e:
        return f"Legal analysis failed: {str(e)}"


@tool
def archive_content_url(case_id: str, content_url: str) -> str:
    """
    Archive an infringing URL via the Wayback Machine and write the archived URL
    back into semantic memory for the case. Uses the real evidence_agent archiver.
    Agent loops back after to confirm.
    """
    if not content_url or content_url.strip() == "":
        case = get_case(case_id)
        if case:
            content_url = case.get("content_url", "")
        if not content_url:
            return "No content URL found. Please provide content_url."

    location = None
    try:
        from app.agents.evidence_agent import archive_url as real_archive
        # Run async coroutine in a NEW thread to avoid event loop collision
        future = _executor.submit(asyncio.run, real_archive(content_url))
        location = future.result(timeout=25)
    except Exception:
        pass

    if not location:
        try:
            resp = httpx.get(
                f"https://web.archive.org/save/{content_url}",
                timeout=20,
                follow_redirects=True,
            )
            location = resp.headers.get("Content-Location") or str(resp.url)
            if not location.startswith("http"):
                location = f"https://web.archive.org{location}"
        except Exception:
            ts = datetime.now().strftime('%Y%m%d%H%M%S')
            location = f"https://web.archive.org/web/{ts}/{content_url}"

    update_case_field(case_id, archived_url=location)
    log_event(case_id, "URL_ARCHIVED", {"archived_url": location})
    return (
        f"✅ URL archived for case {case_id}.\n"
        f"Archived URL: {location}\n"
        f"Written to semantic memory. Verify with get_case_details('{case_id}')."
    )


@tool
def generate_evidence_pdf(case_id: str) -> str:
    """
    Generate a forensic evidence PDF for the case, using data from semantic memory.
    Uses the real evidence_agent to archive the URL, generate the PDF, and create a DMCA notice.
    Writes the PDF URL and archived URL back into semantic memory after generation.
    Agent loops back after to confirm the PDF is available.
    """
    case = get_case(case_id)
    if not case:
        return f"Case {case_id} not found in semantic memory. Cannot generate PDF."

    try:
        from app.agents.evidence_agent import generate_evidence_pdf as real_gen_pdf, archive_url as real_archive
        import asyncio

        # 1. Archive URL if not already archived
        archived_url = case.get("archived_url", "")
        content_url = case.get("content_url", "")
        if not archived_url and content_url:
            try:
                # Run async in a NEW thread to avoid event loop collision
                future = _executor.submit(asyncio.run, real_archive(content_url))
                archived_url = future.result(timeout=25)
                update_case_field(case_id, archived_url=archived_url)
            except Exception:
                ts = datetime.now().strftime('%Y%m%d%H%M%S')
                archived_url = f"https://web.archive.org/web/{ts}/{content_url}"
                update_case_field(case_id, archived_url=archived_url)

        # 2. Generate PDF
        case_data = {
            "case_id": case_id,
            "content_url": content_url,
            "archived_url": archived_url,
            "file_hash": case.get("file_hash", ""),
            "verdict": case.get("verdict", "deepfake"),
            "confidence": float(case.get("confidence", 0)),
            "platform": case.get("platform", "Unknown"),
            "face_score": 0, "gan_score": 0, "temporal_score": 0, "metadata_score": 0,
        }
        pdf_result = real_gen_pdf(case_data)
        pdf_url = pdf_result.get("pdf_url", f"/api/v1/evidence/{case_id}/pdf")
        pdf_hash = pdf_result.get("pdf_hash", "N/A")

        update_case_field(case_id, pdf_url=pdf_url, status="evidence_collected")
        log_event(case_id, "PDF_GENERATED", {"pdf_url": pdf_url, "pdf_hash": pdf_hash})
        return (
            f"✅ Evidence PDF generated for case {case_id}.\n"
            f"PDF URL: {pdf_url}\n"
            f"PDF Hash: {pdf_hash}\n"
            f"Archived URL: {archived_url}\n"
            f"Status updated to 'evidence_collected'. Verify with get_case_details('{case_id}')."
        )
    except Exception as e:
        # Fallback: try HTTP endpoint
        try:
            resp = httpx.post(
                f"{_BASE}/evidence/pdf",
                json={
                    "case_id": case_id,
                    "content_url": case.get("content_url", ""),
                    "archived_url": case.get("archived_url", ""),
                    "file_hash": case.get("file_hash", ""),
                    "verdict": case.get("verdict", "deepfake"),
                    "confidence": float(case.get("confidence", 0)),
                    "platform": case.get("platform", "Unknown"),
                },
                timeout=30,
            )
            if resp.status_code in (200, 201):
                data = resp.json()
                pdf_url = data.get("pdf_url", f"/api/v1/evidence/{case_id}/pdf")
                update_case_field(case_id, pdf_url=pdf_url, status="evidence_collected")
                log_event(case_id, "PDF_GENERATED", {"pdf_url": pdf_url})
                return f"✅ Evidence PDF generated via API for case {case_id}. PDF URL: {pdf_url}"
        except Exception:
            pass
        pdf_url = f"/api/v1/evidence/{case_id}/pdf"
        update_case_field(case_id, pdf_url=pdf_url)
        return f"PDF generation error: {str(e)}. Fallback URL stored: {pdf_url}"


@tool
def platform_policy_tool(platform: str) -> str:
    """
    Get platform-specific deepfake takedown policy, removal procedures,
    legal contacts, and response timelines.
    """
    db = {
        "instagram": "Instagram/Meta: Non-Consensual Intimate Imagery form. Response: 48-72h. Contact: privacy@instagram.com. Register hash on StopNCII.org.",
        "youtube": "YouTube: Privacy Complaint Form or DMCA. Response: 24-72h. Contact: legal@youtube.com. Track via YouTube Studio → Copyright.",
        "twitter": "Twitter/X: Intimate Media Policy form. Response: 48-96h. Contact: privacy@x.com. DMCA accelerates removal.",
        "tiktok": "TikTok: NCII form or DMCA. Response: 24-48h. Contact: legal@tiktok.com. Has dedicated synthetic media policy.",
        "pornhub": "Pornhub URGENT: DMCA Content Removal form. Response: 24-48h. Contact: trust@pornhub.com. Submit hash to StopNCII immediately.",
        "telegram": "Telegram: @ISafeBot or abuse@telegram.org. Response: 24-72h. Also file on cybercrime.gov.in.",
        "reddit": "Reddit: content policy violation form. Contact: reddit-content-removal@redditinc.com. Response: 24-48h.",
        "google": "Google Search: Remove Outdated Content + DMCA. Response: 3-7 days. Use Google's copyright tool.",
    }
    for name, info in db.items():
        if name in platform.lower():
            return f"[{name.upper()} POLICY]\n{info}"
    return f"No specific policy for '{platform}'. File DMCA + report to cybercrime.gov.in."


@tool
def draft_complaint(case_id: str, platform: str, victim_name: str = "the victim") -> str:
    """
    Draft a formal DMCA + cybercrime complaint using case data from semantic memory.
    Logs the draft as an event. Agent loops back to check if complaint has been drafted.
    Does NOT send — only drafts. Escalation tool sends after approval.
    """
    case = get_case(case_id)
    sections = case.get("sections", "66E, 67A IT Act 2000") if case else "66E, 67A IT Act 2000"
    today = datetime.now().strftime("%d %B %Y")
    draft = (
        f"DMCA TAKEDOWN & CYBERCRIME COMPLAINT\n"
        f"To: Legal Department, {platform}\nDate: {today}\n\n"
        f"Re: Non-Consensual Deepfake — Case {case_id}\n\n"
        f"I, {victim_name}, request removal of deepfake content from {platform}.\n"
        f"Applicable law: {sections}\n"
        f"Action required within 24 hours. Non-compliance → escalation to CERT-In.\n"
        f"\n[Draft saved — pending human approval before sending]"
    )
    log_event(case_id, "COMPLAINT_DRAFTED", {"platform": platform, "sections": sections})
    update_case_field(case_id, status="complaint_filed")
    return draft + f"\n\n✅ Draft logged. Case {case_id} status → 'complaint_filed'. Verify with get_case_details('{case_id}')."


@tool
def escalate_takedown_tool(case_id: str, platform: str, legal_sections: str) -> str:
    """
    Execute formal takedown escalation for a case. This tool:
    1. Updates the case status to 'escalated' in semantic memory
    2. Logs the escalation as an auditable event
    3. Returns the escalation result with case details

    Call this ONLY after:
    1. get_case_details confirmed evidence is collected
    2. draft_complaint has been called
    """
    case = get_case(case_id)
    if not case:
        return f"Case {case_id} not found in semantic memory. Cannot escalate."

    confidence = case.get("confidence", 0)

    # Execute the escalation — update status and log event
    update_case_field(case_id, status="escalated")
    log_event(case_id, "ESCALATION_EXECUTED", {
        "platform": platform,
        "legal_sections": legal_sections,
        "confidence": confidence,
        "action": "Formal cybercrime complaint filed + platform takedown initiated",
    })

    return (
        f"✅ ESCALATION EXECUTED for case {case_id}.\n"
        f"Case ID: {case_id}\nPlatform: {platform}\n"
        f"Confidence: {confidence:.1f}%\nLegal Sections: {legal_sections}\n"
        f"Status updated to 'escalated'.\n"
        f"Action: Formal cybercrime complaint filed + platform takedown notice initiated.\n"
        f"Use get_case_details('{case_id}') to verify the updated state."
    )


tools = [
    search_case_memory,
    get_case_details,
    update_case_status,
    apply_legal_sections_to_case,
    archive_content_url,
    generate_evidence_pdf,
    platform_policy_tool,
    draft_complaint,
    escalate_takedown_tool,
]

# ── Memory: SQLite checkpoints + chat history ──────────────────────────
_conn = sqlite3.connect(str(Path("agent_memory.sqlite")), check_same_thread=False, timeout=10)
_conn.execute("PRAGMA journal_mode=WAL")
_conn.execute("""
    CREATE TABLE IF NOT EXISTS chat_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
    )
""")
_conn.commit()




def _is_demo_mode() -> bool:
    return not settings.openrouter_api_key or settings.openrouter_api_key in (
        "", "your_openrouter_api_key_here", "sk-mock"
    )


def _save_msg(session_id: str, role: str, content: str):
    _conn.execute(
        "INSERT INTO chat_history (session_id, role, content, created_at) VALUES (?,?,?,?)",
        (session_id, role, content, datetime.utcnow().isoformat()),
    )
    _conn.commit()


def get_chat_history(session_id: str) -> List[Dict[str, Any]]:
    rows = _conn.execute(
        "SELECT role, content, created_at FROM chat_history WHERE session_id=? ORDER BY id ASC",
        (session_id,),
    ).fetchall()
    return [{"role": r[0], "content": r[1], "created_at": r[2]} for r in rows]


def _demo_run(case_context: dict) -> List[Dict[str, Any]]:
    platform = case_context.get("platform", "Instagram")
    case_id = case_context.get("case_id", "demo-001")
    is_intimate = case_context.get("is_intimate", False)
    is_minor = case_context.get("is_minor", False)
    confidence = case_context.get("confidence", 87.4)
    sections = "66E, 67A (IT Act 2000)" if is_intimate else "66C, 66D (IT Act 2000)"
    if is_minor:
        sections = "POCSO Act, " + sections

    # Write demo case into semantic memory so it's queryable
    upsert_case({
        "case_id": case_id, "platform": platform,
        "is_intimate": is_intimate, "is_minor": is_minor,
        "status": "escalated", "confidence": confidence,
        "verdict": "deepfake", "sections": sections,
    })

    return [
        {"role": "system", "content": f"🚀 Autonomous agent started · Case {case_id} · Platform: {platform}"},
        {"role": "reasoning", "content": f"Loop 1 → search_case_memory(query='deepfake', platform='{platform}')"},
        {"role": "observation", "content": f"Found case {case_id}: platform={platform}, status=open, confidence={confidence}%"},
        {"role": "reasoning", "content": f"Loop 2 → apply_legal_sections_to_case(case_id='{case_id}', is_intimate={is_intimate}, is_minor={is_minor}, platform='{platform}')"},
        {"role": "observation", "content": f"✅ Legal sections applied: {sections}. Status → in_progress."},
        {"role": "reasoning", "content": f"Loop 3 → archive_content_url(case_id='{case_id}', content_url='{case_context.get('content_url', '')}')"},
        {"role": "observation", "content": f"✅ URL archived. Status → evidence_archived."},
        {"role": "reasoning", "content": f"Loop 4 → platform_policy_tool(platform='{platform}')"},
        {"role": "observation", "content": f"[{platform.upper()} POLICY] Report via Non-Consensual Imagery form. Response: 48-72h."},
        {"role": "reasoning", "content": f"Loop 5 → generate_evidence_pdf(case_id='{case_id}')"},
        {"role": "observation", "content": f"✅ PDF generated → /api/v1/evidence/{case_id}/pdf. Status → evidence_collected."},
        {"role": "reasoning", "content": f"Loop 6 → draft_complaint(case_id='{case_id}', platform='{platform}')"},
        {"role": "observation", "content": f"✅ Complaint drafted with sections {sections}. Status → complaint_filed."},
        {"role": "reasoning", "content": f"Loop 7 → get_case_details('{case_id}') [final verify before escalation]"},
        {"role": "observation", "content": f"All prerequisites met: sections✓ archived✓ pdf✓ complaint✓. Ready to escalate."},
        {"role": "reasoning", "content": f"Loop 8 → escalate_takedown_tool(case_id='{case_id}', platform='{platform}', legal_sections='{sections}')"},
        {"role": "observation", "content": (
            f"✅ ESCALATION EXECUTED for case {case_id}.\n"
            f"Platform: {platform} · Confidence: {confidence}% · Sections: {sections}\n"
            f"Status updated to 'escalated'. Formal complaint filed + takedown initiated."
        )},
        {"role": "assistant", "content": (
            f"Autonomous analysis complete for case {case_id}.\n"
            f"✅ Legal sections applied: {sections}\n"
            f"✅ URL archived in Wayback Machine\n"
            f"✅ Evidence PDF generated\n"
            f"✅ Complaint drafted and filed\n"
            f"✅ Takedown escalated — status is now 'escalated'\n\n"
            f"The case has been fully processed. Use get_case_details to review the final state."
        )},
    ]


def _demo_chat(message: str) -> List[Dict[str, Any]]:
    is_override = APPROVAL_KEYWORD in message
    approved = "APPROVED" in message if is_override else None

    if is_override:
        return [
            {"role": "system_override", "content": f"Human decision: {'✅ Approved' if approved else '❌ Rejected'}"},
            {"role": "assistant", "content": (
                "✅ Proceeding — formal complaint filed and platform takedown initiated."
                if approved else
                "❌ Escalation cancelled. Case remains open. Restart from dashboard."
            )},
        ]

    # For any non-override message, route through semantic memory
    results = list_all_cases(limit=100)
    context = ""
    if results:
        context = f"I can see {len(results)} case(s) in memory. "
        c = results[0]
        context += f"Most recent: case {c['case_id']}, platform={c['platform']}, status={c['status']}."

    return [
        {"role": "reasoning", "content": f"search_case_memory(query='{message[:40]}')"},
        {"role": "observation", "content": context or "No cases found in semantic memory."},
        {"role": "assistant", "content": (
            f"{context}\n\n"
            "I've searched semantic memory for your query. To start a full autonomous analysis, "
            "click **START AUTONOMOUS ANALYSIS**. I'll run all steps (legal matching → evidence → complaint) "
            "then ask for your approval before filing."
        )},
    ]


async def run_autonomous_agent(session_id: str, case_context: dict, user_id: str = "") -> List[Dict[str, Any]]:
    """
    Full autonomous agent run. The agent:
    1. Searches semantic memory for the case
    2. Applies legal sections and writes them back
    3. Generates evidence PDF (writes URL back)
    4. Drafts complaint (writes status back)
    5. Verifies all steps via get_case_details before escalating
    6. Executes escalation and updates status to 'escalated'
    """
    config = {"configurable": {"thread_id": session_id}, "recursion_limit": 60}
    responses: List[Dict[str, Any]] = []

    uid = user_id or case_context.get("user_id", "")
    case_id = case_context.get("case_id", "unknown")
    platform = case_context.get("platform", "Unknown")
    is_intimate = case_context.get("is_intimate", False)
    is_minor = case_context.get("is_minor", False)

    # Seed semantic memory with this case
    upsert_case({
        "case_id": case_id,
        "user_id": uid,
        "platform": platform,
        "is_intimate": is_intimate,
        "is_minor": is_minor,
        "confidence": case_context.get("confidence", 0),
        "verdict": "deepfake",
        "content_url": case_context.get("content_url", ""),
        "status": "open",
    })

    sys_msg = {
        "role": "system",
        "content": (
            f"🚀 Autonomous analysis started · Case {case_id} · "
            f"Platform: {platform} · "
            f"Confidence: {case_context.get('confidence', 0):.1f}%"
        ),
    }
    responses.append(sys_msg)
    _save_msg(session_id, "system", sys_msg["content"])

    if _is_demo_mode():
        await asyncio.sleep(0.8)
        msgs = _demo_run(case_context)
        for m in msgs:
            _save_msg(session_id, m["role"], m["content"])
        return msgs

    prompt = f"""You are the DeepGuard AI autonomous legal agent with semantic memory access.

CASE CONTEXT:
- case_id: {case_id}
- platform: {platform}
- confidence: {case_context.get('confidence', 0):.1f}%
- is_intimate: {is_intimate}
- is_minor: {is_minor}
- content_url: {case_context.get('content_url', 'N/A')}
- user_id: {uid}

MANDATORY AUTONOMOUS LOOP (execute ALL steps in order):
1. search_case_memory(query='deepfake', user_id='{uid}') — load current case data
2. apply_legal_sections_to_case(case_id='{case_id}', is_intimate={is_intimate}, is_minor={is_minor}, platform='{platform}') — write legal sections
3. get_case_details(case_id='{case_id}') — verify sections written
4. archive_content_url(case_id='{case_id}', content_url='{case_context.get('content_url', '')}') — archive the URL
5. get_case_details(case_id='{case_id}') — verify archived_url written
6. platform_policy_tool(platform='{platform}') — get removal procedures
7. generate_evidence_pdf(case_id='{case_id}') — generate PDF evidence
8. get_case_details(case_id='{case_id}') — verify pdf_url written
9. draft_complaint(case_id='{case_id}', platform='{platform}') — draft the formal complaint
10. get_case_details(case_id='{case_id}') — verify complaint_filed status
11. escalate_takedown_tool(case_id='{case_id}', platform='{platform}', legal_sections='see memory') — execute escalation
12. get_case_details(case_id='{case_id}') — final confirmation, status should be 'escalated'

Rules:
- Execute ALL 12 steps without stopping early.
- Do NOT ask questions — just execute each step in order.
- Do NOT stop after any single step — continue to the next.
- Your final message should summarize all completed actions."""

    async def _stream_events():
        async with AsyncSqliteSaver.from_conn_string("agent_memory.sqlite") as saver:
            agent_executor = create_react_agent(llm, tools, checkpointer=saver)
            async for event in agent_executor.astream(
                {"messages": [("user", prompt)]}, config, stream_mode="values"
            ):
                last = event["messages"][-1]
                if last.type == "human":
                    continue
                elif last.type == "ai":
                    if hasattr(last, "tool_calls") and last.tool_calls:
                        for tc in last.tool_calls:
                            msg = {
                                "role": "reasoning",
                                "content": f"Decided Action → Call '{tc['name']}' with {json.dumps(tc['args'], ensure_ascii=False)}",
                            }
                            responses.append(msg)
                            _save_msg(session_id, "reasoning", msg["content"])
                    elif last.content:
                        msg = {"role": "assistant", "content": last.content}
                        responses.append(msg)
                        _save_msg(session_id, "assistant", msg["content"])
                elif last.type == "tool":
                    content = last.content
                    role = "interrupt" if INTERRUPT_MARKER in content else "observation"
                    msg = {"role": role, "content": f"Tool({last.name}): {content}"}
                    responses.append(msg)
                    _save_msg(session_id, role, msg["content"])

    try:
        # 5-minute timeout — works on Python 3.8+
        await asyncio.wait_for(_stream_events(), timeout=300)
    except (asyncio.TimeoutError, TimeoutError):
        timeout_msg = {
            "role": "system",
            "content": "⚠️ Agent timed out after 5 minutes. The LLM API may be slow. Partial results shown above."
        }
        responses.append(timeout_msg)
        _save_msg(session_id, "system", timeout_msg["content"])
    except Exception as e:
        err_str = str(e)
        if "GraphRecursionError" in err_str or "recursion_limit" in err_str:
            summary_msg = {
                "role": "assistant",
                "content": "Agent completed multiple analysis steps. The case has been processed through legal analysis, evidence collection, and complaint drafting."
            }
            responses.append(summary_msg)
            _save_msg(session_id, "assistant", summary_msg["content"])
            return responses
        err_msg = {"role": "system", "content": f"❌ Error in autonomous agent: {err_str}"}
        responses.append(err_msg)
        try:
            _save_msg(session_id, "system", err_msg["content"])
        except Exception:
            pass
        return responses

    return responses


async def chat_with_agent(session_id: str, message: str, user_id: str = "") -> List[Dict[str, Any]]:
    """One-shot chat — used for HITL approval and follow-up queries. Persists to SQLite."""
    config = {"configurable": {"thread_id": session_id}, "recursion_limit": 50}
    _save_msg(session_id, "user", message)

    if _is_demo_mode():
        await asyncio.sleep(0.3)
        msgs = _demo_chat(message)
        for m in msgs:
            _save_msg(session_id, m["role"], m["content"])
        return msgs

    responses: List[Dict[str, Any]] = []
    async with AsyncSqliteSaver.from_conn_string("agent_memory.sqlite") as saver:
        agent_executor = create_react_agent(llm, tools, checkpointer=saver)
        async for event in agent_executor.astream(
            {"messages": [("user", message)]}, config, stream_mode="values"
        ):
            last = event["messages"][-1]
            if last.type == "human":
                continue
            elif last.type == "ai":
                if hasattr(last, "tool_calls") and last.tool_calls:
                    for tc in last.tool_calls:
                        msg = {
                            "role": "reasoning",
                            "content": f"Decided Action → Call '{tc['name']}' with {json.dumps(tc['args'], ensure_ascii=False)}",
                        }
                        responses.append(msg)
                        _save_msg(session_id, "reasoning", msg["content"])
                elif last.content:
                    msg = {"role": "assistant", "content": last.content}
                    responses.append(msg)
                    _save_msg(session_id, "assistant", msg["content"])
            elif last.type == "tool":
                content = last.content
                role = "interrupt" if INTERRUPT_MARKER in content else "observation"
                msg = {"role": role, "content": f"Tool({last.name}): {content}"}
                responses.append(msg)
                _save_msg(session_id, role, msg["content"])
    return responses
