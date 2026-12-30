"""Incident CRUD, lifecycle management, evidence linking, and audit endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.operator import get_header_operator_id, resolve_operator_id
from app.database.session import get_db
from app.schemas.incident import (
    IncidentCreate,
    IncidentDetailRead,
    IncidentEvidenceLinkCreate,
    IncidentEvidenceLinkRead,
    IncidentRead,
    IncidentUpdate,
    OperatorAuditLogRead,
)
from app.services.intelligence import (
    create_incident,
    get_incident_detail_or_404,
    get_incident_or_404,
    link_incident_evidence,
    list_incident_audit_logs,
    list_incidents,
    update_incident,
)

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


@router.get("/{incident_id}/detail", response_model=IncidentDetailRead)
def get_incident_detail(incident_id: str, db: Session = Depends(get_db)) -> IncidentDetailRead:
    """Retrieve an incident with linked evidence, alerts, and append-only audit trail."""
    return get_incident_detail_or_404(db=db, incident_id=incident_id)


@router.post("", response_model=IncidentRead, status_code=status.HTTP_201_CREATED)
def post_incident(
    payload: IncidentCreate,
    header_operator_id: Optional[str] = Depends(get_header_operator_id),
    db: Session = Depends(get_db),
) -> IncidentRead:
    """Create a new operator-reviewed incident record."""
    operator_id = resolve_operator_id(header_operator_id, payload.operator_id, required=False)
    record = create_incident(db=db, payload=payload, operator_id=operator_id)
    return IncidentRead.model_validate(record)


@router.patch("/{incident_id}", response_model=IncidentRead)
def patch_incident(
    incident_id: str,
    payload: IncidentUpdate,
    header_operator_id: Optional[str] = Depends(get_header_operator_id),
    db: Session = Depends(get_db),
) -> IncidentRead:
    """Transition incident lifecycle status, update severity/verification, or add notes."""
    operator_id = resolve_operator_id(header_operator_id, payload.operator_id, required=True)
    assert operator_id is not None
    record = update_incident(db=db, incident_id=incident_id, payload=payload, operator_id=operator_id)
    return IncidentRead.model_validate(record)


@router.post(
    "/{incident_id}/evidence",
    response_model=IncidentEvidenceLinkRead,
    status_code=status.HTTP_201_CREATED,
)
def post_incident_evidence(
    incident_id: str,
    payload: IncidentEvidenceLinkCreate,
    header_operator_id: Optional[str] = Depends(get_header_operator_id),
    db: Session = Depends(get_db),
) -> IncidentEvidenceLinkRead:
    """Link a validated upstream evidence record to an existing incident."""
    operator_id = resolve_operator_id(header_operator_id, None, required=True)
    assert operator_id is not None
    link = link_incident_evidence(
        db=db, incident_id=incident_id, payload=payload, operator_id=operator_id
    )
    return IncidentEvidenceLinkRead.model_validate(link)


@router.get("/{incident_id}/audit", response_model=list[OperatorAuditLogRead])
def get_incident_audit(
    incident_id: str, db: Session = Depends(get_db)
) -> list[OperatorAuditLogRead]:
    """Retrieve append-only operator audit history for an incident."""
    logs = list_incident_audit_logs(db=db, incident_id=incident_id)
    return [OperatorAuditLogRead.model_validate(entry) for entry in logs]
