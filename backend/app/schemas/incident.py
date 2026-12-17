"""Pydantic schemas for Incident API contracts."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import UtcDateTime

VerificationStatus = Literal["unverified", "pending", "verified", "disputed"]
SeverityLevel = Literal["low", "medium", "high", "critical"]
IncidentStatus = Literal["open", "monitoring", "verified", "contained", "closed", "false_alarm"]


class IncidentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    verification_status: VerificationStatus = "unverified"
    severity: SeverityLevel = "medium"
    confidence: float = Field(0.5, ge=0.0, le=1.0)
    incident_status: IncidentStatus = "open"
    supporting_evidence: dict[str, Any] = Field(default_factory=dict)
    is_simulated: bool = False


class IncidentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    latitude: float
    longitude: float
    first_detected_at: UtcDateTime
    last_updated_at: UtcDateTime
    verification_status: str
    severity: str
    confidence: float
    incident_status: str
    supporting_evidence: dict[str, Any]
    is_simulated: bool
