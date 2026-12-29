"""Emergency Response service handling provisional alert creation and operator authorization."""

import logging
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AMBERException, ResourceNotFoundError
from app.models.domain import Alert, Incident, OperatorAuditLog, utc_now
from app.schemas.alert import AlertAuthorizeRequest, AlertCreate

logger = logging.getLogger("amber.services.emergency_response")


def _append_alert_audit(
    db: Session,
    alert_id: str,
    action: str,
    operator_id: str,
    previous_state: dict,
    new_state: dict,
    notes: Optional[str] = None,
) -> None:
    db.add(
        OperatorAuditLog(
            entity_type="alert",
            entity_id=alert_id,
            action=action,
            operator_id=operator_id,
            previous_state=previous_state,
            new_state=new_state,
            notes=notes,
            created_at=utc_now(),
        )
    )


def create_alert(
    db: Session, payload: AlertCreate, operator_id: Optional[str] = None
) -> Alert:
    """Create a provisional alert requiring explicit operator approval before issuance."""
    incident = db.get(Incident, payload.incident_id)
    if incident is None:
        raise ResourceNotFoundError("Incident", payload.incident_id)

    resolved_operator = (payload.operator_id or "").strip() or (operator_id or "").strip() or None
    now = utc_now()
    record = Alert(
        incident_id=payload.incident_id,
        alert_level=payload.alert_level,
        message=payload.message,
        target_area=payload.target_area,
        supporting_evidence=payload.supporting_evidence,
        created_by=resolved_operator,
        approval_status="pending_approval",
        delivery_status="not_sent",
        created_at=now,
    )
    db.add(record)
    db.flush()

    _append_alert_audit(
        db=db,
        alert_id=record.id,
        action="alert_created",
        operator_id=resolved_operator or "unspecified_operator",
        previous_state={},
        new_state={
            "incident_id": record.incident_id,
            "alert_level": record.alert_level,
            "approval_status": record.approval_status,
            "delivery_status": record.delivery_status,
        },
        notes=record.target_area,
    )
    db.commit()
    db.refresh(record)
    logger.info(
        "Created alert id=%s incident_id=%s level=%s",
        record.id,
        record.incident_id,
        record.alert_level,
    )
    return record


def list_alerts(db: Session, limit: int = 50, offset: int = 0) -> list[Alert]:
    """List alerts ordered by created_at descending."""
    stmt = select(Alert).order_by(Alert.created_at.desc()).offset(offset).limit(limit)
    return list(db.scalars(stmt).all())


def authorize_alert(
    db: Session,
    alert_id: str,
    payload: AlertAuthorizeRequest,
    operator_id: str,
) -> Alert:
    """Apply explicit operator authorization (approve, reject, or internal issuance)."""
    record = db.get(Alert, alert_id)
    if record is None:
        raise ResourceNotFoundError("Alert", alert_id)

    now = utc_now()
    prev_state = {
        "approval_status": record.approval_status,
        "delivery_status": record.delivery_status,
    }

    if payload.action == "approve":
        if record.approval_status != "pending_approval":
            raise AMBERException(
                message=f"Cannot approve alert in state '{record.approval_status}'.",
                code="INVALID_ALERT_TRANSITION",
                status_code=422,
            )
        record.approval_status = "approved"
        record.approved_by = operator_id
        record.approved_at = now
        audit_action = "alert_approved"
    elif payload.action == "reject":
        if record.approval_status != "pending_approval":
            raise AMBERException(
                message=f"Cannot reject alert in state '{record.approval_status}'.",
                code="INVALID_ALERT_TRANSITION",
                status_code=422,
            )
        record.approval_status = "rejected"
        record.rejected_by = operator_id
        record.rejected_at = now
        record.rejection_reason = payload.notes
        audit_action = "alert_rejected"
    elif payload.action == "issue_internal":
        if record.approval_status != "approved" or record.delivery_status != "not_sent":
            raise AMBERException(
                message=(
                    "Alert must be approved and not yet issued before recording internal issuance."
                ),
                code="INVALID_ALERT_TRANSITION",
                status_code=422,
            )
        record.delivery_status = "internal_authorized"
        record.issued_at = now
        audit_action = "alert_issued_internal"
    else:
        raise AMBERException(
            message=f"Unsupported authorization action '{payload.action}'.",
            code="INVALID_ALERT_ACTION",
            status_code=422,
        )

    _append_alert_audit(
        db=db,
        alert_id=record.id,
        action=audit_action,
        operator_id=operator_id,
        previous_state=prev_state,
        new_state={
            "approval_status": record.approval_status,
            "delivery_status": record.delivery_status,
        },
        notes=payload.notes,
    )
    db.commit()
    db.refresh(record)
    logger.info(
        "Alert id=%s action=%s by=%s approval=%s delivery=%s",
        record.id,
        audit_action,
        operator_id,
        record.approval_status,
        record.delivery_status,
    )
    return record


def list_alert_audit_logs(db: Session, alert_id: str) -> list[OperatorAuditLog]:
    """Return append-only audit log entries for an alert ordered chronologically."""
    if db.get(Alert, alert_id) is None:
        raise ResourceNotFoundError("Alert", alert_id)
    stmt = (
        select(OperatorAuditLog)
        .where(
            OperatorAuditLog.entity_type == "alert",
            OperatorAuditLog.entity_id == alert_id,
        )
        .order_by(OperatorAuditLog.created_at.asc())
    )
    return list(db.scalars(stmt).all())
