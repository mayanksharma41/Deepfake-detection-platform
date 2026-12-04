"""
notify.py — Dev 3 Notification Router.

Endpoints:
  POST /api/v1/notify/email — trigger a specific email notification
"""
from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr

from app.agents.notification_agent import NotificationType, send_notification

logger = logging.getLogger("deepguard.notify")

router = APIRouter(prefix="/notify", tags=["Notifications"])


class EmailRequest(BaseModel):
    notification_type: NotificationType
    to_email: str  # Using str instead of EmailStr to avoid email-validator dep
    to_name: str
    context: dict
    attachment_path: str | None = None


class EmailResponse(BaseModel):
    sent: bool
    notification_type: str
    to_email: str


@router.post("/email", response_model=EmailResponse)
async def trigger_email(req: EmailRequest) -> EmailResponse:
    """
    Trigger a specific email notification.
    Called by the LangGraph workflow nodes after each step.
    """
    sent = await send_notification(
        notification_type=req.notification_type,
        to_email=req.to_email,
        to_name=req.to_name,
        context=req.context,
        attachment_path=req.attachment_path,
    )

    if not sent:
        logger.warning("Email notification failed: %s → %s", req.notification_type, req.to_email)
        # Don't raise — notification failure should not block the workflow

    return EmailResponse(
        sent=sent,
        notification_type=req.notification_type,
        to_email=req.to_email,
    )
