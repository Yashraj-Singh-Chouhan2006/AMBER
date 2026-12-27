"""Satellite-Camera evidence correlation endpoints (Phase 3)."""

from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.exceptions import AMBERException
from app.database.session import get_db
from app.schemas.correlation import (
    CorrelationDetailRead,
    CorrelationRead,
    CorrelationRunRequest,
    CorrelationRunResponse,
)
from app.services.intelligence.correlation import (
    get_correlation_detail,
    get_correlations_for_observation,
    list_correlations,
    run_satellite_camera_correlation,
)

router = APIRouter(prefix="/correlation", tags=["Evidence Correlation"])


def _parse_optional_dt(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise AMBERException(
            message=f"Invalid ISO 8601 timestamp '{value}'.",
            code="INVALID_TIMESTAMP",
            status_code=422,
        ) from exc
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


@router.post("/run", response_model=CorrelationRunResponse)
def run_correlation(
    payload: CorrelationRunRequest,
    db: Session = Depends(get_db),
) -> CorrelationRunResponse:
    """Correlate camera detections with satellite observations within spatial/temporal bounds."""
    return run_satellite_camera_correlation(
        db,
        spatial_radius_km=payload.spatial_radius_km,
        temporal_window_minutes=payload.temporal_window_minutes,
        start_date=payload.start_date,
        end_date=payload.end_date,
        india_only=payload.india_only,
        camera_id=payload.camera_id,
    )


@router.get("", response_model=list[CorrelationRead])
def get_correlations(
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    source: Optional[Literal["all", "satellite", "camera"]] = Query(default=None),
    camera_id: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[CorrelationRead]:
    """List persisted satellite-camera evidence correlations."""
    return list_correlations(
        db,
        start_date=_parse_optional_dt(start_date),
        end_date=_parse_optional_dt(end_date),
        source=None if source == "all" else source,
        camera_id=camera_id,
        limit=limit,
        offset=offset,
    )


@router.get("/observation/{observation_id}", response_model=list[CorrelationRead])
def get_observation_evidence(
    observation_id: str,
    source: Optional[Literal["satellite", "camera"]] = Query(default=None),
    db: Session = Depends(get_db),
) -> list[CorrelationRead]:
    """Retrieve correlated evidence associated with a satellite or camera observation."""
    return get_correlations_for_observation(db, observation_id, source=source)


@router.get("/{correlation_id}", response_model=CorrelationDetailRead)
def get_correlation(
    correlation_id: str,
    db: Session = Depends(get_db),
) -> CorrelationDetailRead:
    """Retrieve individual correlation details and chronological evidence timeline."""
    return get_correlation_detail(db, correlation_id)
