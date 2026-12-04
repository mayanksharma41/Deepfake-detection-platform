"""
notification_agent.py — Dev 3 Brevo Email Notification Agent.

Uses the Brevo Transactional Email REST API (v3) — NOT SMTP relay.
The BREVO_API_KEY (xkeysib-...) is for the REST API. SMTP credentials
are a separate, unrelated Brevo feature.

API reference: https://developers.brevo.com/reference/sendtransacemail
Endpoint: POST https://api.brevo.com/v3/smtp/email
Header:   api-key: <BREVO_API_KEY>

All credentials loaded from config (config.py → .env). Nothing hardcoded.
"""
from __future__ import annotations

import asyncio
import logging
import smtplib
from email.message import EmailMessage
from enum import Enum
from pathlib import Path
from typing import Any, Optional

from jinja2 import BaseLoader, Environment

from app.config import get_settings

logger = logging.getLogger("deepguard.notification")

# ─────────────────────────────────────────────────────────────────────────────
# SMTP constants
# ─────────────────────────────────────────────────────────────────────────────
_HTTP_TIMEOUT = 15.0  # seconds

# ─────────────────────────────────────────────────────────────────────────────
# Jinja2 environment
# ─────────────────────────────────────────────────────────────────────────────
_jinja_env = Environment(loader=BaseLoader(), autoescape=True)


def _render(template_str: str, context: dict) -> str:
    return _jinja_env.from_string(template_str).render(**context)


# ─────────────────────────────────────────────────────────────────────────────
# Notification types
# ─────────────────────────────────────────────────────────────────────────────
class NotificationType(str, Enum):
    CASE_CREATED   = "case_created"
    DETECTION_DONE = "detection_done"
    EVIDENCE_READY = "evidence_ready"
    FIR_READY      = "fir_ready"
    FOLLOWUP_24H   = "followup_24h"


# ─────────────────────────────────────────────────────────────────────────────
# Subject lines
# ─────────────────────────────────────────────────────────────────────────────
_SUBJECTS: dict[NotificationType, str] = {
    NotificationType.CASE_CREATED:   "[DeepGuard] Your case has been registered — {{ case_id }}",
    NotificationType.DETECTION_DONE: "[DeepGuard] Analysis complete — {{ verdict | upper }} detected",
    NotificationType.EVIDENCE_READY: "[DeepGuard] Your evidence package is ready — {{ case_id }}",
    NotificationType.FIR_READY:      "[DeepGuard] FIR complaint ready — {{ case_id }}",
    NotificationType.FOLLOWUP_24H:   "[DeepGuard] 24-hour follow-up — Case {{ case_id }}",
}


# ─────────────────────────────────────────────────────────────────────────────
# Shared email CSS
# ─────────────────────────────────────────────────────────────────────────────
_STYLE = """<style>
  body{background:#0D0D0D;color:#F2F0E8;font-family:'IBM Plex Mono',monospace,Arial;margin:0;padding:0}
  .wrap{max-width:600px;margin:0 auto;padding:48px 32px}
  .logo{color:#FFE600;font-size:22px;font-weight:700;letter-spacing:.08em;margin-bottom:32px}
  .badge{display:inline-block;font-size:12px;font-weight:700;padding:6px 16px;letter-spacing:.08em;margin-bottom:24px;border-radius:2px}
  h1{color:#F2F0E8;font-size:24px;font-weight:700;margin:0 0 24px}
  p{color:#888;line-height:1.7}
  strong{color:#F2F0E8}
  .detail{background:#111111;border-left:3px solid #FFE600;padding:14px 18px;margin-bottom:10px}
  .detail-label{color:#666;font-size:11px;letter-spacing:.06em;margin-bottom:4px}
  .detail-value{color:#F2F0E8;font-size:14px}
  .score{font-size:56px;font-weight:700;margin:20px 0;line-height:1}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:20px 0}
  .grid-item{background:#111111;padding:14px 16px}
  .gi-label{color:#666;font-size:11px;margin-bottom:6px}
  .gi-value{font-size:20px;font-weight:700}
  .check{padding:10px 0;border-bottom:1px solid #1a1a1a;font-size:14px;color:#888}
  .check-icon{color:#00C896;font-weight:700;margin-right:8px}
  .step{background:#111111;padding:14px 18px;margin-bottom:10px}
  .step-num{color:#FFE600;font-size:11px;font-weight:700;letter-spacing:.06em;margin-bottom:6px}
  .option{padding:16px;background:#111111;border-left:3px solid #F59E0B;margin-bottom:10px}
  .opt-label{color:#F59E0B;font-size:11px;font-weight:700;letter-spacing:.06em;margin-bottom:6px}
  .cta{display:inline-block;font-weight:700;padding:16px 32px;text-decoration:none;font-size:14px;margin-top:20px;border-radius:2px}
  .warn{color:#FF3B00;font-weight:700;margin-top:12px;font-size:14px}
  .footer{color:#444;font-size:12px;margin-top:40px;border-top:1px solid #1a1a1a;padding-top:20px;line-height:1.7}
</style>"""


# ─────────────────────────────────────────────────────────────────────────────
# HTML templates
# ─────────────────────────────────────────────────────────────────────────────
_TPL_CASE_CREATED = """\
<!DOCTYPE html><html><head><meta charset="utf-8">{{ style }}</head><body>
<div class="wrap">
  <div class="logo">DEEPGUARD AI</div>
  <span class="badge" style="background:#FFE600;color:#000">CASE CREATED</span>
  <h1>Your case has been registered.</h1>
  <p>Case <strong style="color:#FFE600">{{ case_id }}</strong> is now open.
  Upload your evidence file to begin AI analysis.</p>
  <div class="detail"><div class="detail-label">CASE ID</div><div class="detail-value">{{ case_id }}</div></div>
  <div class="detail"><div class="detail-label">CONTENT TYPE</div><div class="detail-value">{{ content_type | upper }}</div></div>
  <div class="detail"><div class="detail-label">PLATFORM</div><div class="detail-value">{{ platform }}</div></div>
  <div class="detail"><div class="detail-label">STATUS</div><div class="detail-value">OPEN — AWAITING UPLOAD</div></div>
  <a class="cta" href="{{ dashboard_url }}" style="background:#FFE600;color:#000">VIEW DASHBOARD →</a>
  <div class="footer">DeepGuard AI · Protecting victims of non-consensual deepfakes.<br>
  Legal basis: DPDP Act 2023. Data retained for maximum 30 days.</div>
</div></body></html>"""

_TPL_DETECTION_DONE = """\
<!DOCTYPE html><html><head><meta charset="utf-8">{{ style }}</head><body>
<div class="wrap">
  <div class="logo">DEEPGUARD AI</div>
  <span class="badge" style="background:{{ verdict_color }};color:#000">ANALYSIS COMPLETE</span>
  <h1>Your deepfake analysis is ready.</h1>
  <div class="score" style="color:{{ verdict_color }}">{{ confidence }}%</div>
  <p>Verdict: <strong style="color:{{ verdict_color }}">{{ verdict | upper }}</strong><br>{{ verdict_description }}</p>
  <div class="grid">
    <div class="grid-item"><div class="gi-label">FACE INCONSISTENCY</div><div class="gi-value">{{ face_score }}%</div></div>
    <div class="grid-item"><div class="gi-label">GAN FINGERPRINT</div><div class="gi-value">{{ gan_score }}%</div></div>
    <div class="grid-item"><div class="gi-label">TEMPORAL ANALYSIS</div><div class="gi-value">{{ temporal_score }}%</div></div>
    <div class="grid-item"><div class="gi-label">METADATA FORENSICS</div><div class="gi-value">{{ metadata_score }}%</div></div>
  </div>
  {% if verdict == "deepfake" %}<p class="warn">⚠ IMMEDIATE ACTION RECOMMENDED — proceed to evidence collection.</p>{% endif %}
  <a class="cta" href="{{ dashboard_url }}" style="background:#FF3B00;color:#fff">COLLECT EVIDENCE →</a>
  <div class="footer">SHA-256: {{ file_hash }}<br>This is an automated message.</div>
</div></body></html>"""

_TPL_EVIDENCE_READY = """\
<!DOCTYPE html><html><head><meta charset="utf-8">{{ style }}</head><body>
<div class="wrap">
  <div class="logo">DEEPGUARD AI</div>
  <span class="badge" style="background:#A855F7;color:#fff">EVIDENCE PACKAGE READY</span>
  <h1>Your legal evidence package is attached.</h1>
  <p>The PDF evidence report for Case <strong style="color:#A855F7">{{ case_id }}</strong> is attached.
  Keep it safe — legally admissible under IT Act 2000 and DPDP Act 2023.</p>
  <div class="check"><span class="check-icon">✓</span>Detection result with confidence score</div>
  <div class="check"><span class="check-icon">✓</span>SHA-256 cryptographic hash</div>
  <div class="check"><span class="check-icon">✓</span>Wayback Machine archived URL</div>
  <div class="check"><span class="check-icon">✓</span>Applicable IT Act sections</div>
  <div class="check"><span class="check-icon">✓</span>Victim statement template</div>
  <a class="cta" href="{{ dashboard_url }}" style="background:#A855F7;color:#fff">PROCEED TO TAKEDOWNS →</a>
  <div class="footer">This evidence PDF is cryptographically sealed.<br>This is an automated message.</div>
</div></body></html>"""

_TPL_FIR_READY = """\
<!DOCTYPE html><html><head><meta charset="utf-8">{{ style }}</head><body>
<div class="wrap">
  <div class="logo">DEEPGUARD AI</div>
  <span class="badge" style="background:#FF3B00;color:#fff">FIR COMPLAINT READY</span>
  <h1>Your cybercrime complaint is attached.</h1>
  <p>Case <strong style="color:#FF3B00">{{ case_id }}</strong> — Pre-filled FIR complaint attached.
  Submit on cybercrime.gov.in.</p>
  <div class="step"><div class="step-num">STEP 1</div>Visit cybercrime.gov.in</div>
  <div class="step"><div class="step-num">STEP 2</div>Click "File a Complaint" → Women / Child Related Crime</div>
  <div class="step"><div class="step-num">STEP 3</div>Upload the evidence PDF from your previous email</div>
  <div class="step"><div class="step-num">STEP 4</div>Use the pre-filled complaint attached here</div>
  <div class="step"><div class="step-num">ALTERNATIVELY</div>Call National Cybercrime Helpline: <strong style="color:#FFE600">1930</strong></div>
  <a class="cta" href="https://cybercrime.gov.in" style="background:#FF3B00;color:#fff" target="_blank">OPEN CYBERCRIME PORTAL →</a>
  <div class="footer">Applicable sections: {{ legal_sections | join(', ') }}<br>
  Nearest cyber cell: {{ cyber_cell_address }}</div>
</div></body></html>"""

_TPL_FOLLOWUP_24H = """\
<!DOCTYPE html><html><head><meta charset="utf-8">{{ style }}</head><body>
<div class="wrap">
  <div class="logo">DEEPGUARD AI</div>
  <span class="badge" style="background:#F59E0B;color:#000">24-HOUR FOLLOW-UP</span>
  <h1>Content status update — Case {{ case_id }}</h1>
  <p>24 hours have passed since your takedown request. If the content is still live, consider these next steps:</p>
  <div class="option"><div class="opt-label">OPTION A</div>Send a formal DMCA notice to the platform's legal team</div>
  <div class="option"><div class="opt-label">OPTION B</div>Connect with a verified cyber lawyer for professional advice</div>
  <div class="option"><div class="opt-label">OPTION C</div>File a police complaint at your nearest cyber cell</div>
  <a class="cta" href="{{ dashboard_url }}" style="background:#F59E0B;color:#000">REVIEW NEXT STEPS →</a>
  <div class="footer">National Cybercrime Helpline: <strong>1930</strong><br>This is an automated follow-up message.</div>
</div></body></html>"""

_TEMPLATES: dict[NotificationType, str] = {
    NotificationType.CASE_CREATED:   _TPL_CASE_CREATED,
    NotificationType.DETECTION_DONE: _TPL_DETECTION_DONE,
    NotificationType.EVIDENCE_READY: _TPL_EVIDENCE_READY,
    NotificationType.FIR_READY:      _TPL_FIR_READY,
    NotificationType.FOLLOWUP_24H:   _TPL_FOLLOWUP_24H,
}


# ─────────────────────────────────────────────────────────────────────────────
# Core send function — uses Brevo REST API with httpx
# ─────────────────────────────────────────────────────────────────────────────
async def _send_via_smtp(
    *,
    to_email: str,
    to_name: str,
    subject: str,
    html_content: str,
    attachment_path: Optional[str] = None,
) -> bool:
    """
    Send via standard SMTP relay.
    """
    settings = get_settings()

    if not settings.smtp_host or not settings.smtp_user or not settings.smtp_password:
        logger.warning("SMTP credentials not fully configured — skipping email to %s", to_email)
        return False

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"{settings.smtp_from_name} <{settings.smtp_from_email}>"
    msg["To"] = f"{to_name} <{to_email}>"
    msg.set_content("Please enable HTML to view this email.")
    msg.add_alternative(html_content, subtype="html")

    if attachment_path:
        path = Path(attachment_path)
        if path.exists():
            with open(path, "rb") as f:
                pdf_data = f.read()
            msg.add_attachment(
                pdf_data,
                maintype="application",
                subtype="pdf",
                filename=path.name,
            )
            logger.debug("Attaching PDF: %s", path.name)
        else:
            logger.warning("Attachment path not found — skipping: %s", attachment_path)

    def _sync_send():
        if settings.smtp_secure:
            server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port)
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port)
            server.starttls()
        
        server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)
        server.quit()

    try:
        await asyncio.to_thread(_sync_send)
        logger.info(
            "Email sent via SMTP: %s → %s",
            to_email,
            subject[:60],
        )
        return True
    except Exception as exc:  # noqa: BLE001
        logger.error("Unexpected error sending email to %s: %s", to_email, exc)
        return False


# ─────────────────────────────────────────────────────────────────────────────
# Public async interface
# ─────────────────────────────────────────────────────────────────────────────
async def send_notification(
    *,
    notification_type: NotificationType,
    to_email: str,
    to_name: str,
    context: dict,
    attachment_path: Optional[str] = None,
) -> bool:
    """
    Send a typed DeepGuard email notification via Brevo REST API.

    Args:
        notification_type: NotificationType enum value.
        to_email:          Recipient email address.
        to_name:           Recipient display name.
        context:           Jinja2 template variables (case_id, verdict, etc.)
        attachment_path:   Optional absolute path to a PDF to attach.

    Returns True on success, False on any failure.
    Never raises — notification failures must not block the workflow.
    """
    # Inject shared CSS into templates
    ctx = {"style": _STYLE, **context}

    try:
        html_content = _render(_TEMPLATES[notification_type], ctx)
        subject = _render(_SUBJECTS[notification_type], context)
    except Exception as exc:
        logger.error("Template render failed for %s: %s", notification_type, exc)
        return False

    return await _send_via_smtp(
        to_email=to_email,
        to_name=to_name,
        subject=subject,
        html_content=html_content,
        attachment_path=attachment_path,
    )
