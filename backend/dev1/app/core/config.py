from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

class Settings(BaseSettings):
    app_name: str = "DeepGuard AI API"
    app_env: str = "development"
    app_version: str = "0.1.0"
    debug: bool = True

    host: str = "127.0.0.1"
    port: int = 8000

    allowed_origins: str = "http://localhost:5173,http://localhost:3000"

    secret_key: str = "change_me_to_a_strong_random_secret_at_least_32_chars"
    access_token_expire_minutes: int = 1440
    guest_token_expire_hours: int = 24

    database_url: str = "sqlite+aiosqlite:///./deepguard.db"

    demo_mode: bool = True
    demo_otp: str = "123456"
    otp_expire_minutes: int = 5
    otp_max_per_phone_per_15min: int = 3

    openrouter_api_key: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_model: str = "google/gemini-flash-1.5"

    gemini_api_key: str = ""

    brevo_api_key: str = ""
    brevo_sender_email: str = "noreply@deepguard.ai"
    brevo_sender_name: str = "DeepGuard AI"

    upload_dir: str = "./uploads"
    pdf_dir: str = "./pdfs"
    max_upload_size_mb: int = 200

    rate_limit_otp_per_15min: int = 3
    rate_limit_upload_per_hour: int = 5
    rate_limit_chat_per_session: int = 20

    sentry_dsn: str = ""

    wayback_api_url: str = "https://web.archive.org/save"
    wayback_timeout_seconds: int = 30

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")
    
    @property
    def cors_origins(self) -> List[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

settings = Settings()
