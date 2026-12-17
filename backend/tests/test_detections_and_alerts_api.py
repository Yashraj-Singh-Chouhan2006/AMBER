"""Detection ingestion, alert creation, and dashboard summary tests."""

from fastapi.testclient import TestClient


def test_detection_alert_and_dashboard_summary(client: TestClient) -> None:
    det_resp = client.post(
        "/api/v1/detections",
        json={
            "source_type": "firms_viirs",
            "latitude": 22.7196,
            "longitude": 75.8577,
            "detected_at": "2026-11-07T06:18:00Z",
            "confidence": 0.75,
            "evidence": {"bright_ti4": 341.78, "frp": 45.76},
            "metadata": {"satellite": "N21"},
            "is_simulated": True,
        },
    )
    assert det_resp.status_code == 201
    assert det_resp.json()["metadata"]["satellite"] == "N21"

    inc_resp = client.post(
        "/api/v1/incidents",
        json={
            "title": "Simulated Indore Hotspot",
            "latitude": 22.7196,
            "longitude": 75.8577,
            "severity": "high",
            "confidence": 0.8,
            "is_simulated": True,
        },
    )
    assert inc_resp.status_code == 201
    incident_id = inc_resp.json()["id"]

    alert_resp = client.post(
        "/api/v1/alerts",
        json={
            "incident_id": incident_id,
            "alert_level": "level_1_watch",
            "message": "Simulated watch alert for operator review.",
        },
    )
    assert alert_resp.status_code == 201
    assert alert_resp.json()["approval_status"] == "pending_approval"

    summary_resp = client.get("/api/v1/dashboard/summary")
    assert summary_resp.status_code == 200
    summary = summary_resp.json()
    assert summary["total_incidents"] == 1
    assert summary["total_detections"] == 1
    assert summary["total_alerts"] == 1
    assert summary["pending_alerts"] == 1
    assert summary["severity_breakdown"]["high"] == 1
    assert summary["source_breakdown"]["firms_viirs"] == 1


def test_alert_for_missing_incident_returns_404(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/alerts",
        json={
            "incident_id": "missing-incident",
            "alert_level": "level_0_info",
            "message": "Should fail because incident does not exist.",
        },
    )
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "RESOURCE_NOT_FOUND"
