"""Integration tests for Satellite Intelligence ingestion, revisions, sync, failures, and UTC."""

from pathlib import Path
import tempfile

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.domain import IngestionRun, SatelliteObservation


def test_satellite_ingest_security_rejects_traversal(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/satellite/ingest",
        json={"filename": "../secret.txt"},
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_DATASET_FILENAME"


def test_satellite_revisions_detection_sync_and_utc_serialization(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_path = Path(tmp_dir)
        monkeypatch.setenv("RAW_DATA_DIR", str(tmp_path))
        get_settings.cache_clear()

        nrt_file = tmp_path / "test_nrt.txt"
        nrt_file.write_text(
            "\n".join(
                [
                    "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight",
                    # India (Indore)
                    "22.71960,75.85770,341.78,0.44,0.39,2026-11-07,06:18,N21,nominal,2.0NRT,296.73,45.76,D",
                    # Outside India (Thailand)
                    "14.63308,101.96581,339.67,0.44,0.38,2026-11-08,06:16,N21,high,2.0NRT,293.98,5.50,D",
                    # Malformed row
                    "200.0,75.0,330.0,0.4,0.4,2026-11-07,06:18,N21,low,2.0NRT,290.0,1.0,D",
                ]
            ),
            encoding="utf-8",
        )

        # 1. Initial ingest -> creates revision 1
        r1 = client.post("/api/v1/satellite/ingest", json={"filename": "test_nrt.txt"})
        assert r1.status_code == 201
        run1 = r1.json()
        assert run1["total_rows"] == 3
        assert run1["valid_rows"] == 2
        assert run1["india_rows"] == 1
        assert run1["outside_india_rows"] == 1
        assert run1["malformed_rows"] == 1
        assert run1["created_detections"] == 1
        assert run1["started_at"].endswith("Z")
        assert run1["completed_at"].endswith("Z")

        india_obs = client.get("/api/v1/satellite/observations?within_india=true").json()
        assert len(india_obs) == 1
        obs_id = india_obs[0]["id"]
        assert india_obs[0]["acquired_at"].endswith("Z")
        assert india_obs[0]["ingested_at"].endswith("Z")

        detail_1 = client.get(f"/api/v1/satellite/observations/{obs_id}").json()
        assert len(detail_1["revisions"]) == 1
        assert detail_1["revisions"][0]["revision_number"] == 1
        assert detail_1["revisions"][0]["version"] == "2.0NRT"
        assert detail_1["revisions"][0]["frp"] == 45.76
        assert detail_1["revisions"][0]["recorded_at"].endswith("Z")

        # 2. Idempotent re-ingest of identical file -> no new revision
        r2 = client.post("/api/v1/satellite/ingest", json={"filename": "test_nrt.txt"})
        assert r2.status_code == 201
        run2 = r2.json()
        assert run2["duplicate_rows"] == 2
        assert run2["updated_rows"] == 0
        assert run2["created_detections"] == 0

        # 3. NRT-to-final update -> creates revision 2, preserves rev 1, syncs DetectionEvent
        final_file = tmp_path / "test_final.txt"
        final_file.write_text(
            "\n".join(
                [
                    "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight",
                    "22.71960,75.85770,342.10,0.44,0.39,2026-11-07,06:18,N21,high,2.0,296.90,48.10,D",
                ]
            ),
            encoding="utf-8",
        )
        r3 = client.post("/api/v1/satellite/ingest", json={"filename": "test_final.txt"})
        assert r3.status_code == 201
        run3 = r3.json()
        assert run3["duplicate_rows"] == 1
        assert run3["updated_rows"] == 1
        assert run3["created_detections"] == 0

        # 4. Re-ingest same final version -> no additional revision
        r4 = client.post("/api/v1/satellite/ingest", json={"filename": "test_final.txt"})
        assert r4.status_code == 201
        assert r4.json()["updated_rows"] == 0

        # 5. Third revision (2.1) -> verify ordering 1, 2, 3 and immutable rev 1
        rev3_file = tmp_path / "test_rev3.txt"
        rev3_file.write_text(
            "\n".join(
                [
                    "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight",
                    "22.71960,75.85770,343.00,0.44,0.39,2026-11-07,06:18,N21,high,2.1,297.10,51.25,D",
                ]
            ),
            encoding="utf-8",
        )
        r5 = client.post("/api/v1/satellite/ingest", json={"filename": "test_rev3.txt"})
        assert r5.status_code == 201
        assert r5.json()["updated_rows"] == 1

        detail_final = client.get(f"/api/v1/satellite/observations/{obs_id}").json()
        revs = detail_final["revisions"]
        assert [rev["revision_number"] for rev in revs] == [1, 2, 3]
        assert revs[0]["version"] == "2.0NRT"
        assert revs[0]["frp"] == 45.76
        assert revs[0]["raw_confidence"] == "nominal"
        assert revs[0]["raw_record"]["version"] == "2.0NRT"
        assert revs[1]["version"] == "2.0"
        assert revs[1]["frp"] == 48.10
        assert revs[2]["version"] == "2.1"
        assert revs[2]["frp"] == 51.25

        # 6. Verify linked DetectionEvent was synchronized without duplicating
        detections = client.get("/api/v1/detections?source_type=firms_viirs").json()
        assert len(detections) == 1
        det = detections[0]
        assert det["confidence"] == 0.90  # updated from nominal (0.60) -> high (0.90)
        assert det["evidence"]["frp"] == 51.25
        assert det["evidence"]["raw_confidence"] == "high"
        assert det["metadata"]["version"] == "2.1"
        assert det["metadata"]["source_file"] == "test_rev3.txt"
        assert "not a calibrated fire probability" in det["metadata"]["confidence_note"]
        assert det["detected_at"].endswith("Z")
        assert det["received_at"].endswith("Z")

        get_settings.cache_clear()


def test_failed_ingestion_rolls_back_observations_and_persists_failed_run(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    with tempfile.TemporaryDirectory() as tmp_dir:
        tmp_path = Path(tmp_dir)
        monkeypatch.setenv("RAW_DATA_DIR", str(tmp_path))
        get_settings.cache_clear()

        firms_file = tmp_path / "fail_midway.txt"
        firms_file.write_text(
            "\n".join(
                [
                    "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight",
                    "22.71960,75.85770,341.78,0.44,0.39,2026-11-07,06:18,N21,nominal,2.0NRT,296.73,45.76,D",
                ]
            ),
            encoding="utf-8",
        )

        # Simulate a DB failure right before final commit
        orig_commit = Session.commit
        call_count = {"n": 0}

        def failing_first_commit(self: Session) -> None:
            call_count["n"] += 1
            if call_count["n"] == 1:
                raise RuntimeError("Simulated mid-ingestion DB commit failure")
            orig_commit(self)

        monkeypatch.setattr(Session, "commit", failing_first_commit)

        with pytest.raises(RuntimeError, match="Simulated mid-ingestion DB commit failure"):
            client.post("/api/v1/satellite/ingest", json={"filename": "fail_midway.txt"})

        # Restore commit for read queries
        monkeypatch.setattr(Session, "commit", orig_commit)

        # No partially committed observations or detections
        assert client.get("/api/v1/satellite/observations").json() == []
        assert client.get("/api/v1/detections").json() == []

        # Failed IngestionRun IS persisted with status="failed" and failure reason
        stats = client.get("/api/v1/satellite/stats").json()
        assert stats["total_observations"] == 0
        assert len(stats["recent_ingestion_runs"]) == 1
        failed_run = stats["recent_ingestion_runs"][0]
        assert failed_run["status"] == "failed"
        assert failed_run["source_file"] == "fail_midway.txt"
        assert "Simulated mid-ingestion DB commit failure" in failed_run["error_summary"][0]["reason"]

        get_settings.cache_clear()
