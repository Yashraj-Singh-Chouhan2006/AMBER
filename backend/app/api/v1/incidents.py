"""Incident CRUD endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.incident import IncidentCreate, IncidentRead
from app.services.intelligence import create_incident, get_incident_or_404, list_incidents

router = APIRouter(prefix="/incidents", tags=["Incidents"])


@router.get("", response_model=list[IncidentRead])
def get_incidents(
    incident_status: Optional[str] = Query(default=None, alias="status"),
    severity: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[IncidentRead]:
    """Retrieve persisted incidents with optional status/severity filtering."""
    records = list_incidents(
        db=db, status=incident_status, severity=severity, limit=limit, offset=offset
    )
    return [IncidentRead.model_validate(item) for item in records]


@router.get("/{incident_id}", response_model=IncidentRead)
def get_incident(incident_id: str, db: Session = Depends(get_db)) -> IncidentRead:
    """Retrieve a single incident by ID."""
    record = get_incident_or_404(db=db, incident_id=incident_id)
    return IncidentRead.model_validate(record)


@router.post("", response_model=IncidentRead, status_code=status.HTTP_201_CREATED)
def post_incident(payload: IncidentCreate, db: Session = Depends(get_db)) -> IncidentRead:
    """Create a new incident record."""
    record = create_incident(db=db, payload=payload)
    return IncidentRead.model_validate(record)
