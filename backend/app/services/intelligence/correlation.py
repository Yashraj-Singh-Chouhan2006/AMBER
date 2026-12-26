"""Satellite-Camera evidence correlation engine (Phase 3)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import logging
import math
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ResourceNotFoundError
from app.models.domain import (
    CameraDetection,
    EvidenceCorrelation,
    SatelliteObservation,
)
from app.schemas.correlation import (
    CORRELATION_SAFETY_NOTE,
    CorrelationDetailRead,
    CorrelationRead,
    CorrelationRunResponse,
    CorrelationTimelineItem,
)

logger = logging.getLogger("amber.services.correlation")

EARTH_RADIUS_KM = 6371.0088
FIRMS_CONFIDENCE_WEIGHT = {"high": 1.0, "nominal": 0.7, "low": 0.4}


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _valid_coords(lat: Optional[float], lon: Optional[float]) -> bool:
    if lat is None or lon is None:
        return False
    if not (math.isfinite(lat) and math.isfinite(lon)):
        return False
    return -90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two WGS-84 coordinates in kilometers."""
    p1, l1, p2, l2 = map(math.radians, (lat1, lon1, lat2, lon2))
    dp = p2 - p1
    dl = l2 - l1
    a = math.sin(dp / 2.0) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2.0) ** 2
    return 2.0 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def _compute_association_score(
    distance_km: float,
    spatial_radius_km: float,
    time_delta_min: float,
    temporal_window_min: float,
    sat_conf: str,
    cam_conf: float,
) -> float:
    """Heuristic proximity + evidence quality score in [0, 1] (not a fire probability)."""
    spatial_term = max(0.0, 1.0 - (distance_km / max(1e-6, spatial_radius_km)))
    temporal_term = max(0.0, 1.0 - (time_delta_min / max(1e-6, temporal_window_min)))
    sat_q = FIRMS_CONFIDENCE_WEIGHT.get(sat_conf.lower(), 0.5)
    cam_q = max(0.0, min(1.0, cam_conf))
    score = 0.40 * spatial_term + 0.35 * temporal_term + 0.25 * (0.5 * sat_q + 0.5 * cam_q)
    return round(max(0.0, min(1.0, score)), 4)


def run_satellite_camera_correlation(
    db: Session,
    *,
    spatial_radius_km: float = 10.0,
    temporal_window_minutes: float = 180.0,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    india_only: bool = True,
    camera_id: Optional[str] = None,
) -> CorrelationRunResponse:
    """Correlate CameraDetections with nearby SatelliteObservations (never creates Incidents/Alerts)."""
    cam_stmt = select(CameraDetection).where(CameraDetection.predicted_class != "none")
    if camera_id:
        cam_stmt = cam_stmt.where(CameraDetection.camera_id == camera_id)

    all_cams = list(db.scalars(cam_stmt).all())
    skipped_missing = 0
    eligible_cams: list[tuple[CameraDetection, datetime, str]] = []

    for cam in all_cams:
        if not _valid_coords(cam.latitude, cam.longitude):
            skipped_missing += 1
            continue
        if cam.captured_at is not None:
            cam_ts = _to_utc(cam.captured_at)
            ts_src = "captured_at"
        elif cam.processed_at is not None:
            cam_ts = _to_utc(cam.processed_at)
            ts_src = "processed_at_fallback"
        else:
            skipped_missing += 1
            continue

        if start_date and cam_ts < _to_utc(start_date):
            continue
        if end_date and cam_ts > _to_utc(end_date):
            continue
        eligible_cams.append((cam, cam_ts, ts_src))

    new_count = 0
    existing_count = 0
    matched_records: list[EvidenceCorrelation] = []
    time_delta = timedelta(minutes=temporal_window_minutes)

    for cam, cam_ts, ts_src in eligible_cams:
        lat = float(cam.latitude)  # validated above
        lon = float(cam.longitude)
        dlat = (spatial_radius_km / 111.0) + 0.05
        cos_lat = max(0.1, abs(math.cos(math.radians(lat))))
        dlon = (spatial_radius_km / (111.0 * cos_lat)) + 0.05

        sat_stmt = (
            select(SatelliteObservation)
            .where(SatelliteObservation.latitude.between(lat - dlat, lat + dlat))
            .where(SatelliteObservation.longitude.between(lon - dlon, lon + dlon))
            .where(SatelliteObservation.acquired_at.between(cam_ts - time_delta, cam_ts + time_delta))
        )
        if india_only:
            sat_stmt = sat_stmt.where(SatelliteObservation.within_india.is_(True))

        sat_candidates = list(db.scalars(sat_stmt).all())
        for sat in sat_candidates:
            if not _valid_coords(sat.latitude, sat.longitude):
                continue
            dist_km = haversine_km(lat, lon, sat.latitude, sat.longitude)
            if dist_km > spatial_radius_km:
                continue
            sat_ts = _to_utc(sat.acquired_at)
            dt_min = abs((cam_ts - sat_ts).total_seconds()) / 60.0
            if dt_min > temporal_window_minutes:
                continue

            existing = db.scalar(
                select(EvidenceCorrelation).where(
                    EvidenceCorrelation.satellite_observation_id == sat.id,
                    EvidenceCorrelation.camera_detection_id == cam.id,
                )
            )
            if existing is not None:
                existing_count += 1
                matched_records.append(existing)
                continue

            score = _compute_association_score(
                distance_km=dist_km,
                spatial_radius_km=spatial_radius_km,
                time_delta_min=dt_min,
                temporal_window_min=temporal_window_minutes,
                sat_conf=sat.raw_confidence,
                cam_conf=cam.raw_confidence,
            )
            record = EvidenceCorrelation(
                satellite_observation_id=sat.id,
                camera_detection_id=cam.id,
                distance_km=round(dist_km, 3),
                time_delta_minutes=round(dt_min, 2),
                spatial_radius_km=spatial_radius_km,
                temporal_window_minutes=temporal_window_minutes,
                association_score=score,
                correlation_status="candidate_association",
                evidence_summary={
                    "safety_note": CORRELATION_SAFETY_NOTE,
                    "satellite": {
                        "id": sat.id,
                        "satellite": sat.satellite,
                        "latitude": sat.latitude,
                        "longitude": sat.longitude,
                        "frp": sat.frp,
                        "raw_confidence": sat.raw_confidence,
                        "acquired_at": sat_ts.isoformat(),
                        "within_india": sat.within_india,
                        "source_file": sat.source_file,
                    },
                    "camera": {
                        "id": cam.id,
                        "camera_id": cam.camera_id,
                        "latitude": cam.latitude,
                        "longitude": cam.longitude,
                        "predicted_class": cam.predicted_class,
                        "raw_confidence": cam.raw_confidence,
                        "timestamp_used": cam_ts.isoformat(),
                        "timestamp_source": ts_src,
                        "model_name": cam.model_name,
                        "model_version": cam.model_version,
                        "is_simulated": cam.is_simulated,
                    },
                },
            )
            db.add(record)
            new_count += 1
            matched_records.append(record)

    if new_count > 0:
        db.commit()
        for rec in matched_records:
            db.refresh(rec)

    logger.info(
        "Correlation run completed: cameras=%d skipped=%d new=%d existing=%d",
        len(eligible_cams),
        skipped_missing,
        new_count,
        existing_count,
    )
    return CorrelationRunResponse(
        spatial_radius_km=spatial_radius_km,
        temporal_window_minutes=temporal_window_minutes,
        camera_candidates_evaluated=len(eligible_cams),
        skipped_missing_coordinates=skipped_missing,
        new_associations=new_count,
        existing_associations=existing_count,
        correlations=[CorrelationRead.model_validate(r) for r in matched_records],
    )


def list_correlations(
    db: Session,
    *,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    source: Optional[str] = None,
    camera_id: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> list[CorrelationRead]:
    """List persisted evidence correlations with optional date and camera/source filtering."""
    stmt = select(EvidenceCorrelation).order_by(EvidenceCorrelation.created_at.desc())
    if camera_id:
        stmt = stmt.join(CameraDetection).where(CameraDetection.camera_id == camera_id)
    if start_date:
        stmt = stmt.where(EvidenceCorrelation.created_at >= _to_utc(start_date))
    if end_date:
        stmt = stmt.where(EvidenceCorrelation.created_at <= _to_utc(end_date))
    rows = list(db.scalars(stmt.offset(offset).limit(limit)).all())
    if source == "satellite":
        rows = [r for r in rows if r.evidence_summary.get("satellite")]
    elif source == "camera":
        rows = [r for r in rows if r.evidence_summary.get("camera")]
    return [CorrelationRead.model_validate(r) for r in rows]


def get_correlations_for_observation(
    db: Session,
    observation_id: str,
    *,
    source: Optional[str] = None,
) -> list[CorrelationRead]:
    """Retrieve all correlations linked to a satellite observation or camera detection."""
    stmt = select(EvidenceCorrelation).order_by(EvidenceCorrelation.association_score.desc())
    if source == "satellite":
        stmt = stmt.where(EvidenceCorrelation.satellite_observation_id == observation_id)
    elif source == "camera":
        stmt = stmt.where(EvidenceCorrelation.camera_detection_id == observation_id)
    else:
        stmt = stmt.where(
            (EvidenceCorrelation.satellite_observation_id == observation_id)
            | (EvidenceCorrelation.camera_detection_id == observation_id)
        )
    return [CorrelationRead.model_validate(r) for r in db.scalars(stmt).all()]


def get_correlation_detail(db: Session, correlation_id: str) -> CorrelationDetailRead:
    """Retrieve individual correlation with a chronological evidence timeline."""
    rec = db.get(EvidenceCorrelation, correlation_id)
    if rec is None:
        raise ResourceNotFoundError("EvidenceCorrelation", correlation_id)

    sat = rec.satellite_observation
    cam = rec.camera_detection
    cam_ts = _to_utc(cam.captured_at if cam.captured_at is not None else cam.processed_at)
    cam_ts_src = "captured_at" if cam.captured_at is not None else "processed_at_fallback"

    timeline = [
        CorrelationTimelineItem(
            timestamp=_to_utc(sat.acquired_at),
            timestamp_source="acquired_at",
            source_type="firms_viirs",
            source_id=sat.id,
            summary=f"{sat.satellite} VIIRS thermal anomaly (FRP {sat.frp:.2f} MW, conf: {sat.raw_confidence})",
            latitude=sat.latitude,
            longitude=sat.longitude,
        ),
        CorrelationTimelineItem(
            timestamp=cam_ts,
            timestamp_source=cam_ts_src,
            source_type="cv_camera",
            source_id=cam.id,
            summary=f"Camera {cam.camera_id or 'unspecified'} candidate {cam.predicted_class} (raw score {cam.raw_confidence:.2f})",
            latitude=float(cam.latitude or 0.0),
            longitude=float(cam.longitude or 0.0),
        ),
    ]
    timeline.sort(key=lambda item: item.timestamp)

    base = CorrelationRead.model_validate(rec)
    return CorrelationDetailRead(**base.model_dump(), timeline=timeline)
