"""
stopncii_service.py — StopNCII.org Integration Service

Integrates with StopNCII.org for hash submission and cross-platform blocking.
"""

import hashlib
import httpx
from typing import Optional, Dict, Any
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db import StopNCIISubmission, Case


class StopNCIIService:
    """Integrates with StopNCII.org for hash submission"""
    
    def __init__(self, db: AsyncSession):
        self.db = db
        # StopNCII.org may not have a public API, so this is a fallback implementation
        # that generates hashes and provides submission guidance
    
    async def submit_hash(
        self,
        case_id: str,
        image_url: Optional[str] = None,
        image_data: Optional[bytes] = None
    ) -> Dict[str, Any]:
        """
        Submit image hash to StopNCII database
        
        Args:
            case_id: The case ID
            image_url: Optional URL of the image
            image_data: Optional raw image data
            
        Returns:
            Submission result dict
        """
        try:
            # Verify case exists
            case_result = await self.db.execute(
                select(Case).where(Case.id == case_id)
            )
            case = case_result.scalar_one_or_none()
            if not case:
                raise ValueError(f"Case {case_id} not found")
            
            # Generate hash
            if image_data:
                image_hash = self._generate_perceptual_hash(image_data)
            elif image_url:
                # In production, you would download the image and hash it
                # For now, use URL as hash placeholder
                image_hash = hashlib.sha256(image_url.encode()).hexdigest()
            else:
                raise ValueError("Either image_url or image_data must be provided")
            
            # Create submission record
            submission = StopNCIISubmission(
                case_id=case_id,
                image_hash=image_hash,
                status="submitted",
                submitted_at=datetime.now(timezone.utc)
            )
            
            self.db.add(submission)
            await self.db.commit()
            await self.db.refresh(submission)
            
            # Return submission info with guidance
            return {
                "id": submission.id,
                "case_id": submission.case_id,
                "image_hash": submission.image_hash,
                "status": submission.status,
                "stopncii_url": f"https://stopncii.org/en/submit",
                "submission_guidance": {
                    "step_1": "Visit https://stopncii.org/en/submit",
                    "step_2": f"Upload your image or use hash: {image_hash}",
                    "step_3": "Complete the verification process",
                    "step_4": "Your hash will be shared with participating platforms",
                },
                "participating_platforms": [
                    "Facebook", "Instagram", "TikTok", "Pornhub", 
                    "Reddit", "OnlyFans", "Bumble", "Match Group"
                ],
                "cross_platform_blocked": submission.cross_platform_blocked,
                "created_at": submission.created_at.isoformat() if submission.created_at else None,
            }
            
        except Exception as e:
            await self.db.rollback()
            print(f"Error submitting hash: {e}")
            raise
    
    async def check_hash_status(self, submission_id: str) -> Optional[Dict[str, Any]]:
        """
        Check status of submitted hash
        
        Args:
            submission_id: The submission ID
            
        Returns:
            Hash status dict or None
        """
        try:
            result = await self.db.execute(
                select(StopNCIISubmission).where(StopNCIISubmission.id == submission_id)
            )
            submission = result.scalar_one_or_none()
            
            if not submission:
                return None
            
            return {
                "id": submission.id,
                "case_id": submission.case_id,
                "image_hash": submission.image_hash,
                "stopncii_case_id": submission.stopncii_case_id,
                "status": submission.status,
                "status_display": self._get_status_display(submission.status),
                "submitted_at": submission.submitted_at.isoformat() if submission.submitted_at else None,
                "verified_at": submission.verified_at.isoformat() if submission.verified_at else None,
                "cross_platform_blocked": submission.cross_platform_blocked,
                "error_message": submission.error_message,
                "created_at": submission.created_at.isoformat() if submission.created_at else None,
            }
            
        except Exception as e:
            print(f"Error checking hash status: {e}")
            return None
    
    async def get_case_submissions(self, case_id: str) -> list[Dict[str, Any]]:
        """
        Get all StopNCII submissions for a case
        
        Args:
            case_id: The case ID
            
        Returns:
            List of submission dicts
        """
        try:
            result = await self.db.execute(
                select(StopNCIISubmission)
                .where(StopNCIISubmission.case_id == case_id)
                .order_by(StopNCIISubmission.created_at.desc())
            )
            submissions = result.scalars().all()
            
            return [{
                "id": s.id,
                "image_hash": s.image_hash,
                "status": s.status,
                "status_display": self._get_status_display(s.status),
                "cross_platform_blocked": s.cross_platform_blocked,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            } for s in submissions]
            
        except Exception as e:
            print(f"Error getting case submissions: {e}")
            return []
    
    async def update_submission_status(
        self,
        submission_id: str,
        status: str,
        stopncii_case_id: Optional[str] = None,
        cross_platform_blocked: Optional[bool] = None,
        error_message: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Update submission status (typically from external StopNCII webhook)
        
        Args:
            submission_id: The submission ID
            status: New status
            stopncii_case_id: Optional StopNCII case ID
            cross_platform_blocked: Whether cross-platform blocking is active
            error_message: Optional error message
            
        Returns:
            Updated submission dict or None
        """
        try:
            result = await self.db.execute(
                select(StopNCIISubmission).where(StopNCIISubmission.id == submission_id)
            )
            submission = result.scalar_one_or_none()
            
            if not submission:
                raise ValueError(f"Submission {submission_id} not found")
            
            submission.status = status
            
            if stopncii_case_id:
                submission.stopncii_case_id = stopncii_case_id
            
            if status == "verified" and not submission.verified_at:
                submission.verified_at = datetime.now(timezone.utc)
            
            if cross_platform_blocked is not None:
                submission.cross_platform_blocked = cross_platform_blocked
            
            if error_message:
                submission.error_message = error_message
            
            await self.db.commit()
            await self.db.refresh(submission)
            
            return await self.check_hash_status(submission_id)
            
        except Exception as e:
            await self.db.rollback()
            print(f"Error updating submission status: {e}")
            raise
    
    def _generate_perceptual_hash(self, image_data: bytes) -> str:
        """
        Generate perceptual hash of image
        
        Args:
            image_data: Raw image bytes
            
        Returns:
            Hex string hash
        """
        # For production, use ImageHash library for perceptual hashing
        # pip install ImageHash Pillow
        # from PIL import Image
        # import imagehash
        # img = Image.open(io.BytesIO(image_data))
        # hash = imagehash.phash(img)
        # return str(hash)
        
        # Fallback: use SHA-256
        return hashlib.sha256(image_data).hexdigest()
    
    def _get_status_display(self, status: str) -> str:
        """Get human-readable status display"""
        displays = {
            "pending": "Pending",
            "submitted": "Submitted",
            "verified": "Verified",
            "blocked": "Cross-Platform Blocked",
            "failed": "Failed",
        }
        return displays.get(status, status)


# Pydantic models for API requests/responses
from pydantic import BaseModel


class SubmitHashRequest(BaseModel):
    case_id: str
    image_url: str | None = None
    # image_data would be sent as multipart/form-data in real implementation


class UpdateHashStatusRequest(BaseModel):
    status: str
    stopncii_case_id: str | None = None
    cross_platform_blocked: bool | None = None
    error_message: str | None = None
