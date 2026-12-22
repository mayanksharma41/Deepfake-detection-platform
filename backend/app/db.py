"""
db.py — DeepGuard AI Database Setup.

Uses SQLAlchemy async with Neon PostgreSQL connection.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    String,
    Boolean,
    Integer,
    LargeBinary,
    ForeignKey,
    Text,
    DateTime,
    func,
    ARRAY,
    JSON,
)
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from sqlalchemy.orm import declarative_base, relationship

from app.config import get_settings

# ── Database connection ────────────────────────────────────────────────────
settings = get_settings()
# Replace postgresql:// with postgresql+asyncpg:// for async driver.
# asyncpg does NOT accept ?sslmode=require in the query string — strip it
# and pass ssl via connect_args instead. Neon always requires SSL.
_raw_url = settings.database_url.replace("postgresql://", "postgresql+asyncpg://")
database_url = _raw_url.split("?")[0]

# Determine if SSL is required from the original URL
_ssl_required = "sslmode=require" in settings.database_url or "neon.tech" in settings.database_url
_connect_args = {"ssl": "require"} if _ssl_required else {}

engine = create_async_engine(
    database_url,
    echo=settings.app_env == "development",
    connect_args=_connect_args,
)
AsyncSessionLocal = async_sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

Base = declarative_base()


# ── Dependency for getting DB sessions ─────────────────────────────────────
async def get_db() -> AsyncSession:
    async with AsyncSessionLocal() as session:
        yield session


# ── Models ───────────────────────────────────────────────────────────────────
def generate_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String, primary_key=True, default=generate_uuid)
    email = Column(String, unique=True, index=True, nullable=False)
    phone = Column(String, unique=True, index=True, nullable=False)
    full_name = Column(String, nullable=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, default="user", nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    cases = relationship("Case", back_populates="user", cascade="all, delete-orphan")


class Case(Base):
    __tablename__ = "cases"

    id = Column(String, primary_key=True, default=generate_uuid)
    user_id = Column(String, ForeignKey("users.id"), nullable=True)
    guest_id = Column(String, index=True, nullable=True)
    status = Column(String, default="open", nullable=False)
    platform = Column(String, nullable=False)
    content_url = Column(String, nullable=True)
    is_intimate = Column(Boolean, default=False)
    is_minor = Column(Boolean, default=False)
    description = Column(Text, nullable=True)
    verdict = Column(String, nullable=True)
    confidence = Column(Integer, nullable=True)
    scan_id = Column(String, index=True, nullable=True)
    scan_results = Column(Text, nullable=True)  # JSON breakdown of scores
    file_hash = Column(String, index=True, nullable=True)  # SHA-256 hash of uploaded file

    consent_given = Column(Boolean, nullable=True)
    workflow_state = Column(Text, nullable=True)  # JSON serialized state

    # Additional fields for image analysis results
    archived_url = Column(Text, nullable=True)
    pdf_url = Column(Text, nullable=True)
    pdf_hash = Column(String, nullable=True)
    dmca_notice = Column(Text, nullable=True)
    complaint_letter = Column(Text, nullable=True)
    legal_sections = Column(Integer, nullable=True)
    severity = Column(String, nullable=True)
    audit_actions = Column(JSON, nullable=True)  # Array of audit action strings
    report_link = Column(Text, nullable=True)
    help_center = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    user = relationship("User", back_populates="cases")
    takedown_reports = relationship("TakedownReport", back_populates="case", cascade="all, delete-orphan")
    stopncii_submissions = relationship("StopNCIISubmission", back_populates="case", cascade="all, delete-orphan")


class PrivateEvidenceReport(Base):
    __tablename__ = "private_evidence_reports"

    case_id = Column(String, ForeignKey("cases.id", ondelete="CASCADE"), primary_key=True)
    pdf = Column(LargeBinary, nullable=False)


class PlatformConfig(Base):
    __tablename__ = "platform_configs"

    id = Column(String(50), primary_key=True)
    name = Column(String(100), nullable=False)
    base_url_patterns = Column(ARRAY(String), nullable=False)
    removal_method = Column(String(100), nullable=False)
    expected_response_hours = Column(Integer, nullable=True)
    is_urgent = Column(Boolean, default=False)
    reporting_form_url = Column(Text, nullable=True)
    escalation_email = Column(Text, nullable=True)
    legal_escalation_url = Column(Text, nullable=True)
    navigation_steps = Column(JSON, nullable=True)
    hindi_labels = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    takedown_reports = relationship("TakedownReport", back_populates="platform_config")
    screenshots = relationship("PlatformScreenshot", back_populates="platform_config", cascade="all, delete-orphan")


class TakedownReport(Base):
    __tablename__ = "takedown_reports"

    id = Column(String, primary_key=True, default=generate_uuid)
    case_id = Column(String, ForeignKey("cases.id"), nullable=False)
    platform_id = Column(String(50), ForeignKey("platform_configs.id"), nullable=False)
    content_url = Column(Text, nullable=False)
    status = Column(String(50), default="pending")
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    platform_response_at = Column(DateTime(timezone=True), nullable=True)
    platform_ticket_id = Column(Text, nullable=True)
    evidence_report_url = Column(Text, nullable=True)
    report_template_json = Column(JSON, nullable=True)
    user_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    case = relationship("Case", back_populates="takedown_reports")
    platform_config = relationship("PlatformConfig", back_populates="takedown_reports")
    platform_responses = relationship("PlatformResponse", back_populates="takedown_report", cascade="all, delete-orphan")
    stopncii_submissions = relationship("StopNCIISubmission", back_populates="takedown_report", cascade="all, delete-orphan")
    escalations = relationship("Escalation", back_populates="takedown_report", cascade="all, delete-orphan")


class PlatformScreenshot(Base):
    __tablename__ = "platform_screenshots"

    id = Column(String, primary_key=True, default=generate_uuid)
    platform_id = Column(String(50), ForeignKey("platform_configs.id"), nullable=False)
    step_number = Column(Integer, nullable=False)
    screenshot_url = Column(Text, nullable=False)
    annotation_text = Column(Text, nullable=True)
    hotspots = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    platform_config = relationship("PlatformConfig", back_populates="screenshots")


class StopNCIISubmission(Base):
    __tablename__ = "stopncii_submissions"

    id = Column(String, primary_key=True, default=generate_uuid)
    case_id = Column(String, ForeignKey("cases.id"), nullable=False)
    takedown_report_id = Column(String, ForeignKey("takedown_reports.id"), nullable=True)
    image_hash = Column(String(64), nullable=False)
    stopncii_case_id = Column(Text, nullable=True)
    status = Column(String(50), default="pending")
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    cross_platform_blocked = Column(Boolean, default=False)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    case = relationship("Case", back_populates="stopncii_submissions")
    takedown_report = relationship("TakedownReport", back_populates="stopncii_submissions")


class PlatformResponse(Base):
    __tablename__ = "platform_responses"

    id = Column(String, primary_key=True, default=generate_uuid)
    takedown_report_id = Column(String, ForeignKey("takedown_reports.id"), nullable=False)
    response_type = Column(String(50), nullable=False)
    response_text = Column(Text, nullable=True)
    response_timestamp = Column(DateTime(timezone=True), nullable=True)
    decision = Column(String(50), nullable=True)
    escalation_triggered = Column(Boolean, default=False)
    appeal_guided = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    takedown_report = relationship("TakedownReport", back_populates="platform_responses")


class Escalation(Base):
    __tablename__ = "escalations"

    id = Column(String, primary_key=True, default=generate_uuid)
    takedown_report_id = Column(String, ForeignKey("takedown_reports.id"), nullable=False)
    escalation_type = Column(String(50), nullable=False)
    status = Column(String(50), default="pending")
    escalated_to = Column(Text, nullable=True)
    escalation_date = Column(DateTime(timezone=True), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    takedown_report = relationship("TakedownReport", back_populates="escalations")
