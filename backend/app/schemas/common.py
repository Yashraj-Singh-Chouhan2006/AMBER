"""Common Pydantic schemas, UTC datetime serializer, and standardized errors."""

from datetime import datetime, timezone
from typing import Annotated, Any, Optional

from pydantic import AfterValidator, BaseModel, PlainSerializer


def _ensure_utc(value: datetime) -> datetime:
    """Attach UTC tzinfo to naive datetimes (e.g. SQLite readbacks) or convert to UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _serialize_utc(value: datetime) -> str:
    """Serialize datetime consistently as ISO 8601 UTC with trailing 'Z'."""
    return _ensure_utc(value).isoformat().replace("+00:00", "Z")


UtcDateTime = Annotated[
    datetime,
    AfterValidator(_ensure_utc),
    PlainSerializer(_serialize_utc, return_type=str),
]


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Optional[Any] = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    database: str
    timestamp: UtcDateTime
