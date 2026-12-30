"""Phase 8 tests: Bearer JWT auth enforcement, geospatial context, and OpenCV RTSP readiness."""

import pytest

from app.core import operator as operator_mod
from app.core.config import Settings


def test_jwt_auth_token_and_enforcement(client, monkeypatch: pytest.MonkeyPatch) -> None:
    strict_settings = Settings(
        amber_auth_secret="phase8-test-signing-secret-xyz",
        amber_require_auth=True,
        amber_token_ttl_minutes=60,
    )
    monkeypatch.setattr(operator_mod, "get_settings", lambda: strict_settings)

    # Without token -> 401 AUTH_REQUIRED even if X-Operator-Id is supplied
    inc_no_auth = client.post(
        "/api/v1/incidents",
        headers={"X-Operator-Id": "op-spoofed"},
        json={"title": "Auth Enforcement Test", "latitude": 22.7, "longitude": 75.8},
    )
    assert inc_no_auth.status_code == 401
    assert inc_no_auth.json()["error"]["code"] == "AUTH_REQUIRED"

    # Issue signed Bearer token
    tok_resp = client.post(
        "/api/v1/auth/token",
        json={"operator_id": "op-verified-jwt", "role": "supervisor"},
    )
    assert tok_resp.status_code == 200
    token = tok_resp.json()["access_token"]

    # Create and update incident with Bearer token
    created = client.post(
        "/api/v1/incidents",
        headers={"Authorization": f"Bearer {token}"},
        json={"title": "JWT Verified Incident", "latitude": 22.7, "longitude": 75.8},
    )
    assert created.status_code == 201
    assert created.json()["created_by"] == "op-verified-jwt"


def test_geospatial_context_and_opencv_rtsp_status(client) -> None:
    ctx_resp = client.get(
        "/api/v1/evidence/context",
        params={"latitude": 22.7196, "longitude": 75.8577},
    )
    assert ctx_resp.status_code == 200
    ctx = ctx_resp.json()
    assert ctx["within_india"] is True
    assert ctx["nearest_reference_hub"]["name"] == "Indore / Pithampur"
    assert ctx["nearest_reference_hub"]["distance_km"] == 0.0
    assert ctx["worldcover_tile"]["filename"].startswith("ESA_WorldCover_10m_2021_v200_")

    rtsp_resp = client.get("/api/v1/cv/rtsp/status")
    assert rtsp_resp.status_code == 200
    assert rtsp_resp.json()["opencv_available"] is True
