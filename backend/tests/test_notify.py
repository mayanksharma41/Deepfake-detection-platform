"""
test_notify.py — Tests for the Dev 3 Notification Router.

Uses unittest.mock to patch the Brevo send_notification agent so no
real email is sent during CI.

Covers:
  POST /api/v1/notify/email — valid request (mocked → sent=True)
  POST /api/v1/notify/email — agent returns False (graceful, not 500)
  POST /api/v1/notify/email — missing required fields → 422
  POST /api/v1/notify/email — all 5 notification types accepted
  Unit tests for NotificationType enum values
"""
from unittest.mock import AsyncMock, patch

import pytest


VALID_PAYLOAD = {
    "notification_type": "case_created",   # actual enum value from notification_agent.py
    "to_email": "victim@example.com",
    "to_name": "Priya Sharma",
    "context": {
        "case_id": "abc-123",
        "confidence": 87.5,
        "verdict": "deepfake",
    },
}


# ─────────────────────────────────────────────────────────────────────────────
class TestNotifyEmailEndpoint:
    def test_valid_request_returns_200(self, client):
        with patch(
            "app.routers.notify.send_notification",
            new=AsyncMock(return_value=True),
        ):
            resp = client.post("/api/v1/notify/email", json=VALID_PAYLOAD)
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"

    def test_valid_request_returns_sent_true(self, client):
        with patch(
            "app.routers.notify.send_notification",
            new=AsyncMock(return_value=True),
        ):
            resp = client.post("/api/v1/notify/email", json=VALID_PAYLOAD)
        assert resp.json()["sent"] is True

    def test_response_echoes_notification_type(self, client):
        with patch(
            "app.routers.notify.send_notification",
            new=AsyncMock(return_value=True),
        ):
            resp = client.post("/api/v1/notify/email", json=VALID_PAYLOAD)
        assert resp.json()["notification_type"] == "case_created"

    def test_response_echoes_email(self, client):
        with patch(
            "app.routers.notify.send_notification",
            new=AsyncMock(return_value=True),
        ):
            resp = client.post("/api/v1/notify/email", json=VALID_PAYLOAD)
        assert resp.json()["to_email"] == "victim@example.com"

    def test_agent_failure_returns_200_not_500(self, client):
        """
        Notification failures should NOT raise a 500.
        The workflow must continue even if email fails.
        """
        with patch(
            "app.routers.notify.send_notification",
            new=AsyncMock(return_value=False),
        ):
            resp = client.post("/api/v1/notify/email", json=VALID_PAYLOAD)
        assert resp.status_code == 200
        assert resp.json()["sent"] is False

    def test_missing_to_email_returns_422(self, client):
        bad_payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "to_email"}
        resp = client.post("/api/v1/notify/email", json=bad_payload)
        assert resp.status_code == 422

    def test_missing_notification_type_returns_422(self, client):
        bad_payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "notification_type"}
        resp = client.post("/api/v1/notify/email", json=bad_payload)
        assert resp.status_code == 422

    def test_missing_context_returns_422(self, client):
        bad_payload = {k: v for k, v in VALID_PAYLOAD.items() if k != "context"}
        resp = client.post("/api/v1/notify/email", json=bad_payload)
        assert resp.status_code == 422

    def test_optional_attachment_path_defaults_to_none(self, client):
        """attachment_path is optional — omitting it should not error."""
        payload = {**VALID_PAYLOAD}
        payload.pop("attachment_path", None)
        with patch(
            "app.routers.notify.send_notification",
            new=AsyncMock(return_value=True),
        ):
            resp = client.post("/api/v1/notify/email", json=payload)
        assert resp.status_code == 200


# ─────────────────────────────────────────────────────────────────────────────
class TestAllNotificationTypes:
    """Every notification type the enum defines should be accepted by the endpoint."""

    @pytest.mark.parametrize("ntype", [
        "case_created",
        "detection_done",
        "evidence_ready",
        "fir_ready",
        "followup_24h",
    ])
    def test_notification_type_accepted(self, client, ntype):
        payload = {**VALID_PAYLOAD, "notification_type": ntype}
        with patch(
            "app.routers.notify.send_notification",
            new=AsyncMock(return_value=True),
        ):
            resp = client.post("/api/v1/notify/email", json=payload)
        assert resp.status_code == 200, (
            f"Notification type '{ntype}' was rejected: {resp.text}"
        )

    def test_invalid_notification_type_rejected(self, client):
        payload = {**VALID_PAYLOAD, "notification_type": "made_up_type"}
        with patch(
            "app.routers.notify.send_notification",
            new=AsyncMock(return_value=True),
        ):
            resp = client.post("/api/v1/notify/email", json=payload)
        assert resp.status_code == 422, (
            "Unknown notification_type should be rejected with 422"
        )


# ─────────────────────────────────────────────────────────────────────────────
class TestNotificationAgent:
    """Unit tests for the notification agent module itself."""

    def test_notification_type_enum_has_case_created(self):
        from app.agents.notification_agent import NotificationType
        assert hasattr(NotificationType, "CASE_CREATED") or \
               "case_created" in [e.value for e in NotificationType]

    def test_notification_type_enum_has_five_types(self):
        from app.agents.notification_agent import NotificationType
        assert len(list(NotificationType)) == 5

    def test_send_notification_is_async(self):
        """send_notification must be an async function."""
        import asyncio
        from app.agents.notification_agent import send_notification
        assert asyncio.iscoroutinefunction(send_notification)
