"""NASA FIRMS Area API client for live NOAA-21 VIIRS CSV retrieval.

Security invariants:
1. FIRMS MAP_KEY is read strictly from application settings / environment.
2. MAP_KEY is never logged, returned in responses, or included in error messages.
"""

from dataclasses import dataclass
import logging
from typing import Optional

import httpx

from app.core.config import get_settings
from app.core.exceptions import AMBERException

logger = logging.getLogger("amber.services.satellite.firms_client")
# Prevent httpx from logging full request URLs (which include MAP_KEY in the path) at INFO level.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

MAX_FIRMS_DAY_RANGE = 5
MIN_FIRMS_DAY_RANGE = 1
SUPPORTED_FIRMS_VIIRS_SOURCES = (
    "VIIRS_NOAA21_NRT",
    "VIIRS_NOAA20_NRT",
    "VIIRS_SNPP_NRT",
    "MODIS_NRT",
)


@dataclass(frozen=True)
class FirmsFetchResult:
    """Validated CSV payload fetched from the NASA FIRMS area API."""

    source: str
    area_bbox: str
    day_range: int
    requested_date: Optional[str]
    source_label: str
    csv_text: str


def _redact_secret(text: str, secret: str) -> str:
    if not secret:
        return text
    return text.replace(secret, "[REDACTED]")


def build_firms_area_url(
    base_url: str,
    map_key: str,
    source: str,
    area_bbox: str,
    day_range: int,
    date: Optional[str] = None,
) -> str:
    """Build the NASA FIRMS area CSV endpoint URL."""
    base = base_url.rstrip("/")
    url = f"{base}/{map_key}/{source}/{area_bbox}/{day_range}"
    if date:
        url = f"{url}/{date}"
    return url


def fetch_firms_area_csv(
    day_range: int = 1,
    date: Optional[str] = None,
    source: Optional[str] = None,
    http_client: Optional[httpx.Client] = None,
) -> FirmsFetchResult:
    """Fetch India-area VIIRS CSV observations from NASA FIRMS without exposing MAP_KEY."""
    if not (MIN_FIRMS_DAY_RANGE <= day_range <= MAX_FIRMS_DAY_RANGE):
        raise AMBERException(
            message=f"day_range must be between {MIN_FIRMS_DAY_RANGE} and {MAX_FIRMS_DAY_RANGE}.",
            code="INVALID_FIRMS_DAY_RANGE",
            status_code=422,
        )

    settings = get_settings()
    map_key = (settings.firms_map_key or "").strip()
    if not map_key:
        raise AMBERException(
            message="NASA FIRMS MAP_KEY is not configured.",
            code="FIRMS_MAP_KEY_MISSING",
            status_code=503,
        )

    selected_source = (source or settings.firms_api_source).strip()
    if selected_source not in SUPPORTED_FIRMS_VIIRS_SOURCES:
        raise AMBERException(
            message=f"Unsupported FIRMS VIIRS source '{selected_source}'.",
            code="INVALID_FIRMS_SOURCE",
            status_code=422,
        )
    area_bbox = settings.firms_india_bbox
    source_label = f"firms_api:{selected_source}:{area_bbox}:days={day_range}" + (
        f":date={date}" if date else ""
    )
    url = build_firms_area_url(
        base_url=settings.firms_api_base_url,
        map_key=map_key,
        source=selected_source,
        area_bbox=area_bbox,
        day_range=day_range,
        date=date,
    )

    try:
        if http_client is not None:
            response = http_client.get(url, timeout=settings.firms_api_timeout_seconds)
        else:
            with httpx.Client(timeout=settings.firms_api_timeout_seconds) as client:
                response = client.get(url)
    except httpx.TimeoutException as exc:
        logger.warning("NASA FIRMS API request timed out (%s)", source_label)
        raise AMBERException(
            message="NASA FIRMS API request timed out.",
            code="FIRMS_API_TIMEOUT",
            status_code=504,
        ) from exc
    except httpx.RequestError as exc:
        logger.warning(
            "NASA FIRMS API network error (%s): %s",
            source_label,
            _redact_secret(str(exc), map_key),
        )
        raise AMBERException(
            message="Failed to connect to NASA FIRMS API.",
            code="FIRMS_API_NETWORK_ERROR",
            status_code=502,
        ) from exc

    status_code = response.status_code
    body = response.text or ""
    body_lower = body.strip().lower()

    if status_code in (401, 403) or "invalid map_key" in body_lower:
        logger.warning("NASA FIRMS API authentication rejected (%s, status=%d)", source_label, status_code)
        raise AMBERException(
            message="NASA FIRMS API rejected the configured MAP_KEY.",
            code="FIRMS_AUTH_ERROR",
            status_code=502,
        )

    if status_code == 429 or "exceed" in body_lower and "limit" in body_lower:
        logger.warning("NASA FIRMS API rate limit encountered (%s, status=%d)", source_label, status_code)
        raise AMBERException(
            message="NASA FIRMS API rate limit exceeded. Please retry later.",
            code="FIRMS_RATE_LIMITED",
            status_code=429,
        )

    if status_code >= 400:
        logger.warning("NASA FIRMS API HTTP %d (%s)", status_code, source_label)
        raise AMBERException(
            message=f"NASA FIRMS API returned HTTP {status_code}.",
            code="FIRMS_API_HTTP_ERROR",
            status_code=502,
        )

    if not body.strip():
        raise AMBERException(
            message="NASA FIRMS API returned an empty response.",
            code="FIRMS_EMPTY_RESPONSE",
            status_code=502,
        )

    logger.info("Fetched NASA FIRMS CSV (%s, bytes=%d)", source_label, len(body))
    return FirmsFetchResult(
        source=selected_source,
        area_bbox=area_bbox,
        day_range=day_range,
        requested_date=date,
        source_label=source_label,
        csv_text=body,
    )
