"""Satellite Intelligence API endpoints (Phase 1)."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.schemas.satellite import (
    FirmsConstellationIngestResponse,
    FirmsLiveIngestRequest,
    FirmsLiveIngestResponse,
    IngestionRunRead,
    SatelliteIngestRequest,
    SatelliteObservationDetailRead,
    SatelliteObservationRead,
    SatelliteStatsRead,
)
from app.services.satellite.firms_client import SUPPORTED_FIRMS_VIIRS_SOURCES
from app.services.satellite.ingestion_service import (
    get_satellite_observation_or_404,
    get_satellite_stats,
    ingest_firms_dataset,
    ingest_firms_live,
    list_allowlisted_dataset_files,
    list_satellite_observations,
)

router = APIRouter(prefix="/satellite", tags=["Satellite Intelligence"])


@router.get("/files", response_model=list[str])
def get_allowlisted_files() -> list[str]:
    """List available dataset files in the allowlisted raw dataset directory."""
    return list_allowlisted_dataset_files()


@router.post("/ingest", response_model=IngestionRunRead, status_code=status.HTTP_201_CREATED)
def ingest_satellite_file(
    payload: SatelliteIngestRequest, db: Session = Depends(get_db)
) -> IngestionRunRead:
    """Ingest an allowlisted local NASA FIRMS dataset file."""
    run = ingest_firms_dataset(
        db=db,
        filename=payload.filename,
        create_detection_events=payload.create_detection_events,
        detection_india_only=payload.detection_india_only,
    )
    return IngestionRunRead.model_validate(run)


@router.post("/ingest/firms", response_model=FirmsLiveIngestResponse, status_code=status.HTTP_201_CREATED)
def ingest_live_firms(
    payload: FirmsLiveIngestRequest = FirmsLiveIngestRequest(),
    db: Session = Depends(get_db),
) -> FirmsLiveIngestResponse:
    """Fetch and ingest live VIIRS observations from NASA FIRMS API."""
    settings = get_settings()
    selected_source = payload.source or settings.firms_api_source
    run = ingest_firms_live(
        db=db,
        day_range=payload.day_range,
        date=payload.date,
        source=selected_source,
        create_detection_events=payload.create_detection_events,
        detection_india_only=payload.detection_india_only,
    )
    return FirmsLiveIngestResponse(
        source=selected_source,
        requested_day_range=payload.day_range,
        requested_date=payload.date,
        downloaded_count=run.total_rows,
        ingested_count=max(0, run.valid_rows - run.duplicate_rows),
        duplicate_count=run.duplicate_rows,
        updated_count=run.updated_rows,
        rejected_count=run.malformed_rows,
        india_count=run.india_rows,
        outside_india_count=run.outside_india_rows,
        created_detections=run.created_detections,
        ingestion_run_id=run.id,
        status=run.status,
        ingested_at=run.completed_at or run.started_at,
    )


@router.post(
    "/ingest/firms/constellation",
    response_model=FirmsConstellationIngestResponse,
    status_code=status.HTTP_201_CREATED,
)
def ingest_live_firms_constellation(
    payload: FirmsLiveIngestRequest = FirmsLiveIngestRequest(),
    db: Session = Depends(get_db),
) -> FirmsConstellationIngestResponse:
    """Sequentially ingest NOAA-21, NOAA-20, and Suomi-NPP VIIRS NRT observations."""
    runs: list[FirmsLiveIngestResponse] = []
    for src in SUPPORTED_FIRMS_VIIRS_SOURCES:
        run = ingest_firms_live(
            db=db,
            day_range=payload.day_range,
            date=payload.date,
            source=src,
            create_detection_events=payload.create_detection_events,
            detection_india_only=payload.detection_india_only,
        )
        runs.append(
            FirmsLiveIngestResponse(
                source=src,
                requested_day_range=payload.day_range,
                requested_date=payload.date,
                downloaded_count=run.total_rows,
                ingested_count=max(0, run.valid_rows - run.duplicate_rows),
                duplicate_count=run.duplicate_rows,
                updated_count=run.updated_rows,
                rejected_count=run.malformed_rows,
                india_count=run.india_rows,
                outside_india_count=run.outside_india_rows,
                created_detections=run.created_detections,
                ingestion_run_id=run.id,
                status=run.status,
                ingested_at=run.completed_at or run.started_at,
            )
        )
    return FirmsConstellationIngestResponse(
        sources=list(SUPPORTED_FIRMS_VIIRS_SOURCES),
        requested_day_range=payload.day_range,
        total_downloaded=sum(r.downloaded_count for r in runs),
        total_ingested=sum(r.ingested_count for r in runs),
        total_duplicates=sum(r.duplicate_count for r in runs),
        total_india=sum(r.india_count for r in runs),
        runs=runs,
    )


@router.get("/observations", response_model=list[SatelliteObservationRead])
def get_satellite_observations(
    start_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    within_india: Optional[bool] = Query(default=None),
    confidence: Optional[str] = Query(default=None),
    min_frp: Optional[float] = Query(default=None, ge=0.0),
    min_lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    max_lat: Optional[float] = Query(default=None, ge=-90.0, le=90.0),
    min_lon: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    max_lon: Optional[float] = Query(default=None, ge=-180.0, le=180.0),
    limit: int = Query(default=100, ge=1, le=5000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[SatelliteObservationRead]:
    """List satellite observations with optional date, boundary, and bounding-region filters."""
    rows = list_satellite_observations(
        db=db,
        start_date=start_date,
        end_date=end_date,
        within_india=within_india,
        confidence=confidence,
        min_frp=min_frp,
        min_lat=min_lat,
        max_lat=max_lat,
        min_lon=min_lon,
        max_lon=max_lon,
        limit=limit,
        offset=offset,
    )
    return [SatelliteObservationRead.model_validate(r) for r in rows]


@router.get("/observations/{observation_id}", response_model=SatelliteObservationDetailRead)
def get_satellite_observation(
    observation_id: str, db: Session = Depends(get_db)
) -> SatelliteObservationDetailRead:
    """Retrieve a single satellite observation with raw source provenance."""
    record = get_satellite_observation_or_404(db=db, observation_id=observation_id)
    return SatelliteObservationDetailRead.model_validate(record)


@router.get("/stats", response_model=SatelliteStatsRead)
def read_satellite_stats(db: Session = Depends(get_db)) -> SatelliteStatsRead:
    """Return aggregate satellite observation metrics and recent ingestion runs."""
    return get_satellite_stats(db=db)
