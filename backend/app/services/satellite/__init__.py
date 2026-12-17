"""Satellite Intelligence service interface (Phase 1 implementation target)."""

from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Protocol


@dataclass(frozen=True)
class FirmsViirsRecord:
    """Normalized representation of one NASA FIRMS NOAA-21 VIIRS 375 m row."""

    latitude: float
    longitude: float
    bright_ti4: float
    bright_ti5: float
    frp: float
    confidence: str
    acquired_at_utc: datetime
    satellite: str
    daynight: str
    scan: float
    track: float
    version: str
    source_file: str


class SatelliteIngestor(Protocol):
    """Extensible interface for NASA FIRMS or compatible satellite feeds."""

    def load_records(self, file_path: Path) -> list[FirmsViirsRecord]:
        """Parse, validate, and normalize raw satellite thermal anomaly records."""
        ...
