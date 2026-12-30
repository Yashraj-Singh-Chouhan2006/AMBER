"""Unified Evidence Investigation API endpoint (Phase 4)."""

from typing import Any, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.evidence import EvidenceInvestigateResponse
from app.services.geospatial.context import get_geospatial_context
from app.services.intelligence.evidence import investigate_evidence

router = APIRouter(prefix="/evidence", tags=["Evidence Investigation"])


@router.get("/context")
def get_coordinate_context(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
) -> dict[str, Any]:
    """Return India boundary status, macro-region, nearest hub, and WorldCover tile metadata."""
    return get_geospatial_context(latitude=latitude, longitude=longitude)


@router.get("/investigate", response_model=EvidenceInvestigateResponse)
def get_investigation_evidence(
    start_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    end_date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    within_india: Optional[bool] = Query(default=None),
    confidence: Optional[str] = Query(default=None),
    predicted_class: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> EvidenceInvestigateResponse:
    """Return independent satellite, camera, and correlation evidence for operator assessment."""
    return investigate_evidence(
        db=db,
        start_date=start_date,
        end_date=end_date,
        within_india=within_india,
        confidence=confidence,
        predicted_class=predicted_class,
        limit=limit,
    )
