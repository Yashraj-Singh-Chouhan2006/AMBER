"""Pydantic schemas for Satellite Intelligence API contracts."""

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import UtcDateTime

FirmsViirsSource = Literal["VIIRS_NOAA21_NRT", "VIIRS_NOAA20_NRT", "VIIRS_SNPP_NRT", "MODIS_NRT"]


class SatelliteIngestRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    create_detection_events: bool = True
    detection_india_only: bool = True


class FirmsLiveIngestRequest(BaseModel):
    day_range: int = Field(default=1, ge=1, le=5)
    date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    source: Optional[FirmsViirsSource] = None
    create_detection_events: bool = True
    detection_india_only: bool = True


class FirmsConstellationIngestResponse(BaseModel):
    sources: list[str]
    requested_day_range: int
    total_downloaded: int
    total_ingested: int
    total_duplicates: int
    total_india: int
    runs: list["FirmsLiveIngestResponse"]


class FirmsLiveIngestResponse(BaseModel):
    source: str
    requested_day_range: int
    requested_date: Optional[str] = None
    downloaded_count: int
    ingested_count: int
    duplicate_count: int
    updated_count: int
    rejected_count: int
    india_count: int
    outside_india_count: int
    created_detections: int
    ingestion_run_id: str
    status: str
    ingested_at: UtcDateTime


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
