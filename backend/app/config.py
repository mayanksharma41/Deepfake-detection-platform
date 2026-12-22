"""
config.py — Pydantic Settings for DeepGuard AI Backend.
All sensitive values are loaded from .env — nothing is hardcoded here.
"""
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # ── App ──────────────────────────────────────────
    app_name: str = "DeepGuard AI API"
    app_env: str = "development"
    lightweight_scanner: bool = False
    app_version: str = "0.1.0"

    # ── Server ───────────────────────────────────────
    host: str = "127.0.0.1"
    port: int = 8000

    # ── CORS ─────────────────────────────────────────
    allowed_origins: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",")]

    # ── Security ─────────────────────────────────────
    secret_key: str = "change_me_to_a_strong_random_secret"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 10080  # 7 days

    # ── Database ──────────────────────────────────────
    database_url: str = ""
    database_migration_target: str = ""
    pause_database_writes: bool = False

    # ── External APIs ─────────────────────────────────
    gemini_api_key: str = ""
    openrouter_api_key: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_model: str = "google/gemini-2.0-flash-001"
    brevo_api_key: str = ""

    # ── SMTP / Brevo relay ────────────────────────────
    # These map to the SMTP_* vars already in your .env
    smtp_host: str = "smtp-relay.brevo.com"
    smtp_port: int = 2525
    smtp_secure: bool = False        # False = STARTTLS on 2525/587; True = SSL on 465
    smtp_user: str = ""              # Brevo SMTP login (xxxxx@smtp-brevo.com)
    smtp_password: str = ""          # If blank, falls back to brevo_api_key at send time
    smtp_from_email: str = "noreply@deepguard.ai"
    smtp_from_name: str = "DeepGuard AI"
    admin_email: str = ""            # Admin notification recipient (ADMIN_EMAIL in .env)

    # ── Demo / Dev helpers ────────────────────────────
    demo_otp: str = "123456"  # Used when app_env != "production"

    # ── Privacy / Audit ───────────────────────────────
    # Routes that require consent_given = true in workflow state
    consent_required_routes: list[str] = [
        "/api/v1/scans",
        "/api/v1/evidence",
        "/api/v1/legal",
        "/api/v1/notify",
    ]

    # ── Legal Chatbot system prompt (override in .env if needed) ──────
    legal_chatbot_system_prompt: str = """You are DeepGuard's legal assistant for Indian cybercrime victims.
You ONLY answer questions about:
- IT Act 2000 (sections 43, 66C, 66D, 66E, 67, 67A, 67B)
- DPDP Act 2023 (sections 4, 9)
- IPC 354C, 509
- BNS 2023 (relevant sections)
- How to file FIR on cybercrime.gov.in
- How to request content takedowns
- How to find cyber lawyers in India

Rules:
- Always empathetic, never alarming
- If question is outside scope: redirect to relevant authority
- Cite specific section numbers always
- If user language is Hindi: respond in Hindi
- Never give advice that requires a lawyer's judgment
- Always add: "This is legal information, not legal advice. Consult a qualified cyber lawyer for your specific situation."
"""


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance. Call this everywhere instead of instantiating Settings()."""
    return Settings()
