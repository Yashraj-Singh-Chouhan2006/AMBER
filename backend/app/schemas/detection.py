"""Pydantic schemas for DetectionEvent API contracts."""

from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import UtcDateTime

SourceType = Literal["firms_viirs", "cv_camera", "iot_sensor", "manual"]
ProcessingStatus = Literal["received", "validated", "correlated", "ignored"]


class DetectionEventCreate(BaseModel):
    source_type: SourceType
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    detected_at: datetime
    confidence: float = Field(..., ge=0.0, le=1.0)
    evidence: dict[str, Any] = Field(default_factory=dict)
    metadata: dict[str, Any] = Field(default_factory=dict)
    processing_status: ProcessingStatus = "received"
    is_simulated: bool = False

    @field_validator("detected_at")
    @classmethod
    def ensure_utc(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class DetectionEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    source_type: str
    latitude: float
    longitude: float
    detected_at: UtcDateTime
    received_at: UtcDateTime
    confidence: float
    evidence: dict[str, Any]
    metadata: dict[str, Any] = Field(validation_alias="metadata_json")
    processing_status: str
    is_simulated: bool
