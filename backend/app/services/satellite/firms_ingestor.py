"""NASA FIRMS NOAA-21 VIIRS 375m active-fire CSV/TXT parser and validator.

Design invariants:
1. Preserves raw observations without modifying source files.
2. Deterministic observation_hash excludes dataset version so NRT-to-final
   updates map to the same physical observation.
3. Preserves categorical FIRMS confidence ('low', 'nominal', 'high') as-is.
4. Never classifies a raw thermal anomaly as a confirmed fire.
"""

import csv
from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
import io
import math
from pathlib import Path
from typing import Any, TextIO

from app.services.geospatial.india_boundary import IndiaBoundaryFilter

REQUIRED_FIRMS_COMMON_COLUMNS = (
    "latitude",
    "longitude",
    "frp",
    "confidence",
    "acq_date",
    "acq_time",
    "satellite",
    "daynight",
    "scan",
    "track",
    "version",
)
REQUIRED_FIRMS_COLUMNS = REQUIRED_FIRMS_COMMON_COLUMNS + ("bright_ti4", "bright_ti5")

VALID_CONFIDENCE_CATEGORIES = {"low", "nominal", "high"}
CONFIDENCE_NORMALIZATION_MAP = {
    "l": "low",
    "low": "low",
    "n": "nominal",
    "nominal": "nominal",
    "h": "high",
    "high": "high",
}
VALID_DAYNIGHT = {"D", "N"}

# Uncalibrated Phase 1 heuristic mapping ONLY for DetectionEvent.confidence (0..1 float).
# Categorical FIRMS confidence is preserved verbatim on SatelliteObservation.raw_confidence.
HEURISTIC_CONFIDENCE_MAP = {
    "low": 0.30,
    "nominal": 0.60,
    "high": 0.90,
}


@dataclass(frozen=True)
class ParsedFirmsObservation:
    """Validated, normalized FIRMS VIIRS observation with provenance and India flag."""

    observation_hash: str
    satellite: str
    latitude: float
    longitude: float
    bright_ti4: float
    bright_ti5: float
    frp: float
    raw_confidence: str
    acquired_at: datetime
    daynight: str
    scan: float
    track: float
    version: str
    within_india: bool
    source_file: str
    raw_record: dict[str, Any]


@dataclass(frozen=True)
class RowRejection:
    """Auditable rejection record for a malformed or invalid FIRMS row."""

    row_number: int
    reason: str


@dataclass
class FirmsParseResult:
    """Output of parsing a FIRMS file, including valid rows and rejection audit."""

    source_file: str
    total_rows: int = 0
    valid_rows: int = 0
    india_rows: int = 0
    outside_india_rows: int = 0
    malformed_rows: int = 0
    observations: list[ParsedFirmsObservation] = field(default_factory=list)
    rejections: list[RowRejection] = field(default_factory=list)


def compute_observation_hash(
    satellite: str,
    acquired_at_utc: datetime,
    latitude: float,
    longitude: float,
) -> str:
    """Compute deterministic physical observation identity hash.

    Excludes ``version`` so NRT-to-final updates resolve to the same observation.
    Coordinates are normalized to 5 decimal places (~1.1 m) and timestamp to UTC minute.
    """
    utc_dt = acquired_at_utc.astimezone(timezone.utc)
    canonical = (
        f"{satellite.strip().upper()}|"
        f"{utc_dt.strftime('%Y-%m-%dT%H:%MZ')}|"
        f"{latitude:.5f}|"
        f"{longitude:.5f}"
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _parse_float(value: str, field_name: str) -> float:
    if value is None or str(value).strip() == "":
        raise ValueError(f"Missing required numeric field '{field_name}'")
    num = float(str(value).strip())
    if not math.isfinite(num):
        raise ValueError(f"Non-finite numeric value for '{field_name}'")
    return num


def _parse_acq_datetime_utc(acq_date: str, acq_time: str) -> datetime:
    date_str = (acq_date or "").strip()
    time_str = (acq_time or "").strip()
    if not date_str or not time_str:
        raise ValueError("Missing acq_date or acq_time")

    if ":" in time_str:
        dt = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M")
    elif time_str.isdigit() and len(time_str) <= 4:
        padded = time_str.zfill(4)
        dt = datetime.strptime(f"{date_str} {padded}", "%Y-%m-%d %H%M")
    else:
        raise ValueError(f"Unrecognized acq_time format '{time_str}'")
    return dt.replace(tzinfo=timezone.utc)


def _normalize_firms_confidence(raw_value: str) -> str:
    """Normalize VIIRS categorical (l/n/h) or MODIS numeric (0..100) confidence."""
    cleaned = (raw_value or "").strip().lower()
    if cleaned in CONFIDENCE_NORMALIZATION_MAP:
        return CONFIDENCE_NORMALIZATION_MAP[cleaned]
    try:
        numeric = float(cleaned)
    except ValueError as exc:
        raise ValueError(f"Invalid FIRMS confidence category: '{cleaned}'") from exc
    if not math.isfinite(numeric) or not (0.0 <= numeric <= 100.0):
        raise ValueError(f"Invalid FIRMS confidence category: '{cleaned}'")
    if numeric < 30.0:
        return "low"
    if numeric < 80.0:
        return "nominal"
    return "high"


def parse_firms_csv_stream(
    handle: TextIO,
    source_name: str,
    boundary_filter: IndiaBoundaryFilter,
) -> FirmsParseResult:
    """Parse and validate a NASA FIRMS VIIRS or MODIS CSV stream."""
    result = FirmsParseResult(source_file=source_name)

    reader = csv.DictReader(handle)
    if not reader.fieldnames:
        raise ValueError(f"FIRMS source '{source_name}' has no header row")

    normalized_headers = {col.strip().lower(): col for col in reader.fieldnames if col}
    missing_common = [col for col in REQUIRED_FIRMS_COMMON_COLUMNS if col not in normalized_headers]
    has_viirs_bands = "bright_ti4" in normalized_headers and "bright_ti5" in normalized_headers
    has_modis_bands = "brightness" in normalized_headers and "bright_t31" in normalized_headers
    if missing_common or not (has_viirs_bands or has_modis_bands):
        missing_cols = list(missing_common)
        if not has_viirs_bands and not has_modis_bands:
            missing_cols.extend(["bright_ti4/brightness", "bright_ti5/bright_t31"])
        raise ValueError(
            f"FIRMS source '{source_name}' missing required columns: {missing_cols}"
        )

    for idx, raw_row in enumerate(reader, start=2):
        result.total_rows += 1
        try:
            # Normalize header keys to lowercase for uniform extraction
            row = {
                k.strip().lower(): (v.strip() if isinstance(v, str) else v)
                for k, v in raw_row.items()
                if k is not None
            }
            if None in raw_row:
                raise ValueError("Malformed CSV row with extra unmapped columns")

            latitude = _parse_float(row.get("latitude", ""), "latitude")
            longitude = _parse_float(row.get("longitude", ""), "longitude")
            if not (-90.0 <= latitude <= 90.0):
                raise ValueError(f"Latitude out of range [-90, 90]: {latitude}")
            if not (-180.0 <= longitude <= 180.0):
                raise ValueError(f"Longitude out of range [-180, 180]: {longitude}")

            if has_viirs_bands:
                bright_ti4 = _parse_float(row.get("bright_ti4", ""), "bright_ti4")
                bright_ti5 = _parse_float(row.get("bright_ti5", ""), "bright_ti5")
            else:
                bright_ti4 = _parse_float(row.get("brightness", ""), "brightness")
                bright_ti5 = _parse_float(row.get("bright_t31", ""), "bright_t31")
            frp = _parse_float(row.get("frp", ""), "frp")
            if frp < 0.0:
                raise ValueError(f"Negative FRP value: {frp}")

            scan = _parse_float(row.get("scan", ""), "scan")
            track = _parse_float(row.get("track", ""), "track")
            if scan <= 0.0 or track <= 0.0:
                raise ValueError(f"Invalid pixel scan/track dimensions: {scan}, {track}")

            raw_confidence = _normalize_firms_confidence(row.get("confidence") or "")

            daynight = (row.get("daynight") or "").upper()
            if daynight not in VALID_DAYNIGHT:
                raise ValueError(f"Invalid daynight flag: '{daynight}'")

            satellite = (row.get("satellite") or "").upper()
            version = row.get("version") or ""
            if not satellite or not version:
                raise ValueError("Missing satellite or version identifier")

            acquired_at = _parse_acq_datetime_utc(
                row.get("acq_date", ""), row.get("acq_time", "")
            )
            within_india = boundary_filter.is_within_boundary(latitude, longitude)
            obs_hash = compute_observation_hash(
                satellite=satellite,
                acquired_at_utc=acquired_at,
                latitude=latitude,
                longitude=longitude,
            )

            obs = ParsedFirmsObservation(
                observation_hash=obs_hash,
                satellite=satellite,
                latitude=latitude,
                longitude=longitude,
                bright_ti4=bright_ti4,
                bright_ti5=bright_ti5,
                frp=frp,
                raw_confidence=raw_confidence,
                acquired_at=acquired_at,
                daynight=daynight,
                scan=scan,
                track=track,
                version=version,
                within_india=within_india,
                source_file=source_name,
                raw_record=dict(raw_row),
            )
            result.observations.append(obs)
            result.valid_rows += 1
            if within_india:
                result.india_rows += 1
            else:
                result.outside_india_rows += 1
        except Exception as exc:
            result.malformed_rows += 1
            result.rejections.append(RowRejection(row_number=idx, reason=str(exc)))

    return result


def parse_firms_csv_text(
    csv_text: str,
    source_name: str,
    boundary_filter: IndiaBoundaryFilter,
) -> FirmsParseResult:
    """Parse and validate a NASA FIRMS VIIRS CSV payload string."""
    return parse_firms_csv_stream(io.StringIO(csv_text), source_name, boundary_filter)


def parse_firms_file(
    file_path: Path,
    boundary_filter: IndiaBoundaryFilter,
) -> FirmsParseResult:
    """Parse and validate a NASA FIRMS VIIRS CSV/TXT file without modifying it."""
    if not file_path.exists() or not file_path.is_file():
        raise FileNotFoundError(f"FIRMS dataset file not found: {file_path}")

    with file_path.open("r", encoding="utf-8", newline="") as handle:
        return parse_firms_csv_stream(handle, file_path.name, boundary_filter)
