"""Health endpoint tests."""

from fastapi.testclient import TestClient


def test_health_check_returns_ok(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "amber-backend"
    assert data["database"] == "connected"
    assert "timestamp" in data


def test_readiness_check_returns_status(client: TestClient) -> None:
    response = client.get("/api/v1/ready")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ready"
    assert data["checks"]["database"] == "ok"
    assert data["checks"]["india_boundary"] == "ok"
    assert data["checks"]["cv_model"] in {"available", "unavailable"}
    assert data["checks"]["firms_map_key"] in {"configured", "missing"}
