"""IoT Intelligence service interface (Phase 4 implementation target)."""

from dataclasses import dataclass
from datetime import datetime
from typing import Protocol


@dataclass(frozen=True)
class IoTSensorReading:
    """Normalized ESP32/MQTT environmental telemetry reading."""

    device_id: str
    latitude: float
    longitude: float
    temperature_c: float
    smoke_ppm: float
    recorded_at_utc: datetime


class IoTIngestionService(Protocol):
    """Interface for threshold evaluation and anomaly event creation."""

    def evaluate_reading(self, reading: IoTSensorReading) -> bool:
        """Return True when a reading breaches configured anomaly thresholds."""
        ...
