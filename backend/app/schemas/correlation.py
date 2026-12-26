"""Pydantic schemas for Satellite-Camera Evidence Correlation API."""

from datetime import datetime, timezone
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import UtcDateTime

CORRELATION_SAFETY_NOTE = (
    "Provisional spatial-temporal evidence association only; does not confirm a wildfire or trigger alerts."
)


class CorrelationRunRequest(BaseModel):
    """Parameters for running satellite-camera evidence correlation."""

    spatial_radius_km: float = Field(default=10.0, gt=0.0, le=100.0)
    temporal_window_minutes: float = Field(default=180.0, gt=0.0, le=10080.0)
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    india_only: bool = True
    camera_id: Optional[str] = None

    @field_validator("start_date", "end_date")
    @classmethod
    def ensure_utc(cls, value: Optional[datetime]) -> Optional[datetime]:
        if value is None:
            return None
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


class CorrelationTimelineItem(BaseModel):
    """Single chronological event in a correlation's evidence timeline."""

    timestamp: UtcDateTime
    timestamp_source: str
    source_type: Literal["firms_viirs", "cv_camera"]
    source_id: str
    summary: str
    latitude: float
    longitude: float


class CorrelationRead(BaseModel):
    """Serialized satellite-camera evidence association."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    satellite_observation_id: str
    camera_detection_id: str
    distance_km: float
    time_delta_minutes: float
    spatial_radius_km: float
    temporal_window_minutes: float
    association_score: float
    evidence_summary: dict[str, Any]
    correlation_status: str
    created_at: UtcDateTime
    safety_note: str = CORRELATION_SAFETY_NOTE


class CorrelationDetailRead(CorrelationRead):
    """Detailed correlation view with chronological evidence timeline."""

    timeline: list[CorrelationTimelineItem]


class CorrelationRunResponse(BaseModel):
    """Summary returned by POST /api/v1/correlation/run."""

    spatial_radius_km: float
    temporal_window_minutes: float
    camera_candidates_evaluated: int
    skipped_missing_coordinates: int
    new_associations: int
    existing_associations: int
    safety_note: str = CORRELATION_SAFETY_NOTE
    correlations: list[CorrelationRead]
