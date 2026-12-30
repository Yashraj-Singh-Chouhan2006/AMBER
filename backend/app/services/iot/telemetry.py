"""MQTT telemetry boundary for one consumer. No persistence or event creation."""

import json
from collections import OrderedDict
from datetime import datetime
from time import monotonic

from pydantic import TypeAdapter

from app.schemas.iot import DeviceId, IoTSensorPayload

_DEVICE = TypeAdapter(DeviceId)
MAX_BYTES = 4096


def device_topic(device_id: str, *, simulated: bool, status: bool = False) -> str:
    device = _DEVICE.validate_python(device_id)
    prefix = "amber/simulated/sensors" if simulated else "amber/sensors"
    suffix = "status" if status else "telemetry"
    return f"{prefix}/{device}/{suffix}"


def _unique_fields(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON field")
        result[key] = value
    return result


def parse_telemetry(topic: str, payload: bytes) -> IoTSensorPayload:
    if not isinstance(payload, bytes) or not 0 < len(payload) <= MAX_BYTES:
        raise ValueError("Expected 1 to 4096 bytes")
    try:
        data = json.loads(payload.decode("utf-8"), object_pairs_hook=_unique_fields)
    except RecursionError as exc:
        raise ValueError("Excessive JSON nesting") from exc
    reading = IoTSensorPayload.model_validate(data)
    if topic != device_topic(reading.device_id, simulated=reading.is_simulated):
        raise ValueError("Topic, device ID and simulation flag must agree")
    return reading


class TelemetryWindow:
    """Single-consumer, bounded replay filter. None means an exact redelivery."""

    def __init__(self, *, capacity: int = 4096, ttl_seconds: int = 300):
        if capacity < 1 or ttl_seconds < 1:
            raise ValueError("Positive capacity and TTL required")
        self.capacity = capacity
        self.ttl_seconds = ttl_seconds
        self._seen: OrderedDict[tuple[str, datetime], tuple[float, IoTSensorPayload]] = OrderedDict()

    def accept(self, topic: str, payload: bytes) -> IoTSensorPayload | None:
        reading = parse_telemetry(topic, payload)
        now = monotonic()
        while self._seen and now - next(iter(self._seen.values()))[0] >= self.ttl_seconds:
            self._seen.popitem(last=False)

        key = (topic, reading.timestamp)
        previous = self._seen.get(key)
        if previous:
            if previous[1] != reading:
                raise ValueError("Conflicting observation at the same device timestamp")
            return None

        if len(self._seen) >= self.capacity:
            self._seen.popitem(last=False)
        self._seen[key] = (now, reading)
        return reading
