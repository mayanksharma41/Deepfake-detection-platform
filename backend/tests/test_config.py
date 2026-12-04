"""
test_config.py — Tests for Pydantic Settings configuration (Dev 3).

Validates:
  - Settings loads without requiring real API keys
  - Default values are reasonable
  - cors_origins property correctly splits comma-separated string
  - consent_required_routes includes expected paths
  - DEMO_OTP default works in non-production
  - Settings is cached (same object returned by get_settings twice)
"""
import pytest


class TestSettingsDefaults:
    def test_settings_loads_without_error(self):
        from app.config import get_settings
        settings = get_settings()
        assert settings is not None

    def test_app_name_set(self):
        from app.config import get_settings
        assert len(get_settings().app_name) > 0

    def test_app_version_set(self):
        from app.config import get_settings
        assert get_settings().app_version  # not empty

    def test_default_port_is_8000(self):
        from app.config import get_settings
        assert get_settings().port == 8000

    def test_demo_otp_is_six_digits(self):
        from app.config import get_settings
        otp = get_settings().demo_otp
        assert otp.isdigit() and len(otp) == 6

    def test_access_token_expire_minutes_positive(self):
        from app.config import get_settings
        assert get_settings().access_token_expire_minutes > 0

    def test_legal_chatbot_system_prompt_not_empty(self):
        from app.config import get_settings
        assert len(get_settings().legal_chatbot_system_prompt) > 100


class TestCORSOrigins:
    def test_cors_origins_is_list(self):
        from app.config import get_settings
        assert isinstance(get_settings().cors_origins, list)

    def test_cors_origins_not_empty(self):
        from app.config import get_settings
        assert len(get_settings().cors_origins) >= 1

    def test_cors_origins_split_correctly(self):
        """The comma-separated allowed_origins must produce correct list."""
        from app.config import Settings
        # Construct a fresh Settings with a custom allowed_origins
        s = Settings(allowed_origins="http://a.com,http://b.com, http://c.com")
        assert "http://a.com" in s.cors_origins
        assert "http://b.com" in s.cors_origins
        assert "http://c.com" in s.cors_origins  # strip whitespace

    def test_cors_single_origin(self):
        from app.config import Settings
        s = Settings(allowed_origins="https://deepguard.ai")
        assert s.cors_origins == ["https://deepguard.ai"]


class TestConsentRequiredRoutes:
    def test_scans_in_list(self):
        from app.config import get_settings
        routes = get_settings().consent_required_routes
        assert any("/scans" in r for r in routes)

    def test_evidence_in_list(self):
        from app.config import get_settings
        routes = get_settings().consent_required_routes
        assert any("/evidence" in r for r in routes)

    def test_notify_in_list(self):
        from app.config import get_settings
        routes = get_settings().consent_required_routes
        assert any("/notify" in r for r in routes)


class TestSettingsCaching:
    def test_get_settings_returns_same_object(self):
        """lru_cache means the same Settings instance is always returned."""
        from app.config import get_settings
        s1 = get_settings()
        s2 = get_settings()
        assert s1 is s2
