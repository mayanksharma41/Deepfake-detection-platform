"""
conftest.py — Shared pytest fixtures for DeepGuard AI backend tests.

Sets up an ASGI TestClient using the real FastAPI app with forced
APP_ENV=test so production-only guards never accidentally block tests.
"""
import os
import pytest

# Force test environment BEFORE importing the app so pydantic-settings picks it up
os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("SECRET_KEY", "test_secret_key_not_for_production")
os.environ.setdefault("GEMINI_API_KEY", "")   # blank → Gemini calls will be mocked
os.environ.setdefault("BREVO_API_KEY", "")    # blank → email calls will be mocked
os.environ.setdefault("DATABASE_URL", "")

from fastapi.testclient import TestClient
from main import app  # noqa: E402  (import after env vars)


@pytest.fixture(scope="session")
def client() -> TestClient:
    """Synchronous ASGI test client — reused for the whole test session."""
    with TestClient(app, raise_server_exceptions=True) as c:
        yield c
