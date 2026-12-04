"""
platform_detector.py — Platform Auto-Detection Service

Detects platform from URL using pattern matching and returns platform-specific configuration.
"""

import re
from typing import Optional, Dict, Any
from urllib.parse import urlparse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db import PlatformConfig


class PlatformDetector:
    """Detects platform from URL and provides platform configuration"""
    
    def __init__(self, db: AsyncSession):
        self.db = db
    
    async def detect_platform(self, url: str) -> Optional[Dict[str, Any]]:
        """
        Parse URL and detect platform
        
        Args:
            url: The URL to analyze
            
        Returns:
            Platform configuration dict or None if not detected
        """
        try:
            # Clean and parse URL
            if not url or not url.strip():
                return None
            
            url = url.strip()
            
            # Add protocol if missing
            if not url.startswith(('http://', 'https://')):
                url = 'https://' + url
            
            parsed = urlparse(url)
            domain = parsed.netloc.lower()
            
            # Remove www. prefix for matching
            if domain.startswith('www.'):
                domain = domain[4:]
            
            # Get all platform configs from database
            result = await self.db.execute(select(PlatformConfig))
            platforms = result.scalars().all()
            
            if not platforms:
                print("Warning: No platforms found in database")
                return None
            
            # Check each platform's patterns
            for platform in platforms:
                for pattern in platform.base_url_patterns:
                    pattern_lower = pattern.lower()
                    
                    # Direct match
                    if pattern_lower == domain:
                        return self._platform_to_dict(platform)
                    
                    # Substring match (e.g., 'youtube.com' in 'www.youtube.com')
                    if pattern_lower in domain:
                        return self._platform_to_dict(platform)
                    
                    # Domain match (e.g., 'google.' matches 'google.com', 'google.co.in')
                    if pattern_lower.endswith('.'):
                        if domain.startswith(pattern_lower):
                            return self._platform_to_dict(platform)
            
            return None
            
        except Exception as e:
            print(f"Error detecting platform: {e}")
            return None
    
    async def get_platform_config(self, platform_id: str) -> Optional[Dict[str, Any]]:
        """
        Get platform configuration by ID
        
        Args:
            platform_id: The platform ID (e.g., 'youtube', 'instagram')
            
        Returns:
            Platform configuration dict or None
        """
        try:
            result = await self.db.execute(
                select(PlatformConfig).where(PlatformConfig.id == platform_id)
            )
            platform = result.scalar_one_or_none()
            
            if platform:
                return self._platform_to_dict(platform)
            return None
            
        except Exception as e:
            print(f"Error getting platform config: {e}")
            return None
    
    async def list_all_platforms(self) -> list[Dict[str, Any]]:
        """
        List all supported platforms
        
        Returns:
            List of platform configuration dicts
        """
        try:
            result = await self.db.execute(select(PlatformConfig))
            platforms = result.scalars().all()
            
            return [self._platform_to_dict(p) for p in platforms]
            
        except Exception as e:
            print(f"Error listing platforms: {e}")
            return []
    
    def _platform_to_dict(self, platform: PlatformConfig) -> Dict[str, Any]:
        """Convert PlatformConfig model to dictionary"""
        return {
            "id": platform.id,
            "name": platform.name,
            "base_url_patterns": platform.base_url_patterns,
            "removal_method": platform.removal_method,
            "expected_response_hours": platform.expected_response_hours,
            "is_urgent": platform.is_urgent,
            "reporting_form_url": platform.reporting_form_url,
            "escalation_email": platform.escalation_email,
            "legal_escalation_url": platform.legal_escalation_url,
            "navigation_steps": platform.navigation_steps,
            "hindi_labels": platform.hindi_labels,
        }


# Pydantic models for API requests/responses
from pydantic import BaseModel, HttpUrl


class PlatformDetectionRequest(BaseModel):
    url: str


class PlatformDetectionResponse(BaseModel):
    platform_id: str
    platform_name: str
    removal_method: str
    expected_response_hours: int
    is_urgent: bool
    reporting_form_url: str | None
    escalation_email: str | None
    legal_escalation_url: str | None
    navigation_steps: list[dict] | None
    hindi_labels: list[dict] | None


class PlatformListResponse(BaseModel):
    platforms: list[PlatformDetectionResponse]
