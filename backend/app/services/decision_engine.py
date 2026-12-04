"""
decision_engine.py — Platform Response Decision Engine

Handles platform response decisions and triggers appropriate actions.
"""

from typing import Optional, Dict, Any
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db import TakedownReport, PlatformResponse, Escalation


class DecisionEngine:
    """Handles platform response decisions"""
    
    def __init__(self, db: AsyncSession):
        self.db = db
    
    async def evaluate_platform_response(
        self,
        report_id: str,
        response_type: str,
        response_text: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Evaluate platform response and determine next action
        
        Args:
            report_id: The takedown report ID
            response_type: Type of response (removed, no_response, rejected)
            response_text: Optional response text from platform
            
        Returns:
            Decision result with action taken
        """
        try:
            # Get report
            result = await self.db.execute(
                select(TakedownReport)
                .options(selectinload(TakedownReport.platform_config))
                .where(TakedownReport.id == report_id)
            )
            report = result.scalar_one_or_none()
            
            if not report:
                raise ValueError(f"Report {report_id} not found")
            
            # Create platform response record
            platform_response = PlatformResponse(
                takedown_report_id=report_id,
                response_type=response_type,
                response_text=response_text,
                response_timestamp=datetime.now(timezone.utc)
            )
            self.db.add(platform_response)
            
            # Evaluate and take action based on response type
            decision = None
            
            if response_type == "removed":
                decision = await self._handle_content_removed(report)
                platform_response.decision = "resolve"
                platform_response.escalation_triggered = False
                platform_response.appeal_guided = False
                
            elif response_type == "no_response":
                decision = await self._handle_no_response(report)
                platform_response.decision = "escalate"
                platform_response.escalation_triggered = True
                platform_response.appeal_guided = False
                
            elif response_type == "rejected":
                decision = await self._handle_rejection(report)
                platform_response.decision = "appeal"
                platform_response.escalation_triggered = True
                platform_response.appeal_guided = True
            
            await self.db.commit()
            
            return {
                "report_id": report_id,
                "response_type": response_type,
                "decision": platform_response.decision,
                "action_taken": decision.get("action"),
                "message": decision.get("message"),
                "next_steps": decision.get("next_steps"),
                "escalation_created": decision.get("escalation_created"),
            }
            
        except Exception as e:
            await self.db.rollback()
            print(f"Error evaluating platform response: {e}")
            raise
    
    async def _handle_content_removed(self, report: TakedownReport) -> Dict[str, Any]:
        """
        Handle content removed scenario
        - Generate removal certificate
        - Mark case as resolved
        """
        try:
            # Update report status
            report.status = "resolved"
            report.platform_response_at = datetime.now(timezone.utc)
            
            # Generate certificate (in production, this would create a PDF)
            certificate_url = f"/certificates/{report.id}.pdf"
            
            return {
                "action": "resolved",
                "message": "Content has been successfully removed by the platform.",
                "next_steps": [
                    "Download removal certificate",
                    "Archive evidence for records",
                    "Monitor for re-uploads",
                ],
                "certificate_url": certificate_url,
                "escalation_created": False,
            }
            
        except Exception as e:
            print(f"Error handling content removed: {e}")
            raise
    
    async def _handle_no_response(self, report: TakedownReport) -> Dict[str, Any]:
        """
        Handle no response scenario
        - Trigger escalation reminder
        - Unlock escalation options
        """
        try:
            # Create escalation record
            escalation = Escalation(
                takedown_report_id=report.id,
                escalation_type="internal_escalation",
                status="pending",
                escalation_date=datetime.now(timezone.utc),
                notes="Platform did not respond within expected timeframe"
            )
            self.db.add(escalation)
            
            # Get platform escalation email
            platform = report.platform_config
            escalation_to = platform.escalation_email if platform else None
            
            if escalation_to:
                escalation.escalated_to = escalation_to
            
            return {
                "action": "escalation_triggered",
                "message": "Platform has not responded within the expected timeframe.",
                "next_steps": [
                    "Send escalation email to platform",
                    "Consider legal escalation",
                    "Contact support for assistance",
                ],
                "escalation_email": escalation_to,
                "escalation_created": True,
                "escalation_id": escalation.id,
            }
            
        except Exception as e:
            print(f"Error handling no response: {e}")
            raise
    
    async def _handle_rejection(self, report: TakedownReport) -> Dict[str, Any]:
        """
        Handle rejection scenario
        - Show guided appeal process
        - Activate legal escalation path
        """
        try:
            # Create escalation record for legal path
            escalation = Escalation(
                takedown_report_id=report.id,
                escalation_type="legal_escalation",
                status="pending",
                escalation_date=datetime.now(timezone.utc),
                notes="Platform rejected the report. Legal escalation recommended."
            )
            self.db.add(escalation)
            
            # Get legal escalation URL
            platform = report.platform_config
            legal_url = platform.legal_escalation_url if platform else None
            
            if legal_url:
                escalation.escalated_to = legal_url
            
            return {
                "action": "appeal_guided",
                "message": "Platform has rejected the report. Appeal process and legal escalation are now available.",
                "next_steps": [
                    "Review platform appeal guidelines",
                    "Submit appeal with additional evidence",
                    "Initiate legal escalation if needed",
                    "Contact cybercrime helpline: 1930",
                ],
                "appeal_guide_url": legal_url,
                "legal_escalation_activated": True,
                "escalation_created": True,
                "escalation_id": escalation.id,
            }
            
        except Exception as e:
            print(f"Error handling rejection: {e}")
            raise
    
    async def create_escalation(
        self,
        report_id: str,
        escalation_type: str,
        notes: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Manually create an escalation for a report
        
        Args:
            report_id: The takedown report ID
            escalation_type: Type of escalation (internal_escalation, legal_escalation)
            notes: Optional notes
            
        Returns:
            Created escalation dict
        """
        try:
            # Verify report exists
            result = await self.db.execute(
                select(TakedownReport).where(TakedownReport.id == report_id)
            )
            report = result.scalar_one_or_none()
            
            if not report:
                raise ValueError(f"Report {report_id} not found")
            
            # Create escalation
            escalation = Escalation(
                takedown_report_id=report_id,
                escalation_type=escalation_type,
                status="pending",
                escalation_date=datetime.now(timezone.utc),
                notes=notes
            )
            
            self.db.add(escalation)
            await self.db.commit()
            await self.db.refresh(escalation)
            
            return {
                "id": escalation.id,
                "takedown_report_id": escalation.takedown_report_id,
                "escalation_type": escalation.escalation_type,
                "status": escalation.status,
                "escalation_date": escalation.escalation_date.isoformat() if escalation.escalation_date else None,
                "notes": escalation.notes,
                "created_at": escalation.created_at.isoformat() if escalation.created_at else None,
            }
            
        except Exception as e:
            await self.db.rollback()
            print(f"Error creating escalation: {e}")
            raise
    
    async def get_escalation(self, escalation_id: str) -> Optional[Dict[str, Any]]:
        """
        Get escalation by ID
        
        Args:
            escalation_id: The escalation ID
            
        Returns:
            Escalation dict or None
        """
        try:
            result = await self.db.execute(
                select(Escalation).where(Escalation.id == escalation_id)
            )
            escalation = result.scalar_one_or_none()
            
            if not escalation:
                return None
            
            return {
                "id": escalation.id,
                "takedown_report_id": escalation.takedown_report_id,
                "escalation_type": escalation.escalation_type,
                "status": escalation.status,
                "escalated_to": escalation.escalated_to,
                "escalation_date": escalation.escalation_date.isoformat() if escalation.escalation_date else None,
                "resolved_at": escalation.resolved_at.isoformat() if escalation.resolved_at else None,
                "notes": escalation.notes,
                "created_at": escalation.created_at.isoformat() if escalation.created_at else None,
            }
            
        except Exception as e:
            print(f"Error getting escalation: {e}")
            return None
    
    async def update_escalation_status(
        self,
        escalation_id: str,
        status: str,
        notes: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Update escalation status
        
        Args:
            escalation_id: The escalation ID
            status: New status
            notes: Optional notes
            
        Returns:
            Updated escalation dict or None
        """
        try:
            result = await self.db.execute(
                select(Escalation).where(Escalation.id == escalation_id)
            )
            escalation = result.scalar_one_or_none()
            
            if not escalation:
                raise ValueError(f"Escalation {escalation_id} not found")
            
            escalation.status = status
            
            if status == "resolved" and not escalation.resolved_at:
                escalation.resolved_at = datetime.now(timezone.utc)
            
            if notes:
                escalation.notes = notes
            
            await self.db.commit()
            await self.db.refresh(escalation)
            
            return await self.get_escalation(escalation_id)
            
        except Exception as e:
            await self.db.rollback()
            print(f"Error updating escalation status: {e}")
            raise
    
    async def get_report_escalations(self, report_id: str) -> list[Dict[str, Any]]:
        """
        Get all escalations for a report
        
        Args:
            report_id: The takedown report ID
            
        Returns:
            List of escalation dicts
        """
        try:
            result = await self.db.execute(
                select(Escalation)
                .where(Escalation.takedown_report_id == report_id)
                .order_by(Escalation.created_at.desc())
            )
            escalations = result.scalars().all()
            
            return [{
                "id": e.id,
                "escalation_type": e.escalation_type,
                "status": e.status,
                "escalated_to": e.escalated_to,
                "escalation_date": e.escalation_date.isoformat() if e.escalation_date else None,
                "resolved_at": e.resolved_at.isoformat() if e.resolved_at else None,
                "notes": e.notes,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            } for e in escalations]
            
        except Exception as e:
            print(f"Error getting report escalations: {e}")
            return []


# Pydantic models for API requests/responses
from pydantic import BaseModel


class EvaluateResponseRequest(BaseModel):
    report_id: str
    response_type: str  # removed, no_response, rejected
    response_text: str | None = None


class CreateEscalationRequest(BaseModel):
    report_id: str
    escalation_type: str  # internal_escalation, legal_escalation
    notes: str | None = None


class UpdateEscalationRequest(BaseModel):
    status: str
    notes: str | None = None
