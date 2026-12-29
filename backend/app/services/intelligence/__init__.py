"""Incident Intelligence service handling Phase 0 CRUD & dashboard aggregation."""

import logging
from typing import Optional

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AMBERException, ResourceNotFoundError
from app.models.domain import (
    Alert,
    CameraDetection,
    DetectionEvent,
    EvidenceCorrelation,
    Incident,
    IncidentEvidenceLink,
    OperatorAuditLog,
    SatelliteObservation,
    utc_now,
)
from app.schemas.alert import DashboardSummaryRead
from app.schemas.detection import DetectionEventCreate
from app.schemas.incident import (
    IncidentCreate,
    IncidentDetailRead,
    IncidentEvidenceLinkCreate,
    IncidentUpdate,
)

logger = logging.getLogger("amber.services.intelligence")

# Explicit permitted lifecycle transitions preserving Phase 0-3 status values.
PERMITTED_INCIDENT_TRANSITIONS: dict[str, set[str]] = {
    "open": {"monitoring", "verified", "contained", "closed", "false_alarm"},
    "monitoring": {"open", "verified", "contained", "closed", "false_alarm"},
    "verified": {"monitoring", "contained", "closed", "false_alarm"},
    "contained": {"monitoring", "verified", "closed"},
    "closed": {"open", "monitoring"},
    "false_alarm": set(),
}

EVIDENCE_MODEL_MAP = {
    "satellite_observation": (SatelliteObservation, "SatelliteObservation"),
    "camera_detection": (CameraDetection, "CameraDetection"),
    "evidence_correlation": (EvidenceCorrelation, "EvidenceCorrelation"),
    "detection_event": (DetectionEvent, "DetectionEvent"),
}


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


def _validate_evidence_reference(db: Session, evidence_type: str, evidence_id: str) -> None:
    """Verify the referenced upstream evidence record actually exists in its source table."""
    entry = EVIDENCE_MODEL_MAP.get(evidence_type)
    if entry is None:
        raise AMBERException(
            message=f"Unsupported evidence_type '{evidence_type}'.",
            code="INVALID_EVIDENCE_TYPE",
            status_code=422,
        )
    model_cls, label = entry
    if db.get(model_cls, evidence_id) is None:
        raise ResourceNotFoundError(label, evidence_id)


def _append_audit_log(
    db: Session,
    entity_type: str,
    entity_id: str,
    action: str,
    operator_id: str,
    previous_state: dict,
    new_state: dict,
    notes: Optional[str] = None,
) -> OperatorAuditLog:
    entry = OperatorAuditLog(
        entity_type=entity_type,
        entity_id=entity_id,
        action=action,
        operator_id=operator_id,
        previous_state=previous_state,
        new_state=new_state,
        notes=notes,
        created_at=utc_now(),
    )
    db.add(entry)
    return entry


def create_incident(
    db: Session,
    payload: IncidentCreate,
    operator_id: Optional[str] = None,
) -> Incident:
    """Persist a new operator-reviewed Incident record with optional validated evidence links."""
    resolved_operator = (payload.operator_id or "").strip() or (operator_id or "").strip() or None
    if payload.evidence_links and not resolved_operator:
        raise AMBERException(
            message="Operator identity is required when linking evidence during incident creation.",
            code="OPERATOR_ID_REQUIRED",
            status_code=422,
        )

    # Validate all evidence references before creating records
    seen_refs: set[tuple[str, str]] = set()
    for link in payload.evidence_links:
        ref_key = (link.evidence_type, link.evidence_id)
        if ref_key in seen_refs:
            raise AMBERException(
                message=f"Duplicate evidence link ({link.evidence_type}, {link.evidence_id}) in request.",
                code="DUPLICATE_EVIDENCE_LINK",
                status_code=409,
            )
        seen_refs.add(ref_key)
        _validate_evidence_reference(db, link.evidence_type, link.evidence_id)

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
        description=payload.description,
        created_by=resolved_operator,
        investigation_notes=payload.investigation_notes,
        supporting_evidence=payload.supporting_evidence,
        is_simulated=payload.is_simulated,
    )
    db.add(record)
    db.flush()

    audit_actor = resolved_operator or "unspecified_operator"
    _append_audit_log(
        db=db,
        entity_type="incident",
        entity_id=record.id,
        action="incident_created",
        operator_id=audit_actor,
        previous_state={},
        new_state={
            "title": record.title,
            "incident_status": record.incident_status,
            "severity": record.severity,
            "verification_status": record.verification_status,
            "evidence_link_count": len(payload.evidence_links),
        },
        notes=payload.investigation_notes,
    )

    for link in payload.evidence_links:
        link_row = IncidentEvidenceLink(
            incident_id=record.id,
            evidence_type=link.evidence_type,
            evidence_id=link.evidence_id,
            linked_by=audit_actor,
            notes=link.notes,
            created_at=now,
        )
        db.add(link_row)
        _append_audit_log(
            db=db,
            entity_type="incident",
            entity_id=record.id,
            action="evidence_linked",
            operator_id=audit_actor,
            previous_state={},
            new_state={
                "evidence_type": link.evidence_type,
                "evidence_id": link.evidence_id,
            },
            notes=link.notes,
        )

    db.commit()
    db.refresh(record)
    logger.info("Created incident id=%s severity=%s by=%s", record.id, record.severity, audit_actor)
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


def list_incident_audit_logs(db: Session, incident_id: str) -> list[OperatorAuditLog]:
    """Return append-only audit log entries for an incident ordered chronologically."""
    get_incident_or_404(db, incident_id)
    stmt = (
        select(OperatorAuditLog)
        .where(
            OperatorAuditLog.entity_type == "incident",
            OperatorAuditLog.entity_id == incident_id,
        )
        .order_by(OperatorAuditLog.created_at.asc())
    )
    return list(db.scalars(stmt).all())


def get_incident_detail_or_404(db: Session, incident_id: str) -> IncidentDetailRead:
    """Return full incident details including linked evidence, alerts, and audit trail."""
    record = db.scalar(
        select(Incident)
        .options(
            selectinload(Incident.evidence_links),
            selectinload(Incident.alerts),
        )
        .where(Incident.id == incident_id)
    )
    if record is None:
        raise ResourceNotFoundError("Incident", incident_id)
    audit_logs = list_incident_audit_logs(db, incident_id)
    return IncidentDetailRead(
        id=record.id,
        title=record.title,
        latitude=record.latitude,
        longitude=record.longitude,
        first_detected_at=record.first_detected_at,
        last_updated_at=record.last_updated_at,
        verification_status=record.verification_status,
        severity=record.severity,
        confidence=record.confidence,
        incident_status=record.incident_status,
        description=record.description,
        created_by=record.created_by,
        investigation_notes=record.investigation_notes,
        supporting_evidence=record.supporting_evidence,
        is_simulated=record.is_simulated,
        evidence_links=record.evidence_links,
        audit_logs=audit_logs,
        alerts=record.alerts,
    )


def update_incident(
    db: Session,
    incident_id: str,
    payload: IncidentUpdate,
    operator_id: str,
) -> Incident:
    """Apply validated lifecycle transition, severity/verification updates, or notes with audit."""
    record = get_incident_or_404(db, incident_id)
    changed = False
    now = utc_now()

    if payload.incident_status is not None and payload.incident_status != record.incident_status:
        allowed = PERMITTED_INCIDENT_TRANSITIONS.get(record.incident_status, set())
        if payload.incident_status not in allowed:
            raise AMBERException(
                message=(
                    f"Invalid incident status transition from '{record.incident_status}' "
                    f"to '{payload.incident_status}'."
                ),
                code="INVALID_STATUS_TRANSITION",
                status_code=422,
            )
        prev = record.incident_status
        record.incident_status = payload.incident_status
        _append_audit_log(
            db=db,
            entity_type="incident",
            entity_id=record.id,
            action="status_transition",
            operator_id=operator_id,
            previous_state={"incident_status": prev},
            new_state={"incident_status": payload.incident_status},
            notes=payload.investigation_notes,
        )
        changed = True

    if payload.severity is not None and payload.severity != record.severity:
        prev_sev = record.severity
        record.severity = payload.severity
        _append_audit_log(
            db=db,
            entity_type="incident",
            entity_id=record.id,
            action="severity_changed",
            operator_id=operator_id,
            previous_state={"severity": prev_sev},
            new_state={"severity": payload.severity},
            notes=payload.investigation_notes,
        )
        changed = True

    if (
        payload.verification_status is not None
        and payload.verification_status != record.verification_status
    ):
        prev_ver = record.verification_status
        record.verification_status = payload.verification_status
        _append_audit_log(
            db=db,
            entity_type="incident",
            entity_id=record.id,
            action="verification_status_changed",
            operator_id=operator_id,
            previous_state={"verification_status": prev_ver},
            new_state={"verification_status": payload.verification_status},
            notes=payload.investigation_notes,
        )
        changed = True

    if payload.description is not None and payload.description != record.description:
        prev_desc = record.description
        record.description = payload.description
        _append_audit_log(
            db=db,
            entity_type="incident",
            entity_id=record.id,
            action="description_updated",
            operator_id=operator_id,
            previous_state={"description": prev_desc},
            new_state={"description": payload.description},
        )
        changed = True

    if (
        payload.investigation_notes is not None
        and payload.investigation_notes != record.investigation_notes
    ):
        prev_notes = record.investigation_notes
        record.investigation_notes = payload.investigation_notes
        _append_audit_log(
            db=db,
            entity_type="incident",
            entity_id=record.id,
            action="note_updated",
            operator_id=operator_id,
            previous_state={"investigation_notes": prev_notes},
            new_state={"investigation_notes": payload.investigation_notes},
            notes=payload.investigation_notes,
        )
        changed = True

    if changed:
        record.last_updated_at = now
        db.commit()
        db.refresh(record)
    return record


def link_incident_evidence(
    db: Session,
    incident_id: str,
    payload: IncidentEvidenceLinkCreate,
    operator_id: str,
) -> IncidentEvidenceLink:
    """Validate and link an upstream evidence record to an incident transactionally with audit."""
    incident = get_incident_or_404(db, incident_id)
    _validate_evidence_reference(db, payload.evidence_type, payload.evidence_id)

    existing = db.scalar(
        select(IncidentEvidenceLink).where(
            IncidentEvidenceLink.incident_id == incident.id,
            IncidentEvidenceLink.evidence_type == payload.evidence_type,
            IncidentEvidenceLink.evidence_id == payload.evidence_id,
        )
    )
    if existing is not None:
        raise AMBERException(
            message="This evidence record is already linked to the incident.",
            code="DUPLICATE_EVIDENCE_LINK",
            status_code=409,
        )

    now = utc_now()
    link = IncidentEvidenceLink(
        incident_id=incident.id,
        evidence_type=payload.evidence_type,
        evidence_id=payload.evidence_id,
        linked_by=operator_id,
        notes=payload.notes,
        created_at=now,
    )
    db.add(link)
    incident.last_updated_at = now
    _append_audit_log(
        db=db,
        entity_type="incident",
        entity_id=incident.id,
        action="evidence_linked",
        operator_id=operator_id,
        previous_state={},
        new_state={
            "evidence_type": payload.evidence_type,
            "evidence_id": payload.evidence_id,
        },
        notes=payload.notes,
    )
    db.commit()
    db.refresh(link)
    return link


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
