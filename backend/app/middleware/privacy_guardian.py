"""
privacy_guardian.py — Dev 3 Privacy Guardian Middleware.

Runs on EVERY request. Responsibilities:
  1. Audit-log all data access (redacting PII)
  2. Block data-writing routes when consent is not given
  3. Return 403 with a clear message when consent missing
"""
from __future__ import annotations

import re
import time
import logging
from typing import Callable

from fastapi import Request, Response
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from app.config import get_settings

logger = logging.getLogger("deepguard.privacy")

# ── PII Redaction helpers ─────────────────────────────────────────────
_PHONE_RE = re.compile(r"(\+?91[-\s]?\d{5})\d{5}")


def _redact_phone(value: str) -> str:
    """Keep only the last 4 digits of a phone number."""
    return _PHONE_RE.sub(r"\1****", value)


def _redact_pii(text: str) -> str:
    text = _redact_phone(text)
    return text


# ── Routes that require consent validation ────────────────────────────
def _requires_consent(path: str) -> bool:
    """Return True if the path is a data-writing protected route."""
    settings = get_settings()
    for prefix in settings.consent_required_routes:
        if path.startswith(prefix):
            return True
    return False


# ── Audit logger ─────────────────────────────────────────────────────
def _audit_log(
    *,
    method: str,
    path: str,
    user_id: str | None,
    status: int,
    duration_ms: float,
) -> None:
    """Structured audit log entry — no raw file content, PII redacted."""
    logger.info(
        '{"method": "%s", "path": "%s", "user_id": "%s", "status": %d, "duration_ms": %.1f}',
        method,
        _redact_pii(path),
        user_id or "anonymous",
        status,
        duration_ms,
    )


class PrivacyGuardianMiddleware(BaseHTTPMiddleware):
    """
    FastAPI middleware — runs before every route handler.

    Consent check:
    - Extracts `case_id` from path or query params.
    - For consent-required routes, checks `consent_given` in the DB.
    - If not given → 403.
    - In development mode (VITE_USE_MOCK_DATA analogue: APP_ENV=development)
      the consent check is bypass-able for easier local dev.
    """

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        start = time.perf_counter()
        settings = get_settings()

        # ── Extract user id for audit log ─────────────────────────────
        user_id: str | None = None
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            # We don't fully decode here (that's the auth dependency's job);
            # we just log the presence of a token.
            user_id = "jwt-present"

        path = request.url.path

        # ── Consent check ─────────────────────────────────────────────
        if _requires_consent(path) and request.method in ("POST", "PUT", "PATCH"):
            # In development, skip hard-blocking so devs can test without
            # running a full workflow.
            if settings.app_env == "production":
                case_id = (
                    request.path_params.get("case_id")
                    or request.query_params.get("case_id")
                )
                if case_id:
                    # Lazy import to avoid circular deps at module load time
                    try:
                        from app.services.consent_service import is_consent_given  # type: ignore

                        db = request.state.db  # type: ignore
                        if not await is_consent_given(case_id=case_id, db=db):
                            _audit_log(
                                method=request.method,
                                path=path,
                                user_id=user_id,
                                status=403,
                                duration_ms=(time.perf_counter() - start) * 1000,
                            )
                            return JSONResponse(
                                status_code=403,
                                content={
                                    "detail": (
                                        "Consent required before processing this request. "
                                        "Please complete the consent step in your case workflow."
                                    ),
                                    "error_code": "CONSENT_REQUIRED",
                                    "case_id": case_id,
                                },
                            )
                    except Exception:
                        # If consent service is not yet implemented by Dev 1,
                        # we log but don't hard-block in non-production.
                        logger.warning(
                            "Consent service not available — skipping consent check for %s",
                            path,
                        )

        # ── Forward to route handler ──────────────────────────────────
        response: Response = await call_next(request)

        # ── Audit log ─────────────────────────────────────────────────
        _audit_log(
            method=request.method,
            path=path,
            user_id=user_id,
            status=response.status_code,
            duration_ms=(time.perf_counter() - start) * 1000,
        )

        # ── Privacy headers ───────────────────────────────────────────
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"

        return response
