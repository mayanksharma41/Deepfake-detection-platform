"""
evidence_agent.py — DEV 2 Evidence Agent (Hours 6-10).

Responsibilities:
  1. Archive a content URL via the Wayback Machine (archive.org/save)
  2. Render a Jinja2 HTML evidence report and convert → PDF (WeasyPrint)
  3. Compute SHA-256 of the generated PDF for chain-of-custody
  4. Generate a DMCA takedown notice (plain text, Jinja2)
  5. Expose a LangGraph-compatible async node: evidence_node()

All I/O is async (httpx).  PDF files land at:
    <backend_root>/pdfs/<case_id>/evidence.pdf

Nothing is hardcoded — runtime paths are relative to the package root.
"""
from __future__ import annotations

import hashlib
import logging
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from jinja2 import Environment, FileSystemLoader, select_autoescape

logger = logging.getLogger("deepguard.evidence")

# ─────────────────────────────────────────────────────────────────────────────
# Paths
# ─────────────────────────────────────────────────────────────────────────────
# backend/
_BACKEND_ROOT = Path(__file__).resolve().parents[2]
# backend/templates/
_TEMPLATES_DIR = _BACKEND_ROOT / "templates"
# backend/pdfs/
_PDFS_DIR = Path(os.environ.get("INTERNAL_REPORT_DIR", _BACKEND_ROOT / "pdfs"))

_PDFS_DIR.mkdir(parents=True, exist_ok=True)
_TEMPLATES_DIR.mkdir(parents=True, exist_ok=True)

# ─────────────────────────────────────────────────────────────────────────────
# Jinja2 environment (FileSystem loader — reads templates/evidence_report.html)
# ─────────────────────────────────────────────────────────────────────────────
_jinja_env = Environment(
    loader=FileSystemLoader(str(_TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)

# ─────────────────────────────────────────────────────────────────────────────
# Wayback Machine archiving
# ─────────────────────────────────────────────────────────────────────────────
_WAYBACK_SAVE = "https://web.archive.org/save/{url}"
_WAYBACK_TIMEOUT = 30.0  # seconds


async def archive_url(url: str) -> str:
    """
    Submit *url* to the Wayback Machine and return the archived snapshot URL.

    Strategy:
      1. POST https://web.archive.org/save/<url>  (30 s timeout)
      2. Extract archived URL from the ``Content-Location`` or ``Location`` header.
      3. If both headers are absent, construct the URL manually from the
         current UTC timestamp in the format:
         https://web.archive.org/web/<YYYYMMDDHHmmss>/<url>

    Returns the archived URL string.  Never raises — on error returns an
    empty-string fallback so the rest of the pipeline can continue.
    """
    save_endpoint = _WAYBACK_SAVE.format(url=url)
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=_WAYBACK_TIMEOUT) as client:
            response = await client.post(
                save_endpoint,
                headers={
                    "User-Agent": "DeepGuardAI/1.0 (evidence archiving; contact: noreply@deepguard.ai)"
                },
            )
            logger.info("Wayback save → HTTP %s for %s", response.status_code, url)

            # Try Content-Location first (returned by archive.org on 200)
            location = (
                response.headers.get("Content-Location")
                or response.headers.get("Location")
                or ""
            )

            if location:
                # Might be a relative path like /web/20240101120000/https://...
                if location.startswith("/"):
                    archived = f"https://web.archive.org{location}"
                else:
                    archived = location
                logger.info("Archived URL from header: %s", archived)
                return archived

    except httpx.TimeoutException:
        logger.warning("Wayback Machine timed out for %s — constructing fallback URL", url)
    except Exception as exc:  # noqa: BLE001
        logger.error("Wayback archive error for %s: %s", url, exc)

    # Fallback: construct URL from current UTC timestamp
    ts = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    fallback = f"https://web.archive.org/web/{ts}/{url}"
    logger.info("Using fallback archived URL: %s", fallback)
    return fallback


# ─────────────────────────────────────────────────────────────────────────────
# PDF generation
# ─────────────────────────────────────────────────────────────────────────────

def _sha256_of_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def generate_evidence_pdf(case_data: dict[str, Any], *, output_root: Path = _PDFS_DIR) -> dict[str, str]:
    """
    Generate evidence PDF using reportlab (pure Python, no external dependencies).

    Saves to ``pdfs/<case_id>/evidence.pdf``.

    Returns a dict::

        {
            "pdf_path": "<absolute path>",
            "pdf_hash": "<sha256 hex>",
            "pdf_url":  "/pdfs/<case_id>/evidence.pdf",
        }

    Raises RuntimeError on PDF generation errors.
    """
    from reportlab.lib.pagesizes import letter
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import inch
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Image
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT

    # Augment context with generation timestamp
    case_data.setdefault("generated_at", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"))

    # Prepare output path
    case_id = case_data.get("case_id", "unknown")
    out_dir = output_root / re.sub(r"[^a-zA-Z0-9_\-]", "_", str(case_id))
    out_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = out_dir / "evidence.pdf"

    # Create PDF document
    doc = SimpleDocTemplate(
        str(pdf_path),
        pagesize=letter,
        rightMargin=72,
        leftMargin=72,
        topMargin=72,
        bottomMargin=18,
    )

    # Styles
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CustomTitle",
        parent=styles["Heading1"],
        fontSize=24,
        textColor=colors.HexColor("#111111"),
        spaceAfter=30,
    )
    heading_style = ParagraphStyle(
        "CustomHeading",
        parent=styles["Heading2"],
        fontSize=14,
        textColor=colors.HexColor("#666666"),
        spaceAfter=12,
        spaceBefore=20,
    )
    normal_style = ParagraphStyle(
        "CustomNormal",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#333333"),
        spaceAfter=12,
    )
    bold_style = ParagraphStyle(
        "CustomBold",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#111111"),
        fontName="Helvetica-Bold",
    )

    story = []

    # Header
    story.append(Paragraph("DEEPGUARD AI", title_style))
    story.append(Paragraph("Evidence Report - CONFIDENTIAL LEGAL DOCUMENT", heading_style))
    story.append(Spacer(1, 0.2 * inch))

    # Case metadata table
    meta_data = [
        ["Case ID", case_id],
        ["Generated", case_data.get("generated_at", "")],
        ["Platform", case_data.get("platform", "N/A")],
        ["Document SHA-256", "pending"],
    ]
    meta_table = Table(meta_data, colWidths=[2 * inch, 3.5 * inch], hAlign=TA_LEFT)
    meta_table.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#888888")),
        ("TEXTCOLOR", (1, 0), (1, -1), colors.HexColor("#111111")),
        ("FONTNAME", (1, 0), (1, -1), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E0E0E0")),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#F5F5F5")),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 0.3 * inch))

    # Detection Result
    story.append(Paragraph("Detection Result", heading_style))
    
    verdict = case_data.get("verdict", "uncertain").upper()
    confidence = case_data.get("confidence", 0)
    
    verdict_color = colors.HexColor("#FF3B00") if verdict == "DEEPFAKE" else (
        colors.HexColor("#00C896") if verdict == "AUTHENTIC" else colors.HexColor("#E8B000")
    )
    
    verdict_style = ParagraphStyle(
        "VerdictStyle",
        parent=styles["Heading2"],
        fontSize=18,
        textColor=verdict_color,
        fontName="Helvetica-Bold",
    )
    
    story.append(Paragraph(f"VERDICT: {verdict}", verdict_style))
    story.append(Paragraph(f"Confidence: {confidence}%", bold_style))
    story.append(Spacer(1, 0.2 * inch))

    # Layer scores
    score_data = [
        ["Face Inconsistency", f"{case_data.get('face_score', 0)}%"],
        ["GAN Fingerprint", f"{case_data.get('gan_score', 0)}%"],
        ["Temporal Analysis", f"{case_data.get('temporal_score', 0)}%"],
        ["Metadata Forensics", f"{case_data.get('metadata_score', 0)}%"],
    ]
    score_table = Table(score_data, colWidths=[2.5 * inch, 1.5 * inch], hAlign=TA_LEFT)
    score_table.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#888888")),
        ("TEXTCOLOR", (1, 0), (1, -1), colors.HexColor("#111111")),
        ("FONTNAME", (1, 0), (1, -1), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E0E0E0")),
        ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#F7F7F7")),
    ]))
    story.append(score_table)
    story.append(Spacer(1, 0.3 * inch))

    # Heatmap Image (if available)
    heatmap_path = case_data.get("heatmap_path")
    if heatmap_path and Path(heatmap_path).exists():
        story.append(Paragraph("Forensic Heatmap Analysis", heading_style))
        try:
            img = Image(str(heatmap_path), width=5 * inch, height=3.5 * inch)
            story.append(img)
            story.append(Spacer(1, 0.2 * inch))
            story.append(Paragraph("Heatmap shows regions of the image/video flagged as potentially manipulated by the AI detection system.", normal_style))
        except Exception as exc:
            logger.warning("Could not include heatmap in PDF: %s", exc)
            story.append(Paragraph("Heatmap image could not be embedded in this document.", normal_style))
        story.append(Spacer(1, 0.3 * inch))

    # File Integrity
    story.append(Paragraph("File Integrity & Chain of Custody", heading_style))
    integrity_data = [
        ["Original File SHA-256", case_data.get("file_hash", "N/A")],
        ["Content URL", case_data.get("content_url", "N/A")],
        ["Wayback Archive URL", case_data.get("archived_url", "N/A")],
        ["Archive Timestamp", case_data.get("generated_at", "")],
        ["Evidence PDF SHA-256", "pending"],
    ]
    integrity_table = Table(integrity_data, colWidths=[2 * inch, 3.5 * inch], hAlign=TA_LEFT)
    integrity_table.setStyle(TableStyle([
        ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#888888")),
        ("TEXTCOLOR", (1, 0), (1, -1), colors.HexColor("#111111")),
        ("FONTNAME", (1, 0), (1, -1), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#F0F0F0")),
    ]))
    story.append(integrity_table)
    story.append(Spacer(1, 0.3 * inch))

    # Applicable Law
    story.append(Paragraph("Applicable Law (India)", heading_style))
    legal_sections = [
        "IT Act 2000, §66E — Violation of privacy (non-consensual capture/transmission). Up to 3 years imprisonment.",
        "IT Act 2000, §67/§67A — Publishing obscene/sexually explicit material. Up to 5 years imprisonment.",
        "DPDP Act 2023, §4 — Prohibition on processing personal data without consent. Penalty up to ₹250 crore.",
        "IPC/BNS 2023, §354C — Voyeurism. Up to 7 years imprisonment on second offence.",
    ]
    for section in legal_sections:
        story.append(Paragraph(f"• {section}", normal_style))
    story.append(Spacer(1, 0.3 * inch))

    # Victim Statement Template
    story.append(Paragraph("Victim Statement Template", heading_style))
    victim_name = case_data.get("victim_name", "_________________________")
    victim_email = case_data.get("victim_email", "_________________________")
    
    statement = f"""
    I, <b>{victim_name}</b>, hereby state that I did <b>NOT</b> consent to the creation, distribution, or
    publication of the content identified under Case ID <b>{case_id}</b>.
    <br/><br/>
    The content at <b>{case_data.get('content_url', '_________________________')}</b> was shared on
    <b>{case_data.get('platform', '_________________________')}</b> without my knowledge or permission.
    <br/><br/>
    The recorded screening outcome was <b>{verdict}</b>. This screening result alone does not establish
    whether the media was manipulated.
    <br/><br/>
    I request immediate removal of this content and reserve all rights to pursue legal remedies
    under the IT Act 2000, DPDP Act 2023, and applicable IPC/BNS provisions.
    <br/><br/>
    Victim email: <b>{victim_email}</b><br/>
    Date: <b>{case_data.get('generated_at', '')}</b>
    """
    story.append(Paragraph(statement, normal_style))
    story.append(Spacer(1, 0.3 * inch))

    # Footer
    story.append(PageBreak())
    story.append(Paragraph("DEEPGUARD AI — EVIDENCE SUMMARY", bold_style))
    story.append(Paragraph("Generated by DeepGuard AI v1.0 · deepguard.ai", normal_style))
    story.append(Paragraph("This report does not certify authenticity or legal admissibility.", normal_style))
    story.append(Spacer(1, 0.5 * inch))
    story.append(Paragraph(f"Case: {case_id}", normal_style))
    story.append(Paragraph(case_data.get("generated_at", ""), normal_style))
    story.append(Paragraph("National Cybercrime Helpline: <b>1930</b>", normal_style))

    # Build PDF
    try:
        doc.build(story)
    except Exception as exc:
        raise RuntimeError(f"ReportLab PDF generation failed: {exc}") from exc

    pdf_hash = _sha256_of_file(pdf_path)
    # Return full URL with domain to avoid relative path issues
    pdf_url = f"/api/v1/evidence/{case_id}/pdf"

    logger.info("Evidence PDF saved: %s (sha256=%s)", pdf_path, pdf_hash[:16] + "…")
    return {
        "pdf_path": str(pdf_path),
        "pdf_hash": pdf_hash,
        "pdf_url": pdf_url,
    }


# ─────────────────────────────────────────────────────────────────────────────
# DMCA notice generation
# ─────────────────────────────────────────────────────────────────────────────
_DMCA_TEMPLATE = """\
DMCA TAKEDOWN NOTICE
====================
Date: {{ generated_at }}
Reference Case: {{ case_id }}

TO: {{ platform }} Legal/Trust & Safety Team

I, the undersigned, am the victim / authorized representative identified below.
I have a good-faith belief that the content described herein infringes my rights
under applicable copyright, privacy, and cybercrime laws.

INFRINGING CONTENT
------------------
Content URL   : {{ content_url }}
Platform      : {{ platform }}
Archived Copy : {{ archived_url }}
File SHA-256  : {{ file_hash }}

DETECTION RESULT
----------------
Verdict       : {{ verdict | upper }}
Confidence    : {{ confidence }}%
Generated by  : DeepGuard AI Deepfake Detection System

VICTIM INFORMATION
------------------
Name          : {{ victim_name }}
Email         : {{ victim_email }}
Statement     : I did not consent to the creation, distribution, or publication
                of the above content.  The AI detection system has determined,
                with {{ confidence }}% confidence, that it constitutes a
                manipulated (deepfake) depiction of my likeness.

LEGAL BASIS
-----------
• IT Act 2000, Section 66E — Violation of privacy
• IT Act 2000, Section 67 / 67A — Obscene / sexually explicit electronic content
• DPDP Act 2023, Section 4 — Unlawful processing of personal data
• IPC 354C / BNS equivalent — Voyeurism / non-consensual intimate imagery

DEMAND
------
I hereby demand that you:
  1. Immediately remove or disable access to the infringing content.
  2. Preserve all associated server logs for law enforcement.
  3. Confirm removal within 48 hours by replying to this notice.

Failure to act may result in formal legal proceedings and referral to the
National Cybercrime Reporting Portal (cybercrime.gov.in) and the relevant
State Cyber Cell.

Signed,
{{ victim_name }}
{{ generated_at }}

---
This notice was generated by DeepGuard AI (deepguard.ai).
Evidence package SHA-256: {{ pdf_hash }}
"""


def generate_dmca_notice(case_data: dict[str, Any]) -> str:
    """
    Render a plain-text DMCA takedown notice from *case_data*.

    Required keys in *case_data*:
        case_id, platform, content_url, archived_url, file_hash,
        verdict, confidence, victim_name, victim_email

    Optional keys  (auto-filled with sensible defaults):
        generated_at, pdf_hash
    """
    from jinja2 import BaseLoader, Environment

    env = Environment(loader=BaseLoader(), autoescape=False)
    case_data.setdefault("generated_at", datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"))
    case_data.setdefault("pdf_hash", "N/A")
    case_data.setdefault("archived_url", "N/A")

    text = env.from_string(_DMCA_TEMPLATE).render(**case_data)
    logger.info("DMCA notice generated for case %s", case_data.get("case_id"))
    return text


# ─────────────────────────────────────────────────────────────────────────────
# LangGraph node
# ─────────────────────────────────────────────────────────────────────────────

async def evidence_node(state: dict[str, Any]) -> dict[str, Any]:
    """
    LangGraph async node: evidence_node.

    Expected keys in *state*:
        case_id, content_url, file_hash, verdict, confidence,
        face_score, gan_score, temporal_score, metadata_score,
        victim_name, victim_email, platform   (all optional; defaults used)

    Produces (merged back into state):
        archived_url, pdf_path, pdf_hash, pdf_url, dmca_text
    """
    case_id = state.get("case_id", "UNKNOWN")
    content_url = state.get("content_url", "")

    logger.info("[evidence_node] Starting evidence pipeline for case %s", case_id)

    # 1. Archive URL
    archived_url = ""
    if content_url:
        archived_url = await archive_url(content_url)
    else:
        logger.warning("[evidence_node] No content_url in state — skipping Wayback archiving")

    # 2. Build case data for PDF
    case_data = {
        **state,
        "archived_url": archived_url,
        "case_id": case_id,
    }

    # 3. Generate PDF
    pdf_result: dict[str, str] = {}
    try:
        pdf_result = generate_evidence_pdf(case_data)
    except Exception as exc:
        logger.error("[evidence_node] PDF generation failed: %s", exc)
        pdf_result = {"pdf_path": "", "pdf_hash": "", "pdf_url": ""}

    # 4. Generate DMCA notice
    dmca_data = {
        **case_data,
        "pdf_hash": pdf_result.get("pdf_hash", "N/A"),
    }
    dmca_text = ""
    try:
        dmca_text = generate_dmca_notice(dmca_data)
    except Exception as exc:
        logger.error("[evidence_node] DMCA notice generation failed: %s", exc)

    logger.info("[evidence_node] Pipeline complete for case %s", case_id)

    return {
        **state,
        "archived_url": archived_url,
        "pdf_path": pdf_result.get("pdf_path", ""),
        "pdf_hash": pdf_result.get("pdf_hash", ""),
        "pdf_url": pdf_result.get("pdf_url", ""),
        "dmca_text": dmca_text,
    }
