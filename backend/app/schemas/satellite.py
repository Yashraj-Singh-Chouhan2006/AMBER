"""Pydantic schemas for Satellite Intelligence API contracts."""

from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import UtcDateTime


class SatelliteIngestRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    create_detection_events: bool = True
    detection_india_only: bool = True


class IngestionRunRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    source_file: str
    started_at: UtcDateTime
    completed_at: Optional[UtcDateTime] = None
    status: str
    total_rows: int
    valid_rows: int
    india_rows: int
    outside_india_rows: int
    duplicate_rows: int
    updated_rows: int
    malformed_rows: int
    created_detections: int
    error_summary: list[dict[str, Any]]


class SatelliteObservationRevisionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    observation_id: str
    ingestion_run_id: str
    revision_number: int
    version: str
    bright_ti4: float
    bright_ti5: float
    frp: float
    raw_confidence: str
    source_file: str
    raw_record: dict[str, Any]
    recorded_at: UtcDateTime


class SatelliteObservationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    observation_hash: str
    ingestion_run_id: str
    detection_event_id: Optional[str] = None
    satellite: str
    latitude: float
    longitude: float
    bright_ti4: float
    bright_ti5: float
    frp: float
    raw_confidence: str
    acquired_at: UtcDateTime
    daynight: str
    scan: float
    track: float
    version: str
    within_india: bool
    source_file: str
    processing_status: str
    ingested_at: UtcDateTime


class SatelliteObservationDetailRead(SatelliteObservationRead):
    raw_record: dict[str, Any]
    revisions: list[SatelliteObservationRevisionRead] = Field(default_factory=list)


class SatelliteStatsRead(BaseModel):
    total_observations: int
    india_observations: int
    outside_india_observations: int
    linked_detection_events: int
    avg_frp_mw: Optional[float] = None
    max_frp_mw: Optional[float] = None
    confidence_breakdown: dict[str, int]
    recent_ingestion_runs: list[IngestionRunRead]
