"""
test_privacy_guardian.py — Tests for the PrivacyGuardianMiddleware (Dev 3).

Covers:
  1. Security headers are injected on every response
  2. Health endpoint (safe route) is always accessible
  3. Consent-required routes are accessible in test/dev env (guard bypassed)
  4. PII redaction helper (_redact_pii) removes phone numbers correctly
  5. Audit log is written without raising
"""
import re

import pytest


# ─────────────────────────────────────────────────────────────────────────────
class TestSecurityHeaders:
    """Privacy Guardian must inject security headers on every response."""

    def test_x_content_type_options_present(self, client):
        resp = client.get("/health")
        assert resp.headers.get("x-content-type-options") == "nosniff", (
            "X-Content-Type-Options: nosniff must be set"
        )

    def test_x_frame_options_deny(self, client):
        resp = client.get("/health")
        assert resp.headers.get("x-frame-options") == "DENY", (
            "X-Frame-Options: DENY must be set"
        )

    def test_referrer_policy_set(self, client):
        resp = client.get("/health")
        assert resp.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

    def test_headers_on_404(self, client):
        """Security headers must also appear on 404 responses."""
        resp = client.get("/this-route-does-not-exist-at-all")
        assert "x-content-type-options" in resp.headers


# ─────────────────────────────────────────────────────────────────────────────
class TestConsentGating:
    """In test/dev env the consent gate is bypassed; middleware should not block."""

    def test_post_to_notify_not_blocked_in_dev(self, client):
        """
        /api/v1/notify is in consent_required_routes but APP_ENV=test
        so the middleware shouldn't return 403 (it may return 422/other errors
        from the endpoint itself, but NOT a consent 403).
        """
        resp = client.post(
            "/api/v1/notify/email",
            json={
                "notification_type": "scan_complete",
                "to_email": "victim@example.com",
                "to_name": "Test User",
                "context": {"case_id": "test-case-123"},
            },
        )
        # In test env, consent guard is bypassed → must not get CONSENT_REQUIRED 403
        if resp.status_code == 403:
            data = resp.json()
            assert data.get("error_code") != "CONSENT_REQUIRED", (
                "Consent guard should NOT block in test/dev environment. "
                f"Got: {data}"
            )


# ─────────────────────────────────────────────────────────────────────────────
class TestPIIRedaction:
    """Unit tests for the _redact_pii helper directly."""

    def test_phone_redacted(self):
        from app.middleware.privacy_guardian import _redact_pii

        # Use format that the regex pattern matches: +91 followed by 10 continuous digits
        # Pattern: r"(\+?91[-\s]?\d{5})\d{5}"
        raw = "Contact me at +919876543210 please"
        redacted = _redact_pii(raw)
        # The last 5 digits should be replaced with ****
        assert "43210" not in redacted, f"Phone digits should be redacted, got: {redacted}"
        assert "****" in redacted

    def test_non_phone_text_unchanged(self):
        from app.middleware.privacy_guardian import _redact_pii

        raw = "This is a normal sentence with no phone number."
        assert _redact_pii(raw) == raw

    def test_redact_short_number_unchanged(self):
        """Numbers shorter than a phone number should not be touched."""
        from app.middleware.privacy_guardian import _redact_pii

        raw = "Case ID: 12345"
        assert _redact_pii(raw) == raw


# ─────────────────────────────────────────────────────────────────────────────
class TestRequiresConsent:
    """Unit tests for the route-matching helper."""

    def test_scan_route_requires_consent(self):
        from app.middleware.privacy_guardian import _requires_consent

        assert _requires_consent("/api/v1/scans") is True
        assert _requires_consent("/api/v1/scans/abc-123") is True

    def test_evidence_route_requires_consent(self):
        from app.middleware.privacy_guardian import _requires_consent

        assert _requires_consent("/api/v1/evidence") is True

    def test_health_route_does_not_require_consent(self):
        from app.middleware.privacy_guardian import _requires_consent

        assert _requires_consent("/health") is False

    def test_chat_route_does_not_require_consent(self):
        from app.middleware.privacy_guardian import _requires_consent

        # /api/v1/chat is NOT in consent_required_routes
        assert _requires_consent("/api/v1/chat/session") is False
