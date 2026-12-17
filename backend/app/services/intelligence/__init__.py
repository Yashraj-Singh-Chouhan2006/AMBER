"""Incident Intelligence service handling Phase 0 CRUD & dashboard aggregation."""

import logging
from typing import Optional

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.core.exceptions import ResourceNotFoundError
from app.models.domain import Alert, DetectionEvent, Incident, utc_now
from app.schemas.alert import DashboardSummaryRead
from app.schemas.detection import DetectionEventCreate
from app.schemas.incident import IncidentCreate

logger = logging.getLogger("amber.services.intelligence")


def create_detection_event(db: Session, payload: DetectionEventCreate) -> DetectionEvent:
    """Persist a validated DetectionEvent."""
    record = DetectionEvent(
        source_type=payload.source_type,
        latitude=payload.latitude,
        longitude=payload.longitude,
        detected_at=payload.detected_at,
        received_at=utc_now(),
        confidence=payload.confidence,
        evidence=payload.evidence,
        metadata_json=payload.metadata,
        processing_status=payload.processing_status,
        is_simulated=payload.is_simulated,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    logger.info("Created detection_event id=%s source=%s", record.id, record.source_type)
    return record


def list_detection_events(
    db: Session,
    source_type: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> list[DetectionEvent]:
    """List detection events ordered by detected_at descending."""
    stmt = select(DetectionEvent)
    if source_type:
        stmt = stmt.where(DetectionEvent.source_type == source_type)
    stmt = stmt.order_by(DetectionEvent.detected_at.desc()).offset(offset).limit(limit)
    return list(db.scalars(stmt).all())


def create_incident(db: Session, payload: IncidentCreate) -> Incident:
    """Persist a new Incident record."""
    now = utc_now()
    record = Incident(
        title=payload.title,
        latitude=payload.latitude,
        longitude=payload.longitude,
        first_detected_at=now,
        last_updated_at=now,
        verification_status=payload.verification_status,
        severity=payload.severity,
        confidence=payload.confidence,
        incident_status=payload.incident_status,
        supporting_evidence=payload.supporting_evidence,
        is_simulated=payload.is_simulated,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    logger.info("Created incident id=%s severity=%s", record.id, record.severity)
    return record


def list_incidents(
    db: Session,
    status: Optional[str] = None,
    severity: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> list[Incident]:
    """List incidents ordered by last_updated_at descending."""
    stmt = select(Incident)
    if status:
        stmt = stmt.where(Incident.incident_status == status)
    if severity:
        stmt = stmt.where(Incident.severity == severity)
    stmt = stmt.order_by(Incident.last_updated_at.desc()).offset(offset).limit(limit)
    return list(db.scalars(stmt).all())


def get_incident_or_404(db: Session, incident_id: str) -> Incident:
    """Fetch a single incident or raise ResourceNotFoundError."""
    record = db.get(Incident, incident_id)
    if record is None:
        raise ResourceNotFoundError("Incident", incident_id)
    return record


def get_dashboard_summary(db: Session) -> DashboardSummaryRead:
    """Compute operational summary counts from persisted records."""
    inc_row = db.execute(
        select(
            func.count(Incident.id),
            func.sum(
                case((Incident.incident_status.notin_(["closed", "false_alarm"]), 1), else_=0)
            ),
            func.sum(case((Incident.is_simulated.is_(True), 1), else_=0)),
        )
    ).one()
    total_incidents = int(inc_row[0] or 0)
    active_incidents = int(inc_row[1] or 0)
    simulated_incidents = int(inc_row[2] or 0)

    alert_row = db.execute(
        select(
            func.count(Alert.id),
            func.sum(case((Alert.approval_status == "pending_approval", 1), else_=0)),
        )
    ).one()
    total_alerts = int(alert_row[0] or 0)
    pending_alerts = int(alert_row[1] or 0)

    severity_breakdown = {"low": 0, "medium": 0, "high": 0, "critical": 0}
    for sev, count in db.execute(
        select(Incident.severity, func.count(Incident.id)).group_by(Incident.severity)
    ):
        if sev in severity_breakdown:
            severity_breakdown[sev] = int(count)

    # Derive total_detections from the grouped source_type counts to avoid a second 80k+ scan
    source_breakdown = {"firms_viirs": 0, "cv_camera": 0, "iot_sensor": 0, "manual": 0}
    total_detections = 0
    for src, count in db.execute(
        select(DetectionEvent.source_type, func.count(DetectionEvent.id)).group_by(
            DetectionEvent.source_type
        )
    ):
        cnt = int(count)
        total_detections += cnt
        if src in source_breakdown:
            source_breakdown[src] = cnt

    return DashboardSummaryRead(
        total_incidents=total_incidents,
        active_incidents=active_incidents,
        total_detections=total_detections,
        total_alerts=total_alerts,
        pending_alerts=pending_alerts,
        simulated_incidents=simulated_incidents,
        severity_breakdown=severity_breakdown,
        source_breakdown=source_breakdown,
    )
