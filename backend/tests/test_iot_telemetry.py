"""Standalone wire contract and QoS 1 redelivery tests."""

import json
from datetime import datetime, timezone

import pytest
from pydantic import ValidationError

from app.schemas.iot import IoTSensorPayload
from app.services.iot import telemetry

TOPIC = "amber/sensors/ESP32_AMBER_001/telemetry"
SIM = TOPIC.replace("amber/", "amber/simulated/")
BASE = {
    "device_id": "ESP32_AMBER_001",
    "timestamp": "2026-12-25T18:30:00Z",
    "measurements": {"temperature_c": 42.5, "humidity_percent": 24, "smoke_level": 380},
    "device_status": "online",
}


def wire(**changes):
    return json.dumps({**BASE, **changes}).encode()


def test_example_and_utc():
    payload = telemetry.parse_telemetry(TOPIC, wire(
        location={"latitude": 22.7196, "longitude": 75.8577},
        timestamp="2026-12-26T00:00:00+05:30",
    ))
    assert payload.timestamp == datetime(2026, 12, 25, 18, 30, tzinfo=timezone.utc)
    assert payload.location.latitude == 22.7196
    assert payload.measurements.smoke_level == 380
    assert payload.measurements.smoke_ppm is None


@pytest.mark.parametrize("measurement", [
    {"humidity_percent": 0}, {"humidity_percent": 100}, {"smoke_level": 0},
    {"temperature_c": -3.5}, {"smoke_ppm": 0.1},
])
def test_partial_no_location(measurement):
    assert telemetry.parse_telemetry(TOPIC, wire(measurements=measurement)).location is None


@pytest.mark.parametrize("key", list(BASE))
def test_required_fields(key):
    with pytest.raises(ValidationError):
        IoTSensorPayload.model_validate({k: v for k, v in BASE.items() if k != key})


@pytest.mark.parametrize("fields", [
    {"location": {"latitude": 91, "longitude": 0}},
    {"location": {"latitude": 0, "longitude": -181}},
    {"location": {"latitude": 20}},
    {"location": {"latitude": True, "longitude": 0}},
    {"timestamp": "2026-02-30T08:00:00Z"},
    {"timestamp": "2026-01-01T08:00:00"},
    {"timestamp": 123}, {"timestamp": "1234567890"},
    {"device_id": ""}, {"device_id": "x/+"}, {"device_id": "x" * 65},
    {"device_status": "unknown"}, {"is_simulated": "false"},
    {"measurements": {}}, {"measurements": None}, {"measurements": {"smoke_level": None}},
    {"measurements": {"temperature_c": -274}}, {"measurements": {"smoke_level": -1}},
    {"measurements": {"humidity_percent": -1}}, {"measurements": {"humidity_percent": 101}},
    {"measurements": {"smoke_ppm": float("inf")}}, {"measurements": {"temperature_c": float("nan")}},
    {"measurements": {"temperature_c": "20"}}, {"measurements": {"humidity_percent": True}},
    {"measurements": {"smoke_level": 10, "typo": 0}}, {"confidence": 1},
])
def test_invalid_payload(fields):
    with pytest.raises(ValidationError):
        IoTSensorPayload.model_validate({**BASE, **fields})


@pytest.mark.parametrize(("topic", "body"), [
    (TOPIC, b""), (TOPIC, b"\xff"), (TOPIC, b"{"), (TOPIC, b"[]"),
    (TOPIC, b" " * 4096 + wire()), (TOPIC, b'{"device_id":"other",' + wire()[1:]),
    (TOPIC.replace("001", "002"), wire()), (TOPIC + "/extra", wire()),
    (TOPIC, wire(is_simulated=True)), (SIM, wire()), (TOPIC.replace("telemetry", "status"), wire()),
])
def test_invalid_message(topic, body):
    with pytest.raises(ValueError):
        telemetry.parse_telemetry(topic, body)


def test_replay_conflict_and_namespace_isolation():
    window = telemetry.TelemetryWindow()
    assert window.accept(TOPIC, wire())
    assert window.accept(TOPIC, wire(timestamp="2026-12-26T00:00:00+05:30")) is None
    with pytest.raises(ValueError, match="Conflicting"):
        window.accept(TOPIC, wire(measurements={"humidity_percent": 40}))
    assert window.accept(SIM, wire(is_simulated=True)).is_simulated
    assert window.accept(TOPIC, wire()) is None


def test_expiry_and_capacity(monkeypatch):
    now = 0
    monkeypatch.setattr(telemetry, "monotonic", lambda: now)
    window = telemetry.TelemetryWindow(capacity=1, ttl_seconds=10)
    assert window.accept(TOPIC, wire())
    now = 10
    assert window.accept(TOPIC, wire())
    assert window.accept(TOPIC, wire(timestamp="2026-12-25T18:30:01Z"))
    assert window.accept(TOPIC, wire())
