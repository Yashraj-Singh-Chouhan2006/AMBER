"""Alert creation, listing, operator authorization, and audit endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.operator import get_header_operator_id, resolve_operator_id
from app.database.session import get_db
from app.schemas.alert import AlertAuthorizeRequest, AlertCreate, AlertRead
from app.schemas.incident import OperatorAuditLogRead
from app.services.emergency_response import (
    authorize_alert,
    create_alert,
    list_alert_audit_logs,
    list_alerts,
)

router = APIRouter(prefix="/alerts", tags=["Alerts"])


@router.get("", response_model=list[AlertRead])
def get_alerts(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[AlertRead]:
    """List provisional and approved alerts."""
    records = list_alerts(db=db, limit=limit, offset=offset)
    return [AlertRead.model_validate(item) for item in records]


@router.post("", response_model=AlertRead, status_code=status.HTTP_201_CREATED)
def post_alert(
    payload: AlertCreate,
    header_operator_id: Optional[str] = Depends(get_header_operator_id),
    db: Session = Depends(get_db),
) -> AlertRead:
    """Create a provisional alert requiring explicit operator approval."""
    operator_id = resolve_operator_id(header_operator_id, payload.operator_id, required=False)
    record = create_alert(db=db, payload=payload, operator_id=operator_id)
    return AlertRead.model_validate(record)


@router.post("/{alert_id}/authorize", response_model=AlertRead)
def post_authorize_alert(
    alert_id: str,
    payload: AlertAuthorizeRequest,
    header_operator_id: Optional[str] = Depends(get_header_operator_id),
    db: Session = Depends(get_db),
) -> AlertRead:
    """Approve, reject, or record internal issuance for an alert with operator attribution."""
    operator_id = resolve_operator_id(header_operator_id, payload.operator_id, required=True)
    assert operator_id is not None
    record = authorize_alert(
        db=db, alert_id=alert_id, payload=payload, operator_id=operator_id
    )
    return AlertRead.model_validate(record)


@router.get("/{alert_id}/audit", response_model=list[OperatorAuditLogRead])
def get_alert_audit(alert_id: str, db: Session = Depends(get_db)) -> list[OperatorAuditLogRead]:
    """Retrieve append-only operator audit history for an alert."""
    logs = list_alert_audit_logs(db=db, alert_id=alert_id)
    return [OperatorAuditLogRead.model_validate(entry) for entry in logs]
