"""Pydantic schemas for Alert and Dashboard Summary API contracts."""

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import UtcDateTime

AlertLevel = Literal["level_0_info", "level_1_watch", "level_2_verified", "level_3_emergency"]
AlertAuthorizeAction = Literal["approve", "reject", "issue_internal"]


class AlertCreate(BaseModel):
    incident_id: str = Field(..., min_length=1, max_length=36)
    alert_level: AlertLevel
    message: str = Field(..., min_length=5, max_length=1000)
    target_area: Optional[str] = Field(default=None, max_length=255)
    supporting_evidence: dict[str, Any] = Field(default_factory=dict)
    operator_id: Optional[str] = Field(default=None, max_length=120)


class AlertAuthorizeRequest(BaseModel):
    action: AlertAuthorizeAction
    operator_id: Optional[str] = Field(default=None, max_length=120)
    notes: Optional[str] = Field(default=None, max_length=1000)


class AlertRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    incident_id: str
    alert_level: str
    message: str
    target_area: Optional[str] = None
    supporting_evidence: dict[str, Any] = Field(default_factory=dict)
    created_by: Optional[str] = None
    approval_status: str
    approved_by: Optional[str] = None
    approved_at: Optional[UtcDateTime] = None
    rejected_by: Optional[str] = None
    rejected_at: Optional[UtcDateTime] = None
    rejection_reason: Optional[str] = None
    issued_at: Optional[UtcDateTime] = None
    delivery_status: str
    created_at: UtcDateTime


class DashboardSummaryRead(BaseModel):
    total_incidents: int
    active_incidents: int
    total_detections: int
    total_alerts: int
    pending_alerts: int
    simulated_incidents: int
    severity_breakdown: dict[str, int]
    source_breakdown: dict[str, int]
