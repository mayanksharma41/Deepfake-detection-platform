from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

class CaseCreate(BaseModel):
    platform: str = Field(..., description="Platform where the content was found")
    content_url: Optional[str] = Field(None, description="URL of the specific content")
    description: Optional[str] = Field(None, description="Additional context or description")
    is_intimate: bool = Field(False, description="Whether the content is intimate")
    is_minor: bool = Field(False, description="Whether the content involves a minor")

class CaseUpdate(BaseModel):
    status: Optional[str] = None
    consent_given: Optional[bool] = None

class CaseResponse(BaseModel):
    id: str
    user_id: Optional[str]
    guest_id: Optional[str]
    status: str
    platform: str
    content_url: Optional[str]
    created_at: datetime
    updated_at: Optional[datetime] = None
    workflow_state_id: Optional[str]

    class Config:
        from_attributes = True
