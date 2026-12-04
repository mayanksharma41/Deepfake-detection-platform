"""
tracker_service.py — Progress Tracker Service

Manages takedown report tracking, status updates, and next action calculation.
"""

from typing import Optional, Dict, Any, List
from datetime import datetime, timezone, timedelta
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db import TakedownReport, PlatformConfig, Case


class TrackerService:
    """Manages takedown report tracking and status updates"""
    
    def __init__(self, db: AsyncSession):
        self.db = db
    
    async def get_user_reports(self, user_id: str) -> List[Dict[str, Any]]:
        """
        Get all takedown reports for a user with status and next action
        
        Args:
            user_id: The user ID
            
        Returns:
            List of report dicts with status and next action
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
            
            return [await self._enrich_report_with_tracker_info(r) for r in reports]
            
        except Exception as e:
            print(f"Error getting user reports: {e}")
            return []
    
    async def get_report_status(self, report_id: str) -> Optional[Dict[str, Any]]:
        """
        Get detailed report status including next action
        
        Args:
            report_id: The takedown report ID
            
        Returns:
            Report status dict or None
        """
        try:
            result = await self.db.execute(
                select(TakedownReport)
                .options(selectinload(TakedownReport.platform_config))
                .where(TakedownReport.id == report_id)
            )
            report = result.scalar_one_or_none()
            
            if not report:
                return None
            
            return await self._enrich_report_with_tracker_info(report)
            
        except Exception as e:
            print(f"Error getting report status: {e}")
            return None
    
    async def get_case_reports(self, case_id: str) -> List[Dict[str, Any]]:
        """
        Get all takedown reports for a case with status
        
        Args:
            case_id: The case ID
            
        Returns:
            List of report dicts with status
        """
        try:
            result = await self.db.execute(
                select(TakedownReport)
                .options(selectinload(TakedownReport.platform_config))
                .where(TakedownReport.case_id == case_id)
                .order_by(TakedownReport.created_at.desc())
            )
            reports = result.scalars().all()
            
            return [await self._enrich_report_with_tracker_info(r) for r in reports]
            
        except Exception as e:
            print(f"Error getting case reports: {e}")
            return []
    
    async def get_all_reports(
        self,
        status_filter: Optional[str] = None,
        platform_filter: Optional[str] = None,
        limit: int = 50,
        offset: int = 0
    ) -> List[Dict[str, Any]]:
        """
        Get all takedown reports with optional filters
        
        Args:
            status_filter: Filter by status
            platform_filter: Filter by platform
            limit: Max results
            offset: Pagination offset
            
        Returns:
            List of report dicts
        """
        try:
            query = select(TakedownReport).options(selectinload(TakedownReport.platform_config))
            
            if status_filter:
                query = query.where(TakedownReport.status == status_filter)
            
            if platform_filter:
                query = query.where(TakedownReport.platform_id == platform_filter)
            
            query = query.order_by(TakedownReport.created_at.desc())
            query = query.limit(limit).offset(offset)
            
            result = await self.db.execute(query)
            reports = result.scalars().all()
            
            return [await self._enrich_report_with_tracker_info(r) for r in reports]
            
        except Exception as e:
            print(f"Error getting all reports: {e}")
            return []
    
    async def get_next_action(self, report: TakedownReport) -> Dict[str, Any]:
        """
        Calculate next required action based on status and timeline
        
        Args:
            report: The takedown report
            
        Returns:
            Next action dict with action, urgency, and deadline
        """
        platform = await self._get_platform(report.platform_id)
        expected_hours = platform.expected_response_hours if platform else 72
        
        now = datetime.now(timezone.utc)
        
        if report.status == "pending":
            return {
                "action": "submit_report",
                "action_display": "Submit Report to Platform",
                "urgency": "high",
                "deadline": None,
                "description": "Complete the platform reporting form to submit this takedown request."
            }
        
        elif report.status == "submitted":
            if report.submitted_at:
                hours_since_submission = (now - report.submitted_at).total_seconds() / 3600
                deadline = report.submitted_at + timedelta(hours=expected_hours)
                
                if hours_since_submission > expected_hours:
                    return {
                        "action": "escalate",
                        "action_display": "Escalate Report",
                        "urgency": "high",
                        "deadline": deadline.isoformat() if deadline else None,
                        "description": f"Platform hasn't responded within {expected_hours} hours. Escalate to legal channels."
                    }
                else:
                    hours_remaining = expected_hours - hours_since_submission
                    return {
                        "action": "wait",
                        "action_display": "Wait for Platform Response",
                        "urgency": "normal",
                        "deadline": deadline.isoformat() if deadline else None,
                        "description": f"Platform typically responds within {expected_hours} hours. {int(hours_remaining)} hours remaining."
                    }
            else:
                return {
                    "action": "wait",
                    "action_display": "Wait for Platform Response",
                    "urgency": "normal",
                    "deadline": None,
                    "description": "Report submitted. Waiting for platform response."
                }
        
        elif report.status == "under_review":
            return {
                "action": "wait",
                "action_display": "Under Platform Review",
                "urgency": "normal",
                "deadline": None,
                "description": "Platform is reviewing your report. Monitor for updates."
            }
        
        elif report.status == "rejected":
            return {
                "action": "appeal",
                "action_display": "File Appeal",
                "urgency": "high",
                "deadline": None,
                "description": "Platform rejected the report. Follow the appeal process or escalate legally."
            }
        
        elif report.status == "resolved":
            return {
                "action": "download_certificate",
                "action_display": "Download Removal Certificate",
                "urgency": "low",
                "deadline": None,
                "description": "Content has been removed. Download the removal certificate for your records."
            }
        
        else:
            return {
                "action": "unknown",
                "action_display": "Unknown Status",
                "urgency": "normal",
                "deadline": None,
                "description": "Contact support for assistance."
            }
    
    async def _enrich_report_with_tracker_info(self, report: TakedownReport) -> Dict[str, Any]:
        """Enrich report with tracker-specific information"""
        next_action = await self.get_next_action(report)
        
        return {
            "id": report.id,
            "case_id": report.case_id,
            "platform_id": report.platform_id,
            "platform_name": report.platform_config.name if report.platform_config else None,
            "platform_color": self._get_platform_color(report.platform_id),
            "content_url": report.content_url,
            "status": report.status,
            "status_display": self._get_status_display(report.status),
            "filed_date": report.created_at.strftime("%Y-%m-%d") if report.created_at else None,
            "submitted_at": report.submitted_at.isoformat() if report.submitted_at else None,
            "platform_response_at": report.platform_response_at.isoformat() if report.platform_response_at else None,
            "platform_ticket_id": report.platform_ticket_id,
            "next_action": next_action.get("action_display"),
            "next_action_type": next_action.get("action"),
            "urgency": next_action.get("urgency"),
            "deadline": next_action.get("deadline"),
            "description": next_action.get("description"),
            "created_at": report.created_at.isoformat() if report.created_at else None,
        }
    
    async def _get_platform(self, platform_id: str) -> Optional[PlatformConfig]:
        """Get platform config by ID"""
        result = await self.db.execute(
            select(PlatformConfig).where(PlatformConfig.id == platform_id)
        )
        return result.scalar_one_or_none()
    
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
            "pending": "Pending",
            "submitted": "Submitted",
            "under_review": "Under Review",
            "resolved": "Resolved",
            "rejected": "Rejected",
        }
        return displays.get(status, status)


# Pydantic models for API requests/responses
from pydantic import BaseModel


class TrackerFilters(BaseModel):
    status: str | None = None
    platform: str | None = None
    limit: int = 50
    offset: int = 0
