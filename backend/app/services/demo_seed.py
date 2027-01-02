"""Idempotent demonstration data seeder for empty production ephemeral databases."""

import logging
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.domain import Alert, DetectionEvent, Incident, utc_now

logger = logging.getLogger("amber.services.demo_seed")


def seed_demo_data_if_empty(db: Session) -> bool:
    """Seed clearly labelled [SIMULATED] demo incidents, detections, and alerts if empty.

    Returns True when demonstration records were inserted, False if incidents already exist.
    """
    existing_incidents = db.scalar(select(func.count(Incident.id))) or 0
    if existing_incidents > 0:
        return False

    now = utc_now()
    sample_incidents = [
        Incident(
            title="[SIMULATED] Thermal Anomaly near Hazira Industrial Belt",
            latitude=21.1161,
            longitude=72.6331,
            first_detected_at=now,
            last_updated_at=now,
            verification_status="pending",
            severity="high",
            confidence=0.78,
            incident_status="monitoring",
            description="Simulated demonstration incident for multi-source monitoring.",
            created_by="system-demo-seed",
            supporting_evidence={
                "note": "Demonstration record only; not a live satellite detection.",
                "sources": ["firms_viirs", "iot_sensor"],
            },
            is_simulated=True,
        ),
        Incident(
            title="[SIMULATED] Forest Canopy Hotspot near Simlipal Reserve",
            latitude=21.9333,
            longitude=86.3333,
            first_detected_at=now,
            last_updated_at=now,
            verification_status="unverified",
            severity="medium",
            confidence=0.61,
            incident_status="open",
            description="Simulated demonstration incident awaiting operator verification.",
            created_by="system-demo-seed",
            supporting_evidence={
                "note": "Demonstration record only; requires verification.",
                "sources": ["firms_viirs"],
            },
            is_simulated=True,
        ),
        Incident(
            title="[SIMULATED] Smoke Signature at Pithampur Industrial Area",
            latitude=22.6134,
            longitude=75.6826,
            first_detected_at=now,
            last_updated_at=now,
            verification_status="verified",
            severity="critical",
            confidence=0.89,
            incident_status="verified",
            description="Simulated critical demonstration incident.",
            created_by="system-demo-seed",
            supporting_evidence={
                "note": "Demonstration record only; multi-source simulation.",
                "sources": ["cv_camera", "iot_sensor"],
            },
            is_simulated=True,
        ),
    ]
    db.add_all(sample_incidents)
    db.flush()

    sample_detections = [
        DetectionEvent(
            source_type="firms_viirs",
            latitude=21.1161,
            longitude=72.6331,
            detected_at=now,
            received_at=now,
            confidence=0.76,
            evidence={"bright_ti4": 342.1, "bright_ti5": 295.4, "frp": 38.5},
            metadata_json={"satellite": "N21", "note": "Simulated sample"},
            processing_status="correlated",
            is_simulated=True,
        ),
        DetectionEvent(
            source_type="cv_camera",
            latitude=22.6134,
            longitude=75.6826,
            detected_at=now,
            received_at=now,
            confidence=0.89,
            evidence={"label": "smoke", "model": "placeholder"},
            metadata_json={"camera_id": "CAM-DEMO-01", "note": "Simulated sample"},
            processing_status="correlated",
            is_simulated=True,
        ),
        DetectionEvent(
            source_type="iot_sensor",
            latitude=21.1165,
            longitude=72.6335,
            detected_at=now,
            received_at=now,
            confidence=0.82,
            evidence={"temperature_c": 68.4, "smoke_ppm": 410},
            metadata_json={"device_id": "ESP32-DEMO-01", "note": "Simulated sample"},
            processing_status="correlated",
            is_simulated=True,
        ),
    ]
    db.add_all(sample_detections)

    sample_alerts = [
        Alert(
            incident_id=sample_incidents[2].id,
            alert_level="level_2_verified",
            message="[SIMULATED] Verified industrial smoke & thermal event in Pithampur demo zone. Awaiting operator approval.",
            target_area="Pithampur Industrial Area, MP",
            created_by="system-demo-seed",
            approval_status="pending_approval",
            delivery_status="not_sent",
            created_at=now,
        ),
        Alert(
            incident_id=sample_incidents[0].id,
            alert_level="level_1_watch",
            message="[SIMULATED] Watch-level thermal anomaly near Hazira demo zone. Verification requested.",
            target_area="Hazira Industrial Belt, GJ",
            created_by="system-demo-seed",
            approval_status="pending_approval",
            delivery_status="not_sent",
            created_at=now,
        ),
    ]
    db.add_all(sample_alerts)
    db.commit()
    logger.info("Seeded 3 [SIMULATED] demo incidents, 3 detections, and 2 provisional alerts.")
    return True
