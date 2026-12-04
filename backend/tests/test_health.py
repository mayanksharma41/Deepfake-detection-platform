"""
test_health.py — Tests for health-check endpoints.

Covers:
  GET /health                → 200, status=ok, version + env fields present
  GET /health/db             → 200, placeholder DB response
  GET /docs                  → 200, Swagger UI served
"""


# ─────────────────────────────────────────────────────────────────────────────
class TestHealthEndpoints:
    def test_health_returns_ok(self, client):
        """Basic health probe must always return 200 with status=ok."""
        resp = client.get("/health")
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}: {resp.text}"
        data = resp.json()
        assert data["status"] == "ok", f"Expected status=ok, got: {data}"

    def test_health_contains_version(self, client):
        """Health response must include version and env fields."""
        data = client.get("/health").json()
        assert "version" in data, "Missing 'version' field in /health response"
        assert "env" in data, "Missing 'env' field in /health response"

    def test_health_env_is_test(self, client):
        """APP_ENV should be 'test' in this set-up."""
        data = client.get("/health").json()
        assert data["env"] == "test"

    def test_health_db_returns_200(self, client):
        """DB health check placeholder must also return 200."""
        resp = client.get("/health/db")
        assert resp.status_code == 200

    def test_swagger_docs_available(self, client):
        """OpenAPI docs must be served at /docs."""
        resp = client.get("/docs")
        assert resp.status_code == 200
        assert "swagger" in resp.text.lower() or "openapi" in resp.text.lower()
