"""Geospatial Intelligence service interface (Phase 1 & 5 implementation target)."""

from typing import Protocol


class BoundaryFilter(Protocol):
    """Interface for verified polygon-based geographic filtering (e.g., India)."""

    def is_within_boundary(self, latitude: float, longitude: float) -> bool:
        """Return True if coordinates fall inside the verified polygon."""
        ...


def validate_wgs84_coordinates(latitude: float, longitude: float) -> bool:
    """Validate basic WGS 84 coordinate bounds."""
    return -90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0
