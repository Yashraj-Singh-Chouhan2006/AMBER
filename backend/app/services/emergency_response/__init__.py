"""Emergency Response service handling Phase 0 alert creation and listing."""

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ResourceNotFoundError
from app.models.domain import Alert, Incident, utc_now
from app.schemas.alert import AlertCreate

logger = logging.getLogger("amber.services.emergency_response")


def create_alert(db: Session, payload: AlertCreate) -> Alert:
    """Create a provisional alert requiring operator approval."""
    incident = db.get(Incident, payload.incident_id)
    if incident is None:
        raise ResourceNotFoundError("Incident", payload.incident_id)

    record = Alert(
        incident_id=payload.incident_id,
        alert_level=payload.alert_level,
        message=payload.message,
        approval_status="pending_approval",
        delivery_status="not_sent",
        created_at=utc_now(),
    )
    db.add(record)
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
