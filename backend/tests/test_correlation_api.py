"""Tests for Phase 3 Satellite-Camera Evidence Correlation engine and API."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.main import app
from app.models.domain import CameraDetection, IngestionRun, SatelliteObservation


def _seed_sat_and_cam(db: Session) -> dict[str, str]:
    t0 = datetime(2026, 12, 20, 10, 0, 0, tzinfo=timezone.utc)
    run = IngestionRun(source_file="test_corr.csv", status="completed", total_rows=2, valid_rows=2)
    db.add(run)
    db.flush()

    sat_near = SatelliteObservation(
        observation_hash="hash_near",
        ingestion_run_id=run.id,
        satellite="NOAA-21",
        latitude=21.1161,
        longitude=72.6331,
        bright_ti4=335.0,
        bright_ti5=295.0,
        frp=18.5,
        raw_confidence="high",
        acquired_at=t0,
        daynight="D",
        scan=0.4,
        track=0.4,
        version="2.0NRT",
        within_india=True,
        source_file="test_corr.csv",
    )
    sat_far_time = SatelliteObservation(
        observation_hash="hash_far_time",
        ingestion_run_id=run.id,
        satellite="NOAA-21",
        latitude=21.1200,
        longitude=72.6350,
        bright_ti4=320.0,
        bright_ti5=290.0,
        frp=9.0,
        raw_confidence="nominal",
        acquired_at=t0 - timedelta(hours=12),
        daynight="N",
        scan=0.4,
        track=0.4,
        version="2.0NRT",
        within_india=True,
        source_file="test_corr.csv",
    )
    sat_far_space = SatelliteObservation(
        observation_hash="hash_far_space",
        ingestion_run_id=run.id,
        satellite="NOAA-21",
        latitude=23.0000,
        longitude=75.0000,
        bright_ti4=325.0,
        bright_ti5=292.0,
        frp=12.0,
        raw_confidence="nominal",
        acquired_at=t0 + timedelta(minutes=10),
        daynight="D",
        scan=0.4,
        track=0.4,
        version="2.0NRT",
        within_india=True,
        source_file="test_corr.csv",
    )
    db.add_all([sat_near, sat_far_time, sat_far_space])

    cam_match = CameraDetection(
        camera_id="cam-match-01",
        latitude=21.1300,
        longitude=72.6400,  # ~1.7 km from sat_near
        captured_at=t0 + timedelta(minutes=25),
        processed_at=t0 + timedelta(minutes=26),
        model_name="yolo11s-fire-v1",
        model_version="1.0.0",
        predicted_class="fire",
        raw_confidence=0.82,
        image_width=640,
        image_height=360,
        image_reference="frame1.jpg#sha256:1111",
        inference_duration_ms=120.0,
        is_simulated=True,
    )
    cam_no_coords = CameraDetection(
        camera_id="cam-no-coords",
        latitude=None,
        longitude=None,
        captured_at=t0,
        processed_at=t0,
        model_name="yolo11s-fire-v1",
        model_version="1.0.0",
        predicted_class="smoke",
        raw_confidence=0.65,
        image_width=640,
        image_height=360,
        image_reference="frame2.jpg#sha256:2222",
        inference_duration_ms=110.0,
        is_simulated=True,
    )
    cam_no_captured_at = CameraDetection(
        camera_id="cam-fallback-ts",
        latitude=21.1200,
        longitude=72.6340,
        captured_at=None,
        processed_at=t0 + timedelta(minutes=45),
        model_name="yolo11s-fire-v1",
        model_version="1.0.0",
        predicted_class="smoke",
        raw_confidence=0.71,
        image_width=640,
        image_height=360,
        image_reference="frame3.jpg#sha256:3333",
        inference_duration_ms=115.0,
        is_simulated=True,
    )
    db.add_all([cam_match, cam_no_coords, cam_no_captured_at])
    db.commit()
    return {
        "sat_near": sat_near.id,
        "cam_match": cam_match.id,
        "cam_fallback": cam_no_captured_at.id,
    }


def test_correlation_spatial_temporal_dedup_and_safety(client: TestClient) -> None:
    override = app.dependency_overrides[get_db]
    db_gen = override()
    db = next(db_gen)
    try:
        ids = _seed_sat_and_cam(db)
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass

    # First run: matches sat_near with cam_match & cam_fallback, skips cam_no_coords, ignores far time/space
    run1 = client.post(
        "/api/v1/correlation/run",
        json={"spatial_radius_km": 10.0, "temporal_window_minutes": 180.0, "india_only": True},
    )
    assert run1.status_code == 200
    body1 = run1.json()
    assert body1["camera_candidates_evaluated"] == 2
    assert body1["skipped_missing_coordinates"] == 1
    assert body1["new_associations"] == 2
    assert body1["existing_associations"] == 0
    assert "does not confirm a wildfire" in body1["safety_note"]

    # Second run with same params: zero duplicate associations
    run2 = client.post(
        "/api/v1/correlation/run",
        json={"spatial_radius_km": 10.0, "temporal_window_minutes": 180.0, "india_only": True},
    )
    assert run2.status_code == 200
    assert run2.json()["new_associations"] == 0
    assert run2.json()["existing_associations"] == 2

    # List & filter
    listed = client.get("/api/v1/correlation?camera_id=cam-match-01").json()
    assert len(listed) == 1
    corr_id = listed[0]["id"]
    assert listed[0]["distance_km"] < 5.0
    assert listed[0]["time_delta_minutes"] == 25.0

    # Detail with chronological timeline
    detail = client.get(f"/api/v1/correlation/{corr_id}")
    assert detail.status_code == 200
    tl = detail.json()["timeline"]
    assert len(tl) == 2
    assert tl[0]["source_type"] == "firms_viirs"
    assert tl[1]["source_type"] == "cv_camera"

    # Observation lookup
    by_sat = client.get(f"/api/v1/correlation/observation/{ids['sat_near']}?source=satellite")
    assert by_sat.status_code == 200
    assert len(by_sat.json()) == 2

    assert client.get("/api/v1/correlation/nonexistent-id").status_code == 404

    # Safety invariant: zero automatic Incidents or Alerts
    assert client.get("/api/v1/incidents").json() == []
    assert client.get("/api/v1/alerts").json() == []


def test_correlation_invalid_inputs_return_422(client: TestClient) -> None:
    bad_radius = client.post("/api/v1/correlation/run", json={"spatial_radius_km": -5.0})
    assert bad_radius.status_code == 422

    bad_dt = client.get("/api/v1/correlation?start_date=not-a-date")
    assert bad_dt.status_code == 422
    assert bad_dt.json()["error"]["code"] == "INVALID_TIMESTAMP"
