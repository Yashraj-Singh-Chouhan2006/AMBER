"""Phase 4 backend tests: evidence investigation, incident lifecycle, alerts, and auditability."""

from datetime import datetime, timezone

from app.database.session import get_db
from app.main import app
from app.models.domain import CameraDetection, IngestionRun, SatelliteObservation


def _seed_upstream_evidence(client) -> tuple[str, str]:
    override = app.dependency_overrides[get_db]
    db = next(override())
    try:
        run = IngestionRun(source_file="phase4_test.csv", status="completed")
        db.add(run)
        db.flush()

        sat = SatelliteObservation(
            observation_hash="phase4_sat_hash_001",
            ingestion_run_id=run.id,
            satellite="N21",
            latitude=22.7196,
            longitude=75.8577,
            bright_ti4=341.0,
            bright_ti5=294.0,
            frp=19.2,
            raw_confidence="nominal",
            acquired_at=datetime(2026, 12, 27, 7, 20, tzinfo=timezone.utc),
            daynight="D",
            scan=0.4,
            track=0.4,
            version="2.0NRT",
            within_india=True,
            source_file="phase4_test.csv",
            raw_record={"confidence": "n"},
        )
        cam = CameraDetection(
            camera_id="cam-indore-01",
            latitude=22.7250,
            longitude=75.8600,
            captured_at=datetime(2026, 12, 27, 7, 25, tzinfo=timezone.utc),
            processed_at=datetime(2026, 12, 27, 7, 25, tzinfo=timezone.utc),
            model_name="yolo11s",
            model_version="t22-v1",
            predicted_class="smoke",
            raw_confidence=0.62,
            detections_json=[],
            image_width=640,
            image_height=640,
            image_reference="cam-indore-01/frame.jpg",
            inference_duration_ms=42.0,
            source_metadata={},
        )
        db.add_all([sat, cam])
        db.commit()
        db.refresh(sat)
        db.refresh(cam)
        return sat.id, cam.id
    finally:
        db.close()


def test_evidence_investigation_returns_distinct_sources_and_disclaimer(client) -> None:
    sat_id, cam_id = _seed_upstream_evidence(client)

    resp = client.get(
        "/api/v1/evidence/investigate",
        params={"within_india": "true", "predicted_class": "smoke"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["counts"]["satellite_observations"] == 1
    assert body["counts"]["camera_detections"] == 1
    assert body["satellite_observations"][0]["id"] == sat_id
    assert body["camera_detections"][0]["id"] == cam_id
    assert "uncalibrated" in body["assessment_disclaimer"].lower()


def test_incident_creation_evidence_validation_lifecycle_and_audit(client) -> None:
    sat_id, cam_id = _seed_upstream_evidence(client)

    # Nonexistent evidence reference must fail with 404
    bad_ref = client.post(
        "/api/v1/incidents",
        headers={"X-Operator-Id": "op-sharma"},
        json={
            "title": "Invalid Evidence Test",
            "latitude": 22.72,
            "longitude": 75.86,
            "severity": "medium",
            "evidence_links": [
                {"evidence_type": "satellite_observation", "evidence_id": "nonexistent-id"}
            ],
        },
    )
    assert bad_ref.status_code == 404

    # Create incident with validated satellite evidence
    created = client.post(
        "/api/v1/incidents",
        headers={"X-Operator-Id": "op-sharma"},
        json={
            "title": "Indore Thermal & Smoke Investigation",
            "latitude": 22.72,
            "longitude": 75.86,
            "severity": "high",
            "description": "Operator reviewing VIIRS hotspot alongside tower camera.",
            "investigation_notes": "Initial review of VIIRS hotspot.",
            "evidence_links": [
                {
                    "evidence_type": "satellite_observation",
                    "evidence_id": sat_id,
                    "notes": "Primary VIIRS anomaly",
                }
            ],
        },
    )
    assert created.status_code == 201
    inc_id = created.json()["id"]
    assert created.json()["created_by"] == "op-sharma"

    # Link camera detection post-creation; duplicate link must return 409
    link_resp = client.post(
        f"/api/v1/incidents/{inc_id}/evidence",
        headers={"X-Operator-Id": "op-sharma"},
        json={"evidence_type": "camera_detection", "evidence_id": cam_id, "notes": "Tower smoke"},
    )
    assert link_resp.status_code == 201

    dup_resp = client.post(
        f"/api/v1/incidents/{inc_id}/evidence",
        headers={"X-Operator-Id": "op-sharma"},
        json={"evidence_type": "camera_detection", "evidence_id": cam_id},
    )
    assert dup_resp.status_code == 409

    # Missing operator identity on PATCH must fail with 422
    no_op = client.patch(f"/api/v1/incidents/{inc_id}", json={"incident_status": "monitoring"})
    assert no_op.status_code == 422

    # Valid lifecycle transitions
    assert (
        client.patch(
            f"/api/v1/incidents/{inc_id}",
            headers={"X-Operator-Id": "op-sharma"},
            json={"incident_status": "monitoring", "investigation_notes": "Tracking persistence"},
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/v1/incidents/{inc_id}",
            headers={"X-Operator-Id": "op-verma"},
            json={"incident_status": "false_alarm", "severity": "low"},
        ).status_code
        == 200
    )

    # Terminal false_alarm -> verified must be rejected
    invalid_trans = client.patch(
        f"/api/v1/incidents/{inc_id}",
        headers={"X-Operator-Id": "op-verma"},
        json={"incident_status": "verified"},
    )
    assert invalid_trans.status_code == 422
    assert invalid_trans.json()["error"]["code"] == "INVALID_STATUS_TRANSITION"

    # Detail & append-only audit trail
    detail = client.get(f"/api/v1/incidents/{inc_id}/detail")
    assert detail.status_code == 200
    detail_json = detail.json()
    assert len(detail_json["evidence_links"]) == 2
    actions = [entry["action"] for entry in detail_json["audit_logs"]]
    assert "incident_created" in actions
    assert "evidence_linked" in actions
    assert "status_transition" in actions
    assert "severity_changed" in actions

    # Audit log has no delete/update routes
    assert client.delete(f"/api/v1/incidents/{inc_id}/audit").status_code == 405


def test_alert_creation_authorization_and_audit(client) -> None:
    inc = client.post(
        "/api/v1/incidents",
        headers={"X-Operator-Id": "op-sharma"},
        json={"title": "Alert Workflow Incident", "latitude": 21.1, "longitude": 72.6},
    ).json()

    alert_resp = client.post(
        "/api/v1/alerts",
        headers={"X-Operator-Id": "op-sharma"},
        json={
            "incident_id": inc["id"],
            "alert_level": "level_2_verified",
            "message": "Provisional alert pending supervisor authorization.",
            "target_area": "Hazira 5km buffer",
            "supporting_evidence": {"note": "Reviewed VIIRS + camera"},
        },
    )
    assert alert_resp.status_code == 201
    alert = alert_resp.json()
    assert alert["approval_status"] == "pending_approval"
    assert alert["delivery_status"] == "not_sent"

    # Cannot issue_internal before approval
    premature = client.post(
        f"/api/v1/alerts/{alert['id']}/authorize",
        headers={"X-Operator-Id": "op-supervisor"},
        json={"action": "issue_internal"},
    )
    assert premature.status_code == 422

    # Missing operator ID rejected
    no_op = client.post(f"/api/v1/alerts/{alert['id']}/authorize", json={"action": "approve"})
    assert no_op.status_code == 422

    # Approve then issue_internal
    approved = client.post(
        f"/api/v1/alerts/{alert['id']}/authorize",
        headers={"X-Operator-Id": "op-supervisor"},
        json={"action": "approve", "notes": "Evidence verified"},
    )
    assert approved.status_code == 200
    assert approved.json()["approval_status"] == "approved"
    assert approved.json()["approved_by"] == "op-supervisor"

    issued = client.post(
        f"/api/v1/alerts/{alert['id']}/authorize",
        headers={"X-Operator-Id": "op-supervisor"},
        json={"action": "issue_internal", "notes": "Internal dispatch logged"},
    )
    assert issued.status_code == 200
    assert issued.json()["delivery_status"] == "internal_authorized"
    assert issued.json()["issued_at"] is not None

    audit = client.get(f"/api/v1/alerts/{alert['id']}/audit").json()
    assert [a["action"] for a in audit] == [
        "alert_created",
        "alert_approved",
        "alert_issued_internal",
    ]
