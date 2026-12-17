"""Satellite Intelligence API endpoints (Phase 1)."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.satellite import (
    IngestionRunRead,
    SatelliteIngestRequest,
    SatelliteObservationDetailRead,
    SatelliteObservationRead,
    SatelliteStatsRead,
)
from app.services.satellite.ingestion_service import (
    get_satellite_observation_or_404,
    get_satellite_stats,
    ingest_firms_dataset,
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
