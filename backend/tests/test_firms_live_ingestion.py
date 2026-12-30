"""Mocked tests for NASA FIRMS live API client, ingestion pipeline, and endpoint."""

from datetime import timezone
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.domain import DetectionEvent, IngestionRun, SatelliteObservation
from app.services.satellite import firms_client, ingestion_service

SAMPLE_FIRMS_CSV = (
    "latitude,longitude,bright_ti4,bright_ti5,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_t31,frp,daynight\n"
    "22.5726,88.3639,345.2,292.1,0.4,0.4,2026-12-27,0815,N21,VIIRS,nominal,2.0NRT,0,14.5,D\n"
    "27.7172,85.3240,331.0,289.5,0.5,0.4,2026-12-27,0816,N21,VIIRS,high,2.0NRT,0,22.1,D\n"
)

EMPTY_FIRMS_CSV = (
    "latitude,longitude,bright_ti4,bright_ti5,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_t31,frp,daynight\n"
)


def _mock_settings(map_key: str | None = "test-secret-key-123") -> Settings:
    return Settings(
        firms_map_key=map_key,
        firms_api_base_url="https://firms.modaps.eosdis.nasa.gov/api/area/csv",
        firms_api_source="VIIRS_NOAA21_NRT",
        firms_india_bbox="68.0,6.0,97.5,37.5",
        firms_api_timeout_seconds=10.0,
    )


def _mock_client_for_response(status_code: int, text: str) -> httpx.Client:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code=status_code, text=text, request=request)

    return httpx.Client(transport=httpx.MockTransport(handler))


def test_live_firms_ingest_success_and_dedup(client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(firms_client, "get_settings", lambda: _mock_settings())
    monkeypatch.setattr(ingestion_service, "get_settings", lambda: _mock_settings())

    mock_http = _mock_client_for_response(200, SAMPLE_FIRMS_CSV)
    with patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_http):
        resp1 = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})

    assert resp1.status_code == 201
    data1 = resp1.json()
    assert data1["source"] == "VIIRS_NOAA21_NRT"
    assert data1["requested_day_range"] == 1
    assert data1["downloaded_count"] == 2
    assert data1["ingested_count"] == 2
    assert data1["duplicate_count"] == 0
    assert data1["rejected_count"] == 0
    assert data1["india_count"] == 1
    assert data1["outside_india_count"] == 1
    assert data1["created_detections"] == 1
    assert data1["status"] == "completed"
    assert "test-secret-key-123" not in str(data1)

    obs_resp = client.get("/api/v1/satellite/observations", params={"limit": 10})
    assert obs_resp.status_code == 200
    obs_list = obs_resp.json()
    assert len(obs_list) == 2
    assert all(o["source_file"].startswith("firms_api:VIIRS_NOAA21_NRT:") for o in obs_list)
    assert all("test-secret-key-123" not in o["source_file"] for o in obs_list)
    assert any(o["acquired_at"] == "2026-12-27T08:15:00Z" for o in obs_list)

    # Second call with identical data should be idempotent (0 new, 2 duplicates)
    mock_http2 = _mock_client_for_response(200, SAMPLE_FIRMS_CSV)
    with patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_http2):
        resp2 = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})

    assert resp2.status_code == 201
    data2 = resp2.json()
    assert data2["downloaded_count"] == 2
    assert data2["ingested_count"] == 0
    assert data2["duplicate_count"] == 2


def test_live_firms_missing_map_key(client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(firms_client, "get_settings", lambda: _mock_settings(map_key=None))
    monkeypatch.setattr(ingestion_service, "get_settings", lambda: _mock_settings(map_key=None))

    resp = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})
    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "FIRMS_MAP_KEY_MISSING"


def test_live_firms_invalid_map_key_not_leaked(client, monkeypatch: pytest.MonkeyPatch) -> None:
    secret = "super-secret-map-key-999"
    monkeypatch.setattr(firms_client, "get_settings", lambda: _mock_settings(map_key=secret))
    monkeypatch.setattr(ingestion_service, "get_settings", lambda: _mock_settings(map_key=secret))

    mock_http = _mock_client_for_response(403, "Invalid MAP_KEY.")
    with patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_http):
        resp = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})

    assert resp.status_code == 502
    assert resp.json()["error"]["code"] == "FIRMS_AUTH_ERROR"
    assert secret not in resp.text


def test_live_firms_timeout(client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(firms_client, "get_settings", lambda: _mock_settings())
    monkeypatch.setattr(ingestion_service, "get_settings", lambda: _mock_settings())

    def timeout_handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    mock_http = httpx.Client(transport=httpx.MockTransport(timeout_handler))
    with patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_http):
        resp = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})

    assert resp.status_code == 504
    assert resp.json()["error"]["code"] == "FIRMS_API_TIMEOUT"


def test_live_firms_http_error_and_rate_limit(client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(firms_client, "get_settings", lambda: _mock_settings())
    monkeypatch.setattr(ingestion_service, "get_settings", lambda: _mock_settings())

    mock_500 = _mock_client_for_response(500, "Upstream error")
    with patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_500):
        resp_500 = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})
    assert resp_500.status_code == 502
    assert resp_500.json()["error"]["code"] == "FIRMS_API_HTTP_ERROR"

    mock_429 = _mock_client_for_response(429, "Rate limit exceeded")
    with patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_429):
        resp_429 = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})
    assert resp_429.status_code == 429
    assert resp_429.json()["error"]["code"] == "FIRMS_RATE_LIMITED"


def test_live_firms_malformed_csv_and_empty_dataset(client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(firms_client, "get_settings", lambda: _mock_settings())
    monkeypatch.setattr(ingestion_service, "get_settings", lambda: _mock_settings())

    mock_bad = _mock_client_for_response(200, "col_a,col_b\n1,2\n")
    with patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_bad):
        resp_bad = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})
    assert resp_bad.status_code == 502
    assert resp_bad.json()["error"]["code"] == "FIRMS_MALFORMED_CSV"

    mock_empty = _mock_client_for_response(200, EMPTY_FIRMS_CSV)
    with patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_empty):
        resp_empty = client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})
    assert resp_empty.status_code == 201
    empty_data = resp_empty.json()
    assert empty_data["downloaded_count"] == 0
    assert empty_data["ingested_count"] == 0
    assert empty_data["status"] == "completed"


def test_live_firms_day_range_validation(client) -> None:
    assert client.post("/api/v1/satellite/ingest/firms", json={"day_range": 0}).status_code == 422
    assert client.post("/api/v1/satellite/ingest/firms", json={"day_range": 6}).status_code == 422


def test_live_firms_rollback_on_failure_persists_failed_run(
    client, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(firms_client, "get_settings", lambda: _mock_settings())
    monkeypatch.setattr(ingestion_service, "get_settings", lambda: _mock_settings())

    mock_http = _mock_client_for_response(200, SAMPLE_FIRMS_CSV)
    with (
        patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_http),
        patch.object(
            ingestion_service,
            "compute_observation_hash",
            side_effect=RuntimeError("simulated failure"),
            create=True,
        ),
    ):
        # Force failure mid-transaction after DetectionEvent creation by patching utc_now on 2nd call
        pass

    # Simulate DB failure on SatelliteObservation flush via event or monkeypatched utc_now
    call_count = 0
    orig_utc_now = ingestion_service.utc_now

    def failing_utc_now():
        nonlocal call_count
        call_count += 1
        # 1st call: started_at; 2nd call: first observation now_ts -> fail mid-transaction
        if call_count == 2:
            raise RuntimeError("simulated mid-ingestion DB failure")
        return orig_utc_now()

    mock_http = _mock_client_for_response(200, SAMPLE_FIRMS_CSV)
    with (
        patch("app.services.satellite.firms_client.httpx.Client", return_value=mock_http),
        patch("app.services.satellite.ingestion_service.utc_now", side_effect=failing_utc_now),
    ):
        with pytest.raises(RuntimeError, match="simulated mid-ingestion DB failure"):
            client.post("/api/v1/satellite/ingest/firms", json={"day_range": 1})

    # Verify zero observations/detections committed, and 1 failed IngestionRun recorded
    stats = client.get("/api/v1/satellite/stats").json()
    assert stats["total_observations"] == 0
    assert stats["linked_detection_events"] == 0
    assert len(stats["recent_ingestion_runs"]) == 1
    assert stats["recent_ingestion_runs"][0]["status"] == "failed"
    assert stats["recent_ingestion_runs"][0]["source_file"].startswith("firms_api:VIIRS_NOAA21_NRT:")


def test_firms_confidence_code_normalization_and_raw_preservation() -> None:
    from app.services.geospatial.india_boundary import get_india_boundary_filter
    from app.services.satellite.firms_ingestor import parse_firms_csv_text

    csv_payload = (
        "latitude,longitude,bright_ti4,bright_ti5,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_t31,frp,daynight\n"
        "22.5726,88.3639,345.2,292.1,0.4,0.4,2026-12-27,0815,N21,VIIRS,l,2.0NRT,0,14.5,D\n"
        "22.5826,88.3739,345.2,292.1,0.4,0.4,2026-12-27,0816,N21,VIIRS, N ,2.0NRT,0,14.5,D\n"
        "22.5926,88.3839,345.2,292.1,0.4,0.4,2026-12-27,0817,N21,VIIRS, H,2.0NRT,0,14.5,D\n"
        "22.6026,88.3939,345.2,292.1,0.4,0.4,2026-12-27,0818,N21,VIIRS, Nominal ,2.0NRT,0,14.5,D\n"
        "22.6126,88.4039,345.2,292.1,0.4,0.4,2026-12-27,0819,N21,VIIRS,low,2.0NRT,0,14.5,D\n"
        "22.6226,88.4139,345.2,292.1,0.4,0.4,2026-12-27,0820,N21,VIIRS,HIGH,2.0NRT,0,14.5,D\n"
        "22.6326,88.4239,345.2,292.1,0.4,0.4,2026-12-27,0821,N21,VIIRS,x,2.0NRT,0,14.5,D\n"
        "22.6426,88.4339,345.2,292.1,0.4,0.4,2026-12-27,0822,N21,VIIRS,,2.0NRT,0,14.5,D\n"
    )
    parsed = parse_firms_csv_text(csv_payload, "firms_api_test", get_india_boundary_filter())

    assert parsed.total_rows == 8
    assert parsed.valid_rows == 6
    assert parsed.malformed_rows == 2

    normalized = [obs.raw_confidence for obs in parsed.observations]
    assert normalized == ["low", "nominal", "high", "nominal", "low", "high"]

    raw_values = [obs.raw_record["confidence"] for obs in parsed.observations]
    assert raw_values == ["l", " N ", " H", " Nominal ", "low", "HIGH"]

    assert [rej.row_number for rej in parsed.rejections] == [8, 9]
    assert "Invalid FIRMS confidence category: 'x'" in parsed.rejections[0].reason
    assert "Invalid FIRMS confidence category: ''" in parsed.rejections[1].reason


def test_live_firms_constellation_ingests_all_three_viirs_sources(
    client, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(firms_client, "get_settings", lambda: _mock_settings())
    monkeypatch.setattr(ingestion_service, "get_settings", lambda: _mock_settings())

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "MODIS_NRT" in url:
            csv_text = (
                "latitude,longitude,brightness,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_t31,frp,daynight\n"
                "22.5726,88.3639,338.4,1.0,1.0,2026-12-30,0830,Terra,MODIS,85,6.1NRT,291.2,21.0,D\n"
            )
            return httpx.Response(status_code=200, text=csv_text, request=request)
        if "VIIRS_NOAA20_NRT" in url:
            sat = "N20"
            t = "0820"
        elif "VIIRS_SNPP_NRT" in url:
            sat = "N"
            t = "0825"
        else:
            sat = "N21"
            t = "0815"
        csv_text = (
            "latitude,longitude,bright_ti4,bright_ti5,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_t31,frp,daynight\n"
            f"22.5726,88.3639,345.2,292.1,0.4,0.4,2026-12-30,{t},{sat},VIIRS,n,2.0NRT,0,14.5,D\n"
        )
        return httpx.Response(status_code=200, text=csv_text, request=request)

    mock_clients = [
        httpx.Client(transport=httpx.MockTransport(handler)),
        httpx.Client(transport=httpx.MockTransport(handler)),
        httpx.Client(transport=httpx.MockTransport(handler)),
        httpx.Client(transport=httpx.MockTransport(handler)),
    ]
    with patch(
        "app.services.satellite.firms_client.httpx.Client",
        side_effect=mock_clients,
    ):
        resp = client.post("/api/v1/satellite/ingest/firms/constellation", json={"day_range": 1})

    assert resp.status_code == 201
    data = resp.json()
    assert data["sources"] == [
        "VIIRS_NOAA21_NRT",
        "VIIRS_NOAA20_NRT",
        "VIIRS_SNPP_NRT",
        "MODIS_NRT",
    ]
    assert data["total_downloaded"] == 4
    assert data["total_ingested"] == 4
    assert data["total_india"] == 4

