"""Independent tests for the opt-in dashboard feed."""

import importlib.util
import json
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.error import HTTPError
from urllib.request import urlopen

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts/iot/dashboard_feed.py"
spec = importlib.util.spec_from_file_location("dashboard_feed", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def payload(second=0, **changes):
    return json.dumps({
        "device_id": "SIM1",
        "timestamp": f"2026-12-25T18:30:{second:02d}Z",
        "device_status": "online",
        "is_simulated": True,
        "measurements": {"humidity_percent": second},
        **changes,
    }).encode()


def test_filtered_rolling_history_and_deduplication():
    feed = module.DashboardFeed("SIM1")
    feed.receive("amber/sensors/SIM1/telemetry", payload(is_simulated=False))
    feed.receive("amber/simulated/sensors/OTHER/telemetry", payload(device_id="OTHER"))
    feed.receive(feed.topic, payload(), retained=True)
    for invalid in [b"{", payload(is_simulated=False), payload(measurements={"humidity_percent": 125})]:
        with pytest.raises(ValueError):
            feed.receive(feed.topic, invalid)
    assert feed.snapshot()["state"] == "waiting"
    for i in range(31):
        feed.receive(feed.topic, payload(i))
        feed.receive(feed.topic, payload(i))
    data = feed.snapshot()
    assert data["count"] == 31
    assert len(data["samples"]) == 30
    assert data["samples"][0]["measurements"] == {"humidity_percent": 1}


def test_stale_offline_and_recovery(monkeypatch):
    feed = module.DashboardFeed("SIM1")
    now = 1
    monkeypatch.setattr(module, "monotonic", lambda: now)
    feed.receive(feed.topic, payload())
    assert feed.snapshot()["state"] == "live"
    now += 6
    feed.receive(feed.topic, payload())
    assert feed.snapshot()["state"] == "stale"
    feed.receive(feed.presence, b'{"device_id":"SIM1","device_status":"offline","is_simulated":true}')
    assert feed.snapshot()["state"] == "offline"
    feed.receive(feed.topic, payload(1))
    assert feed.snapshot()["state"] == "live"
    feed.reset()
    assert feed.snapshot()["state"] == "offline"


def test_read_only_http_snapshot():
    feed = module.DashboardFeed("SIM1")
    feed.receive(feed.topic, payload())
    with ThreadingHTTPServer(("127.0.0.1", 0), module.handler_for(feed)) as server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            base = f"http://127.0.0.1:{server.server_port}"
            with urlopen(base + "/iot-preview/readings", timeout=3) as result:
                assert result.headers["Cache-Control"] == "no-store"
                assert json.load(result)["samples"][0]["is_simulated"] is True
            with pytest.raises(HTTPError) as exc:
                urlopen(base + "/api/v1/detections", timeout=3)
            assert exc.value.code == 404
        finally:
            server.shutdown()
            thread.join()
