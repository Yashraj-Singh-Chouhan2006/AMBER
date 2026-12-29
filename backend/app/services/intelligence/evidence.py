"""Unified Evidence Investigation service (Phase 4)."""

from datetime import datetime, time, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.domain import CameraDetection, EvidenceCorrelation, SatelliteObservation
from app.schemas.correlation import CorrelationRead
from app.schemas.cv import CameraDetectionRead
from app.schemas.evidence import EvidenceInvestigateResponse
from app.schemas.satellite import SatelliteObservationRead


def _parse_date_bounds(
    start_date: Optional[str], end_date: Optional[str]
) -> tuple[Optional[datetime], Optional[datetime]]:
    start_dt = (
        datetime.combine(datetime.strptime(start_date, "%Y-%m-%d").date(), time.min, tzinfo=timezone.utc)
        if start_date
        else None
    )
    end_dt = (
        datetime.combine(datetime.strptime(end_date, "%Y-%m-%d").date(), time.max, tzinfo=timezone.utc)
        if end_date
        else None
    )
    return start_dt, end_dt


def investigate_evidence(
    db: Session,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    within_india: Optional[bool] = None,
    confidence: Optional[str] = None,
    predicted_class: Optional[str] = None,
    limit: int = 50,
) -> EvidenceInvestigateResponse:
    """Retrieve independent satellite, camera, and correlation evidence for operator review."""
    start_dt, end_dt = _parse_date_bounds(start_date, end_date)

    sat_stmt = select(SatelliteObservation)
    if within_india is not None:
        sat_stmt = sat_stmt.where(SatelliteObservation.within_india.is_(within_india))
    if confidence:
        sat_stmt = sat_stmt.where(SatelliteObservation.raw_confidence == confidence.lower())
    if start_dt is not None:
        sat_stmt = sat_stmt.where(SatelliteObservation.acquired_at >= start_dt)
    if end_dt is not None:
        sat_stmt = sat_stmt.where(SatelliteObservation.acquired_at <= end_dt)
    sat_rows = list(
        db.scalars(
            sat_stmt.order_by(
                SatelliteObservation.acquired_at.desc(), SatelliteObservation.frp.desc()
            ).limit(limit)
        ).all()
    )

    cam_stmt = select(CameraDetection)
    if predicted_class:
        cam_stmt = cam_stmt.where(CameraDetection.predicted_class == predicted_class.lower())
    if start_dt is not None:
        cam_stmt = cam_stmt.where(CameraDetection.processed_at >= start_dt)
    if end_dt is not None:
        cam_stmt = cam_stmt.where(CameraDetection.processed_at <= end_dt)
    cam_rows = list(
        db.scalars(cam_stmt.order_by(CameraDetection.processed_at.desc()).limit(limit)).all()
    )

    corr_stmt = select(EvidenceCorrelation)
    if start_dt is not None:
        corr_stmt = corr_stmt.where(EvidenceCorrelation.created_at >= start_dt)
    if end_dt is not None:
        corr_stmt = corr_stmt.where(EvidenceCorrelation.created_at <= end_dt)
    corr_rows = list(
        db.scalars(
            corr_stmt.order_by(
                EvidenceCorrelation.association_score.desc(),
                EvidenceCorrelation.created_at.desc(),
            ).limit(limit)
        ).all()
    )

    sat_items = [SatelliteObservationRead.model_validate(r) for r in sat_rows]
    cam_items = [CameraDetectionRead.model_validate(r) for r in cam_rows]
    corr_items = [CorrelationRead.model_validate(r) for r in corr_rows]

    return EvidenceInvestigateResponse(
        satellite_observations=sat_items,
        camera_detections=cam_items,
        evidence_correlations=corr_items,
        counts={
            "satellite_observations": len(sat_items),
            "camera_detections": len(cam_items),
            "evidence_correlations": len(corr_items),
        },
    )
