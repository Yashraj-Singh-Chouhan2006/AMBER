"""SQLAlchemy ORM models for DetectionEvent, Incident, and Alert."""

from datetime import datetime, timezone
from typing import Any, Optional
from uuid import uuid4

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    desc,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def utc_now() -> datetime:
    """Return timezone-aware current UTC timestamp."""
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    """Generate a string UUID4 primary key."""
    return str(uuid4())


class DetectionEvent(Base):
    """Normalized observation from NASA FIRMS, Computer Vision, or IoT sensors."""

    __tablename__ = "detection_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    source_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)
    evidence: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    metadata_json: Mapped[dict[str, Any]] = mapped_column("metadata", JSON, nullable=False, default=dict)
    processing_status: Mapped[str] = mapped_column(String(40), nullable=False, default="received", index=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    __table_args__ = (
        Index("ix_detection_events_coords", "latitude", "longitude"),
    )


class Incident(Base):
    """Correlated or operator-logged fire/thermal incident."""

    __tablename__ = "incidents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    first_detected_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )
    last_updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )
    verification_status: Mapped[str] = mapped_column(String(40), nullable=False, default="unverified", index=True)
    severity: Mapped[str] = mapped_column(String(30), nullable=False, default="medium", index=True)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.5)
    incident_status: Mapped[str] = mapped_column(String(40), nullable=False, default="open", index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    investigation_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    supporting_evidence: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    alerts: Mapped[list["Alert"]] = relationship(
        "Alert", back_populates="incident", cascade="all, delete-orphan"
    )
    evidence_links: Mapped[list["IncidentEvidenceLink"]] = relationship(
        "IncidentEvidenceLink",
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="IncidentEvidenceLink.created_at.asc()",
    )

    __table_args__ = (
        Index("ix_incidents_coords", "latitude", "longitude"),
    )


class Alert(Base):
    """Controlled alert record associated with an Incident."""

    __tablename__ = "alerts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    alert_level: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    target_area: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    supporting_evidence: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    created_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    approval_status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="pending_approval", index=True
    )
    approved_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    rejected_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    rejected_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    issued_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    delivery_status: Mapped[str] = mapped_column(String(40), nullable=False, default="not_sent")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )

    incident: Mapped[Incident] = relationship("Incident", back_populates="alerts")


class IncidentEvidenceLink(Base):
    """Typed link associating an Incident with validated upstream evidence records."""

    __tablename__ = "incident_evidence_links"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    incident_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    evidence_type: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    evidence_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    linked_by: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )

    incident: Mapped[Incident] = relationship("Incident", back_populates="evidence_links")

    __table_args__ = (
        UniqueConstraint(
            "incident_id",
            "evidence_type",
            "evidence_id",
            name="uq_incident_evidence_link",
        ),
    )


class OperatorAuditLog(Base):
    """Append-only operator action audit record for incidents and alerts."""

    __tablename__ = "operator_audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    entity_type: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    action: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    operator_id: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    previous_state: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    new_state: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )


class IngestionRun(Base):
    """Auditable record of a local satellite dataset ingestion execution."""

    __tablename__ = "ingestion_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    source_file: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="running")
    total_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    valid_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    india_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    outside_india_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    duplicate_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    malformed_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_detections: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    error_summary: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)

    observations: Mapped[list["SatelliteObservation"]] = relationship(
        "SatelliteObservation", back_populates="ingestion_run"
    )


class SatelliteObservation(Base):
    """Source-specific NASA FIRMS satellite thermal anomaly observation."""

    __tablename__ = "satellite_observations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    observation_hash: Mapped[str] = mapped_column(
        String(64), nullable=False, unique=True, index=True
    )
    ingestion_run_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("ingestion_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    detection_event_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("detection_events.id", ondelete="SET NULL"), nullable=True, unique=True
    )
    satellite: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    bright_ti4: Mapped[float] = mapped_column(Float, nullable=False)
    bright_ti5: Mapped[float] = mapped_column(Float, nullable=False)
    frp: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    raw_confidence: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    acquired_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    daynight: Mapped[str] = mapped_column(String(4), nullable=False)
    scan: Mapped[float] = mapped_column(Float, nullable=False)
    track: Mapped[float] = mapped_column(Float, nullable=False)
    version: Mapped[str] = mapped_column(String(30), nullable=False)
    within_india: Mapped[bool] = mapped_column(Boolean, nullable=False, index=True)
    source_file: Mapped[str] = mapped_column(String(255), nullable=False)
    processing_status: Mapped[str] = mapped_column(String(40), nullable=False, default="ingested")
    raw_record: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)

    ingestion_run: Mapped[IngestionRun] = relationship("IngestionRun", back_populates="observations")
    detection_event: Mapped[Optional[DetectionEvent]] = relationship("DetectionEvent")
    revisions: Mapped[list["SatelliteObservationRevision"]] = relationship(
        "SatelliteObservationRevision",
        back_populates="observation",
        order_by="SatelliteObservationRevision.revision_number.asc()",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_satellite_observations_coords", "latitude", "longitude"),
        Index(
            "ix_sat_obs_india_acq_frp",
            "within_india",
            desc("acquired_at"),
            desc("frp"),
        ),
        Index("ix_sat_obs_acq_frp", desc("acquired_at"), desc("frp")),
        Index(
            "ix_sat_obs_conf_acq_frp",
            "raw_confidence",
            desc("acquired_at"),
            desc("frp"),
        ),
    )


class SatelliteObservationRevision(Base):
    """Immutable historical snapshot of a SatelliteObservation version."""

    __tablename__ = "satellite_observation_revisions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    observation_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("satellite_observations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    ingestion_run_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("ingestion_runs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    version: Mapped[str] = mapped_column(String(30), nullable=False)
    bright_ti4: Mapped[float] = mapped_column(Float, nullable=False)
    bright_ti5: Mapped[float] = mapped_column(Float, nullable=False)
    frp: Mapped[float] = mapped_column(Float, nullable=False)
    raw_confidence: Mapped[str] = mapped_column(String(20), nullable=False)
    source_file: Mapped[str] = mapped_column(String(255), nullable=False)
    raw_record: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    observation: Mapped[SatelliteObservation] = relationship(
        "SatelliteObservation", back_populates="revisions"
    )

    __table_args__ = (
        UniqueConstraint("observation_id", "revision_number", name="uq_sat_obs_rev_num"),
    )


class CameraDetection(Base):
    """Camera-based computer-vision detection kept separate from FIRMS observations."""

    __tablename__ = "camera_detections"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    detection_event_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("detection_events.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    source_type: Mapped[str] = mapped_column(String(40), nullable=False, default="cv_camera")
    camera_id: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    captured_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    processed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )
    model_name: Mapped[str] = mapped_column(String(120), nullable=False)
    model_version: Mapped[str] = mapped_column(String(60), nullable=False)
    runtime_backend: Mapped[str] = mapped_column(String(60), nullable=False, default="onnxruntime_cpu")
    predicted_class: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    raw_confidence: Mapped[float] = mapped_column(Float, nullable=False)
    detections_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    image_width: Mapped[int] = mapped_column(Integer, nullable=False)
    image_height: Mapped[int] = mapped_column(Integer, nullable=False)
    image_reference: Mapped[str] = mapped_column(String(255), nullable=False)
    inference_duration_ms: Mapped[float] = mapped_column(Float, nullable=False)
    source_metadata: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    processing_status: Mapped[str] = mapped_column(String(40), nullable=False, default="received")
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    __table_args__ = (
        Index("ix_camera_detections_coords", "latitude", "longitude"),
    )


class EvidenceCorrelation(Base):
    """Provisional spatial-temporal association between SatelliteObservation and CameraDetection."""

    __tablename__ = "evidence_correlations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    satellite_observation_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("satellite_observations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    camera_detection_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("camera_detections.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    distance_km: Mapped[float] = mapped_column(Float, nullable=False)
    time_delta_minutes: Mapped[float] = mapped_column(Float, nullable=False)
    spatial_radius_km: Mapped[float] = mapped_column(Float, nullable=False)
    temporal_window_minutes: Mapped[float] = mapped_column(Float, nullable=False)
    association_score: Mapped[float] = mapped_column(Float, nullable=False)
    evidence_summary: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    correlation_status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="candidate_association", index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, index=True
    )

    satellite_observation: Mapped[SatelliteObservation] = relationship("SatelliteObservation")
    camera_detection: Mapped[CameraDetection] = relationship("CameraDetection")

    __table_args__ = (
        UniqueConstraint(
            "satellite_observation_id",
            "camera_detection_id",
            name="uq_sat_cam_correlation",
        ),
    )
