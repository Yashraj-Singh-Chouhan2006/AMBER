"""Proposed ESP32 wire format. Independent of DetectionEvent and IoTSensorReading."""

import re
from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    AwareDatetime, BaseModel, ConfigDict, Field, StrictBool, StrictFloat,
    field_validator, model_validator,
)

DeviceId = Annotated[str, Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")]


class _TelemetryModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, frozen=True)


class SensorLocation(_TelemetryModel):
    latitude: StrictFloat = Field(ge=-90, le=90)
    longitude: StrictFloat = Field(ge=-180, le=180)


class SensorMeasurements(_TelemetryModel):
    temperature_c: StrictFloat | None = Field(default=None, ge=-273.15)
    humidity_percent: StrictFloat | None = Field(default=None, ge=0, le=100)
    smoke_level: StrictFloat | None = Field(default=None, ge=0, description="Raw sensor units")
    smoke_ppm: StrictFloat | None = Field(default=None, ge=0, description="Calibrated ppm only")

    @model_validator(mode="after")
    def require_measurement(self) -> "SensorMeasurements":
        if all(value is None for value in self.model_dump().values()):
            raise ValueError("Provide at least one non-null measurement")
        return self


class IoTSensorPayload(_TelemetryModel):
    device_id: DeviceId
    timestamp: AwareDatetime
    location: SensorLocation | None = None
    measurements: SensorMeasurements
    device_status: Literal["online", "degraded", "offline"]
    is_simulated: StrictBool = False

    @field_validator("timestamp", mode="before")
    @classmethod
    def require_timestamp(cls, value: object) -> object:
        if isinstance(value, datetime):
            return value
        if not isinstance(value, str) or not re.fullmatch(
            r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
            r"(?:\.[0-9]{1,6})?(?:Z|[+-][0-9]{2}:[0-9]{2})", value
        ):
            raise ValueError("Expected an ISO timestamp with Z or a numeric UTC offset")
        return value

    @field_validator("timestamp")
    @classmethod
    def normalize_utc(cls, value: datetime) -> datetime:
        try:
            return value.astimezone(timezone.utc)
        except OverflowError as exc:
            raise ValueError("Timestamp outside UTC range") from exc
