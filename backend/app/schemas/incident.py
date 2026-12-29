"""Pydantic schemas for Incident API contracts."""

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.alert import AlertRead
from app.schemas.common import UtcDateTime

VerificationStatus = Literal["unverified", "pending", "verified", "disputed"]
SeverityLevel = Literal["low", "medium", "high", "critical"]
IncidentStatus = Literal["open", "monitoring", "verified", "contained", "closed", "false_alarm"]
EvidenceType = Literal[
    "satellite_observation",
    "camera_detection",
    "evidence_correlation",
    "detection_event",
]


class IncidentEvidenceLinkCreate(BaseModel):
    evidence_type: EvidenceType
    evidence_id: str = Field(..., min_length=1, max_length=36)
    notes: Optional[str] = Field(default=None, max_length=1000)


class IncidentEvidenceLinkRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    evidence_type: str
    evidence_id: str
    linked_by: Optional[str] = None
    notes: Optional[str] = None
    created_at: UtcDateTime


class OperatorAuditLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    entity_type: str
    entity_id: str
    action: str
    operator_id: str
    previous_state: dict[str, Any]
    new_state: dict[str, Any]
    notes: Optional[str] = None
    created_at: UtcDateTime


class IncidentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    verification_status: VerificationStatus = "unverified"
    severity: SeverityLevel = "medium"
    confidence: float = Field(0.5, ge=0.0, le=1.0)
    incident_status: IncidentStatus = "open"
    description: Optional[str] = Field(default=None, max_length=2000)
    investigation_notes: Optional[str] = Field(default=None, max_length=2000)
    operator_id: Optional[str] = Field(default=None, max_length=120)
    evidence_links: list[IncidentEvidenceLinkCreate] = Field(default_factory=list)
    supporting_evidence: dict[str, Any] = Field(default_factory=dict)
    is_simulated: bool = False


class IncidentUpdate(BaseModel):
    incident_status: Optional[IncidentStatus] = None
    severity: Optional[SeverityLevel] = None
    verification_status: Optional[VerificationStatus] = None
    description: Optional[str] = Field(default=None, max_length=2000)
    investigation_notes: Optional[str] = Field(default=None, max_length=2000)
    operator_id: Optional[str] = Field(default=None, max_length=120)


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
    description: Optional[str] = None
    created_by: Optional[str] = None
    investigation_notes: Optional[str] = None
    supporting_evidence: dict[str, Any]
    is_simulated: bool


class IncidentDetailRead(IncidentRead):
    evidence_links: list[IncidentEvidenceLinkRead] = Field(default_factory=list)
    audit_logs: list[OperatorAuditLogRead] = Field(default_factory=list)
    alerts: list[AlertRead] = Field(default_factory=list)
