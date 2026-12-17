"""Incident CRUD and validation tests."""

from fastapi.testclient import TestClient


def test_create_and_fetch_incident(client: TestClient) -> None:
    payload = {
        "title": "Simulated Refinery Flare Check",
        "latitude": 21.1161,
        "longitude": 72.6331,
        "verification_status": "unverified",
        "severity": "medium",
        "confidence": 0.72,
        "incident_status": "open",
        "supporting_evidence": {"source": "unit_test"},
        "is_simulated": True,
    }
    create_resp = client.post("/api/v1/incidents", json=payload)
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["title"] == payload["title"]
    assert created["is_simulated"] is True
    incident_id = created["id"]

    get_resp = client.get(f"/api/v1/incidents/{incident_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == incident_id

    list_resp = client.get("/api/v1/incidents")
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1


def test_get_missing_incident_returns_404_envelope(client: TestClient) -> None:
    resp = client.get("/api/v1/incidents/nonexistent-id")
    assert resp.status_code == 404
    body = resp.json()
    assert body["error"]["code"] == "RESOURCE_NOT_FOUND"


def test_invalid_coordinates_return_422(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/incidents",
        json={"title": "Bad Coords", "latitude": 120.0, "longitude": 75.0},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "VALIDATION_ERROR"
