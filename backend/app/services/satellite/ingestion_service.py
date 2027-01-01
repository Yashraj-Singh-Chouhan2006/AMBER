"""Database-backed NASA FIRMS ingestion, deduplication, and query service."""

from datetime import datetime, timedelta, timezone
import logging
from pathlib import Path
from typing import Callable, Optional

import httpx
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.exceptions import AMBERException, ResourceNotFoundError
from app.models.domain import (
    DetectionEvent,
    IngestionRun,
    SatelliteObservation,
    SatelliteObservationRevision,
    new_uuid,
    utc_now,
)
from app.schemas.satellite import IngestionRunRead, SatelliteStatsRead
from app.services.geospatial.india_boundary import (
    IndiaBoundaryFilter,
    get_india_boundary_filter,
)
from app.services.satellite.firms_client import fetch_firms_area_csv
from app.services.satellite.firms_ingestor import (
    HEURISTIC_CONFIDENCE_MAP,
    FirmsParseResult,
    parse_firms_csv_text,
    parse_firms_file,
)

logger = logging.getLogger("amber.services.satellite.ingestion")

ALLOWED_DATASET_EXTENSIONS = {".txt", ".csv"}


def get_allowlisted_dataset_dir() -> Path:
    """Return the resolved allowlisted raw dataset directory."""
    settings = get_settings()
    return settings.resolve_path(settings.raw_data_dir)


def list_allowlisted_dataset_files() -> list[str]:
    """List readable .txt/.csv dataset filenames in the allowlisted directory."""
    dataset_dir = get_allowlisted_dataset_dir()
    if not dataset_dir.exists() or not dataset_dir.is_dir():
        return []
    return sorted(
        f.name
        for f in dataset_dir.iterdir()
        if f.is_file() and f.suffix.lower() in ALLOWED_DATASET_EXTENSIONS
    )


def resolve_allowlisted_dataset_file(filename: str) -> Path:
    """Resolve a filename strictly inside the allowlisted dataset directory.

    Rejects path separators, parent traversal ('..'), and disallowed extensions.
    """
    cleaned = filename.strip()
    if not cleaned or "/" in cleaned or "\\" in cleaned or ".." in cleaned:
        raise AMBERException(
            message="Invalid dataset filename; path traversal and separators are forbidden.",
            code="INVALID_DATASET_FILENAME",
            status_code=400,
        )

    dataset_dir = get_allowlisted_dataset_dir()
    candidate = (dataset_dir / cleaned).resolve()
    if not candidate.is_relative_to(dataset_dir):
        raise AMBERException(
            message="Dataset file must reside inside the allowlisted dataset directory.",
            code="FORBIDDEN_DATASET_PATH",
            status_code=403,
        )

    if candidate.suffix.lower() not in ALLOWED_DATASET_EXTENSIONS:
        raise AMBERException(
            message="Unsupported dataset file extension; expected .txt or .csv.",
            code="INVALID_DATASET_EXTENSION",
            status_code=400,
        )

    if not candidate.exists() or not candidate.is_file():
        raise ResourceNotFoundError("DatasetFile", cleaned)

    return candidate


def _ingest_firms_source(
    db: Session,
    source_name: str,
    parse_fn: Callable[[IndiaBoundaryFilter], FirmsParseResult],
    create_detection_events: bool = True,
    detection_india_only: bool = True,
    boundary_filter: Optional[IndiaBoundaryFilter] = None,
) -> IngestionRun:
    """Ingest a parsed FIRMS source idempotently with full provenance, revisions, and audit."""
    active_boundary = boundary_filter or get_india_boundary_filter()

    run_id = new_uuid()
    started_at = utc_now()
    run = IngestionRun(
        id=run_id,
        source_file=source_name,
        started_at=started_at,
        status="running",
    )
    db.add(run)
    db.flush()

    parsed: Optional[FirmsParseResult] = None
    try:
        parsed = parse_fn(active_boundary)
        seen_hashes_in_file: set[str] = set()

        existing_map: dict[str, SatelliteObservation] = {}
        candidate_hashes = [obs.observation_hash for obs in parsed.observations]
        # Query existing hashes in chunks to respect SQLite parameter limits
        chunk_size = 500
        for i in range(0, len(candidate_hashes), chunk_size):
            chunk = candidate_hashes[i : i + chunk_size]
            rows = db.scalars(
                select(SatelliteObservation)
                .options(selectinload(SatelliteObservation.detection_event))
                .where(SatelliteObservation.observation_hash.in_(chunk))
            ).all()
            for row in rows:
                existing_map[row.observation_hash] = row

        duplicate_rows = 0
        updated_rows = 0
        created_detections = 0

        for obs in parsed.observations:
            if obs.observation_hash in seen_hashes_in_file:
                duplicate_rows += 1
                continue
            seen_hashes_in_file.add(obs.observation_hash)

            existing = existing_map.get(obs.observation_hash)
            if existing is not None:
                duplicate_rows += 1
                # Handle NRT-to-final or revised version updates without duplicating row
                has_revision = (
                    existing.version != obs.version
                    or existing.frp != obs.frp
                    or existing.bright_ti4 != obs.bright_ti4
                    or existing.bright_ti5 != obs.bright_ti5
                    or existing.raw_confidence != obs.raw_confidence
                )
                if has_revision:
                    max_rev = db.scalar(
                        select(func.max(SatelliteObservationRevision.revision_number)).where(
                            SatelliteObservationRevision.observation_id == existing.id
                        )
                    )
                    if max_rev is None:
                        # Snapshot legacy pre-revision row as revision 1 before applying update
                        db.add(
                            SatelliteObservationRevision(
                                observation_id=existing.id,
                                ingestion_run_id=existing.ingestion_run_id,
                                revision_number=1,
                                version=existing.version,
                                bright_ti4=existing.bright_ti4,
                                bright_ti5=existing.bright_ti5,
                                frp=existing.frp,
                                raw_confidence=existing.raw_confidence,
                                source_file=existing.source_file,
                                raw_record=dict(existing.raw_record),
                                recorded_at=existing.ingested_at,
                            )
                        )
                        next_rev = 2
                    else:
                        next_rev = max_rev + 1

                    now_ts = utc_now()
                    db.add(
                        SatelliteObservationRevision(
                            observation_id=existing.id,
                            ingestion_run_id=run.id,
                            revision_number=next_rev,
                            version=obs.version,
                            bright_ti4=obs.bright_ti4,
                            bright_ti5=obs.bright_ti5,
                            frp=obs.frp,
                            raw_confidence=obs.raw_confidence,
                            source_file=obs.source_file,
                            raw_record=dict(obs.raw_record),
                            recorded_at=now_ts,
                        )
                    )

                    existing.ingestion_run_id = run.id
                    existing.version = obs.version
                    existing.frp = obs.frp
                    existing.bright_ti4 = obs.bright_ti4
                    existing.bright_ti5 = obs.bright_ti5
                    existing.raw_confidence = obs.raw_confidence
                    existing.raw_record = dict(obs.raw_record)
                    existing.source_file = obs.source_file
                    existing.ingested_at = now_ts
                    existing.processing_status = "updated"

                    if existing.detection_event is not None:
                        det = existing.detection_event
                        det.confidence = HEURISTIC_CONFIDENCE_MAP[obs.raw_confidence]
                        det.evidence = {
                            "bright_ti4": obs.bright_ti4,
                            "bright_ti5": obs.bright_ti5,
                            "frp": obs.frp,
                            "raw_confidence": obs.raw_confidence,
                            "daynight": obs.daynight,
                        }
                        det.metadata_json = {
                            "satellite": obs.satellite,
                            "version": obs.version,
                            "source_file": obs.source_file,
                            "observation_hash": obs.observation_hash,
                            "within_india": obs.within_india,
                            "confidence_note": (
                                "Categorical FIRMS confidence ('low'/'nominal'/'high') mapped via "
                                "uncalibrated Phase 1 heuristic; not a calibrated fire probability."
                            ),
                        }
                        det.received_at = now_ts

                    updated_rows += 1
                continue

            detection_event_id: Optional[str] = None
            should_create_detection = create_detection_events and (
                not detection_india_only or obs.within_india
            )
            now_ts = utc_now()
            if should_create_detection:
                det_id = new_uuid()
                det = DetectionEvent(
                    id=det_id,
                    source_type="firms_viirs",
                    latitude=obs.latitude,
                    longitude=obs.longitude,
                    detected_at=obs.acquired_at,
                    received_at=now_ts,
                    confidence=HEURISTIC_CONFIDENCE_MAP[obs.raw_confidence],
                    evidence={
                        "bright_ti4": obs.bright_ti4,
                        "bright_ti5": obs.bright_ti5,
                        "frp": obs.frp,
                        "raw_confidence": obs.raw_confidence,
                        "daynight": obs.daynight,
                    },
                    metadata_json={
                        "satellite": obs.satellite,
                        "version": obs.version,
                        "source_file": obs.source_file,
                        "observation_hash": obs.observation_hash,
                        "within_india": obs.within_india,
                        "confidence_note": (
                            "Categorical FIRMS confidence ('low'/'nominal'/'high') mapped via "
                            "uncalibrated Phase 1 heuristic; not a calibrated fire probability."
                        ),
                    },
                    processing_status="received",
                    is_simulated=False,
                )
                db.add(det)
                detection_event_id = det_id
                created_detections += 1

            sat_obs_id = new_uuid()
            sat_obs = SatelliteObservation(
                id=sat_obs_id,
                observation_hash=obs.observation_hash,
                ingestion_run_id=run.id,
                detection_event_id=detection_event_id,
                satellite=obs.satellite,
                latitude=obs.latitude,
                longitude=obs.longitude,
                bright_ti4=obs.bright_ti4,
                bright_ti5=obs.bright_ti5,
                frp=obs.frp,
                raw_confidence=obs.raw_confidence,
                acquired_at=obs.acquired_at,
                daynight=obs.daynight,
                scan=obs.scan,
                track=obs.track,
                version=obs.version,
                within_india=obs.within_india,
                source_file=obs.source_file,
                processing_status="ingested",
                raw_record=dict(obs.raw_record),
                ingested_at=now_ts,
            )
            db.add(sat_obs)

            db.add(
                SatelliteObservationRevision(
                    observation_id=sat_obs_id,
                    ingestion_run_id=run.id,
                    revision_number=1,
                    version=obs.version,
                    bright_ti4=obs.bright_ti4,
                    bright_ti5=obs.bright_ti5,
                    frp=obs.frp,
                    raw_confidence=obs.raw_confidence,
                    source_file=obs.source_file,
                    raw_record=dict(obs.raw_record),
                    recorded_at=now_ts,
                )
            )
            existing_map[obs.observation_hash] = sat_obs

        db.flush()

        run.total_rows = parsed.total_rows
        run.valid_rows = parsed.valid_rows
        run.india_rows = parsed.india_rows
        run.outside_india_rows = parsed.outside_india_rows
        run.duplicate_rows = duplicate_rows
        run.updated_rows = updated_rows
        run.malformed_rows = parsed.malformed_rows
        run.created_detections = created_detections
        run.error_summary = [
            {"row_number": rej.row_number, "reason": rej.reason}
            for rej in parsed.rejections[:100]
        ]
        run.status = "completed"
        run.completed_at = utc_now()

        db.commit()
        db.refresh(run)
        logger.info(
            "Ingested %s: total=%d valid=%d india=%d outside=%d dup=%d updated=%d malformed=%d",
            run.source_file,
            run.total_rows,
            run.valid_rows,
            run.india_rows,
            run.outside_india_rows,
            run.duplicate_rows,
            run.updated_rows,
            run.malformed_rows,
        )
        return run
    except Exception as exc:
        db.rollback()
        logger.exception("Satellite ingestion failed for %s: %s", source_name, exc)
        # Persist failed IngestionRun in a separate session so audit history survives rollback
        error_entries = [
            {"row_number": rej.row_number, "reason": rej.reason}
            for rej in (parsed.rejections[:99] if parsed else [])
        ]
        error_entries.insert(0, {"row_number": 0, "reason": f"Ingestion failed: {exc}"})
        with Session(bind=db.get_bind()) as audit_db:
            failed_run = IngestionRun(
                id=run_id,
                source_file=source_name,
                started_at=started_at,
                completed_at=utc_now(),
                status="failed",
                total_rows=parsed.total_rows if parsed else 0,
                valid_rows=parsed.valid_rows if parsed else 0,
                india_rows=parsed.india_rows if parsed else 0,
                outside_india_rows=parsed.outside_india_rows if parsed else 0,
                duplicate_rows=0,
                updated_rows=0,
                malformed_rows=parsed.malformed_rows if parsed else 0,
                created_detections=0,
                error_summary=error_entries,
            )
            audit_db.add(failed_run)
            audit_db.commit()
        raise


def ingest_firms_dataset(
    db: Session,
    filename: str,
    create_detection_events: bool = True,
    detection_india_only: bool = True,
    boundary_filter: Optional[IndiaBoundaryFilter] = None,
) -> IngestionRun:
    """Ingest an allowlisted FIRMS file idempotently with full provenance and audit."""
    file_path = resolve_allowlisted_dataset_file(filename)
    return _ingest_firms_source(
        db=db,
        source_name=file_path.name,
        parse_fn=lambda boundary: parse_firms_file(file_path, boundary),
        create_detection_events=create_detection_events,
        detection_india_only=detection_india_only,
        boundary_filter=boundary_filter,
    )


def ingest_firms_live(
    db: Session,
    day_range: int = 1,
    date: Optional[str] = None,
    source: Optional[str] = None,
    create_detection_events: bool = True,
    detection_india_only: bool = True,
    boundary_filter: Optional[IndiaBoundaryFilter] = None,
    http_client: Optional[httpx.Client] = None,
) -> IngestionRun:
    """Fetch live VIIRS observations from NASA FIRMS API and ingest idempotently."""
    settings = get_settings()
    selected_source = (source or settings.firms_api_source).strip()
    source_name = f"firms_api:{selected_source}:{settings.firms_india_bbox}:days={day_range}" + (
        f":date={date}" if date else ""
    )

    def _fetch_and_parse(boundary: IndiaBoundaryFilter) -> FirmsParseResult:
        fetched = fetch_firms_area_csv(
            day_range=day_range,
            date=date,
            source=selected_source,
            http_client=http_client,
        )
        try:
            return parse_firms_csv_text(fetched.csv_text, fetched.source_label, boundary)
        except ValueError as exc:
            raise AMBERException(
                message=f"Malformed CSV returned by NASA FIRMS API: {exc}",
                code="FIRMS_MALFORMED_CSV",
                status_code=502,
            ) from exc

    return _ingest_firms_source(
        db=db,
        source_name=source_name,
        parse_fn=_fetch_and_parse,
        create_detection_events=create_detection_events,
        detection_india_only=detection_india_only,
        boundary_filter=boundary_filter,
    )


def list_satellite_observations(
    db: Session,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    within_india: Optional[bool] = None,
    confidence: Optional[str] = None,
    min_frp: Optional[float] = None,
    min_lat: Optional[float] = None,
    max_lat: Optional[float] = None,
    min_lon: Optional[float] = None,
    max_lon: Optional[float] = None,
    limit: int = 100,
    offset: int = 0,
) -> list[SatelliteObservation]:
    """Query satellite observations with date, region, and thermal filters."""
    stmt = select(SatelliteObservation)

    if within_india is not None:
        stmt = stmt.where(SatelliteObservation.within_india.is_(within_india))
    if confidence:
        stmt = stmt.where(SatelliteObservation.raw_confidence == confidence.lower())
    if min_frp is not None:
        stmt = stmt.where(SatelliteObservation.frp >= min_frp)
    if start_date:
        start_dt = datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        stmt = stmt.where(SatelliteObservation.acquired_at >= start_dt)
    if end_date:
        end_dt = datetime.strptime(end_date, "%Y-%m-%d").replace(
            tzinfo=timezone.utc
        ) + timedelta(days=1)
        stmt = stmt.where(SatelliteObservation.acquired_at < end_dt)
    if min_lat is not None:
        stmt = stmt.where(SatelliteObservation.latitude >= min_lat)
    if max_lat is not None:
        stmt = stmt.where(SatelliteObservation.latitude <= max_lat)
    if min_lon is not None:
        stmt = stmt.where(SatelliteObservation.longitude >= min_lon)
    if max_lon is not None:
        stmt = stmt.where(SatelliteObservation.longitude <= max_lon)

    stmt = (
        stmt.order_by(SatelliteObservation.acquired_at.desc(), SatelliteObservation.frp.desc())
        .offset(offset)
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


def get_satellite_observation_or_404(
    db: Session, observation_id: str
) -> SatelliteObservation:
    """Retrieve a single satellite observation with revision history or raise 404."""
    record = db.scalar(
        select(SatelliteObservation)
        .options(selectinload(SatelliteObservation.revisions))
        .where(SatelliteObservation.id == observation_id)
    )
    if record is None:
        raise ResourceNotFoundError("SatelliteObservation", observation_id)
    return record


def get_satellite_stats(db: Session) -> SatelliteStatsRead:
    """Return aggregate satellite observation statistics and recent ingestion runs."""
    row = db.execute(
        select(
            func.count(SatelliteObservation.id),
            func.sum(case((SatelliteObservation.within_india.is_(True), 1), else_=0)),
            func.count(SatelliteObservation.detection_event_id),
            func.avg(SatelliteObservation.frp),
            func.max(SatelliteObservation.frp),
        )
    ).one()

    total_obs = int(row[0] or 0)
    india_obs = int(row[1] or 0)
    outside_obs = total_obs - india_obs
    linked_det = int(row[2] or 0)
    avg_frp = row[3]
    max_frp = row[4]

    conf_breakdown = {"low": 0, "nominal": 0, "high": 0}
    for cat, count in db.execute(
        select(SatelliteObservation.raw_confidence, func.count(SatelliteObservation.id)).group_by(
            SatelliteObservation.raw_confidence
        )
    ):
        if cat in conf_breakdown:
            conf_breakdown[cat] = int(count)

    runs = list(
        db.scalars(
            select(IngestionRun).order_by(IngestionRun.started_at.desc()).limit(10)
        ).all()
    )

    return SatelliteStatsRead(
        total_observations=total_obs,
        india_observations=india_obs,
        outside_india_observations=outside_obs,
        linked_detection_events=linked_det,
        avg_frp_mw=round(float(avg_frp), 3) if avg_frp is not None else None,
        max_frp_mw=round(float(max_frp), 3) if max_frp is not None else None,
        confidence_breakdown=conf_breakdown,
        recent_ingestion_runs=[IngestionRunRead.model_validate(r) for r in runs],
    )
