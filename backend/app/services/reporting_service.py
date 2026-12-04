"""
reporting_service.py — Takedown Report Management Service

Manages takedown report creation, tracking, and template generation.
"""

from typing import Optional, Dict, Any, List
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db import TakedownReport, PlatformConfig, Case


class ReportingService:
    """Manages takedown report creation and tracking"""
    
    def __init__(self, db: AsyncSession):
        self.db = db
    
    async def create_takedown_report(
        self,
        case_id: str,
        platform_id: str,
        content_url: str,
        user_notes: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Create a new takedown report linked to a case
        
        Args:
            case_id: The case ID
            platform_id: The platform ID (e.g., 'youtube', 'instagram')
            content_url: The infringing content URL
            user_notes: Optional user notes
            
        Returns:
            Created takedown report dict
        """
        try:
            # Verify case exists
            case_result = await self.db.execute(
                select(Case).where(Case.id == case_id)
            )
            case = case_result.scalar_one_or_none()
            if not case:
                raise ValueError(f"Case {case_id} not found")
            
            # Verify platform exists
            platform_result = await self.db.execute(
                select(PlatformConfig).where(PlatformConfig.id == platform_id)
            )
            platform = platform_result.scalar_one_or_none()
            if not platform:
                raise ValueError(f"Platform {platform_id} not found")
            
            # Create takedown report
            report = TakedownReport(
                case_id=case_id,
                platform_id=platform_id,
                content_url=content_url,
                status="pending",
                user_notes=user_notes,
                report_template_json=self._generate_report_template(case, platform)
            )
            
            self.db.add(report)
            await self.db.commit()
            await self.db.refresh(report)
            
            return self._report_to_dict(report, platform)
            
        except Exception as e:
            await self.db.rollback()
            print(f"Error creating takedown report: {e}")
            raise
    
    async def get_takedown_report(self, report_id: str) -> Optional[Dict[str, Any]]:
        """
        Get takedown report by ID with full details
        
        Args:
            report_id: The takedown report ID
            
        Returns:
            Takedown report dict or None
        """
        try:
            result = await self.db.execute(
                select(TakedownReport)
                .options(selectinload(TakedownReport.platform_config))
                .where(TakedownReport.id == report_id)
            )
            report = result.scalar_one_or_none()
            
            if report:
                return self._report_to_dict(report, report.platform_config)
            return None
            
        except Exception as e:
            print(f"Error getting takedown report: {e}")
            return None
    
    async def get_user_reports(self, user_id: str) -> List[Dict[str, Any]]:
        """
        Get all takedown reports for a user
        
        Args:
            user_id: The user ID
            
        Returns:
            List of takedown report dicts
        """
        try:
            result = await self.db.execute(
                select(TakedownReport)
                .join(Case)
                .options(selectinload(TakedownReport.platform_config))
                .where(Case.user_id == user_id)
                .order_by(TakedownReport.created_at.desc())
            )
            reports = result.scalars().all()
            
            return [self._report_to_dict(r, r.platform_config) for r in reports]
            
        except Exception as e:
            print(f"Error getting user reports: {e}")
            return []
    
    async def get_case_reports(self, case_id: str) -> List[Dict[str, Any]]:
        """
        Get all takedown reports for a case
        
        Args:
            case_id: The case ID
            
        Returns:
            List of takedown report dicts
        """
        try:
            result = await self.db.execute(
                select(TakedownReport)
                .options(selectinload(TakedownReport.platform_config))
                .where(TakedownReport.case_id == case_id)
                .order_by(TakedownReport.created_at.desc())
            )
            reports = result.scalars().all()
            
            return [self._report_to_dict(r, r.platform_config) for r in reports]
            
        except Exception as e:
            print(f"Error getting case reports: {e}")
            return []
    
    async def update_report_status(
        self,
        report_id: str,
        status: str,
        platform_ticket_id: Optional[str] = None,
        notes: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Update takedown report status
        
        Args:
            report_id: The takedown report ID
            status: New status (pending, submitted, under_review, resolved, rejected)
            platform_ticket_id: Optional platform ticket ID
            notes: Optional notes
            
        Returns:
            Updated report dict or None
        """
        try:
            result = await self.db.execute(
                select(TakedownReport)
                .options(selectinload(TakedownReport.platform_config))
                .where(TakedownReport.id == report_id)
            )
            report = result.scalar_one_or_none()
            
            if not report:
                raise ValueError(f"Report {report_id} not found")
            
            report.status = status
            
            if platform_ticket_id:
                report.platform_ticket_id = platform_ticket_id
            
            if status == "submitted" and not report.submitted_at:
                report.submitted_at = datetime.now(timezone.utc)
            
            if status in ["resolved", "rejected"] and not report.platform_response_at:
                report.platform_response_at = datetime.now(timezone.utc)
            
            if notes:
                report.user_notes = notes
            
            await self.db.commit()
            await self.db.refresh(report)
            
            return self._report_to_dict(report, report.platform_config)
            
        except Exception as e:
            await self.db.rollback()
            print(f"Error updating report status: {e}")
            raise
    
    async def get_reporting_template(self, platform_id: str, case_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generate pre-filled report template for the platform
        
        Args:
            platform_id: The platform ID
            case_data: Case data for pre-filling
            
        Returns:
            Report template dict
        """
        try:
            result = await self.db.execute(
                select(PlatformConfig).where(PlatformConfig.id == platform_id)
            )
            platform = result.scalar_one_or_none()
            
            if not platform:
                raise ValueError(f"Platform {platform_id} not found")
            
            return {
                "platform_id": platform.id,
                "platform_name": platform.name,
                "removal_method": platform.removal_method,
                "reporting_form_url": platform.reporting_form_url,
                "escalation_email": platform.escalation_email,
                "pre_filled_fields": {
                    "content_url": case_data.get("content_url", ""),
                    "description": case_data.get("description", ""),
                    "is_intimate": case_data.get("is_intimate", False),
                    "is_minor": case_data.get("is_minor", False),
                    "verdict": case_data.get("verdict", ""),
                    "confidence": case_data.get("confidence", 0),
                },
                "legal_references": self._get_legal_references(case_data),
            }
            
        except Exception as e:
            print(f"Error generating report template: {e}")
            raise
    
    async def get_navigation_guide(self, platform_id: str, language: str = "en") -> Dict[str, Any]:
        """
        Return step-by-step navigation guide with screenshot references
        
        Args:
            platform_id: The platform ID
            language: Language code ('en' or 'hi')
            
        Returns:
            Navigation guide dict
        """
        try:
            result = await self.db.execute(
                select(PlatformConfig).where(PlatformConfig.id == platform_id)
            )
            platform = result.scalar_one_or_none()
            
            if not platform:
                raise ValueError(f"Platform {platform_id} not found")
            
            steps = platform.navigation_steps if language == "en" else platform.hindi_labels
            
            return {
                "platform_id": platform.id,
                "platform_name": platform.name,
                "removal_method": platform.removal_method,
                "expected_response_hours": platform.expected_response_hours,
                "language": language,
                "steps": steps or [],
            }
            
        except Exception as e:
            print(f"Error getting navigation guide: {e}")
            raise
    
    def _generate_report_template(self, case: Case, platform: PlatformConfig) -> Dict[str, Any]:
        """Generate report template JSON for a new report"""
        return {
            "platform_name": platform.name,
            "removal_method": platform.removal_method,
            "content_url": case.content_url,
            "case_verdict": case.verdict,
            "case_confidence": case.confidence,
            "is_intimate": case.is_intimate,
            "is_minor": case.is_minor,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    
    def _get_legal_references(self, case_data: Dict[str, Any]) -> List[str]:
        """Get applicable legal sections based on case data"""
        references = []
        
        if case_data.get("is_intimate"):
            references.append("IT Act 2000 - Section 66E (Violation of Privacy)")
            references.append("IT Act 2000 - Section 67A (Sexually Explicit Material)")
        
        if case_data.get("is_minor"):
            references.append("POCSO Act - Protection of Children from Sexual Offences")
            references.append("DPDP Act 2023 - Section 9 (Children's Data)")
        
        references.append("IT Rules 2021 - Section 4 (Intermediary Due Diligence)")
        
        return references
    
    def _report_to_dict(self, report: TakedownReport, platform: Optional[PlatformConfig]) -> Dict[str, Any]:
        """Convert TakedownReport model to dictionary"""
        return {
            "id": report.id,
            "case_id": report.case_id,
            "platform_id": report.platform_id,
            "platform_name": platform.name if platform else None,
            "platform_color": self._get_platform_color(report.platform_id),
            "content_url": report.content_url,
            "status": report.status,
            "status_display": self._get_status_display(report.status),
            "submitted_at": report.submitted_at.isoformat() if report.submitted_at else None,
            "platform_response_at": report.platform_response_at.isoformat() if report.platform_response_at else None,
            "platform_ticket_id": report.platform_ticket_id,
            "evidence_report_url": report.evidence_report_url,
            "user_notes": report.user_notes,
            "report_template": report.report_template_json,
            "created_at": report.created_at.isoformat() if report.created_at else None,
            "updated_at": report.updated_at.isoformat() if report.updated_at else None,
        }
    
    def _get_platform_color(self, platform_id: str) -> str:
        """Get brand color for platform"""
        colors = {
            "youtube": "#FF0000",
            "instagram": "#E1306C",
            "tiktok": "#25F4EE",
            "pornhub": "#FF9900",
            "twitter": "#1DA1F2",
            "telegram": "#0088cc",
            "reddit": "#FF4500",
            "google": "#4285F4",
        }
        return colors.get(platform_id, "#666666")
    
    def _get_status_display(self, status: str) -> str:
        """Get human-readable status display"""
        displays = {
            "pending": "Pending Submission",
            "submitted": "Submitted",
            "under_review": "Under Review",
            "resolved": "Resolved",
            "rejected": "Rejected",
        }
        return displays.get(status, status)


# Pydantic models for API requests/responses
from pydantic import BaseModel


class CreateReportRequest(BaseModel):
    case_id: str
    platform_id: str
    content_url: str
    user_notes: str | None = None


class UpdateReportStatusRequest(BaseModel):
    status: str
    platform_ticket_id: str | None = None
    notes: str | None = None


class NavigationGuideRequest(BaseModel):
    platform_id: str
    language: str = "en"
