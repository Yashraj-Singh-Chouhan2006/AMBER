"""Verified India geographic boundary polygon filter using GeoPandas and Shapely.

Coordinate Reference System:
    OGC:CRS84 / EPSG:4326 (WGS 84 geographic longitude/latitude).
Boundary Source:
    Natural Earth 1:10m Admin 0 Countries (ne_10m_admin_0_countries.geojson),
    selecting the feature(s) where ADMIN == "India" or ISO_A3 == "IND".
"""

from functools import lru_cache
import json
import logging
from pathlib import Path

from shapely.geometry import Point, shape
from shapely.geometry.base import BaseGeometry
from shapely.ops import unary_union
from shapely.prepared import PreparedGeometry, prep

from app.core.config import get_settings

logger = logging.getLogger("amber.services.geospatial.india_boundary")


def _load_india_geometries_from_geojson(boundary_path: Path) -> list[BaseGeometry]:
    """Load India geometries directly via stdlib json + Shapely to avoid GeoPandas RAM overhead."""
    payload = json.loads(boundary_path.read_text(encoding="utf-8"))
    geometries: list[BaseGeometry] = []
    for feature in payload.get("features", []):
        props = feature.get("properties") or {}
        if (
            props.get("ADMIN") == "India"
            or props.get("ISO_A3") == "IND"
            or props.get("ADM0_A3") == "IND"
        ):
            geom = feature.get("geometry")
            if geom:
                geometries.append(shape(geom))
    return geometries


class IndiaBoundaryFilter:
    """Boundary-inclusive point-in-polygon filter for India (EPSG:4326)."""

    def __init__(self, boundary_path: Path) -> None:
        if not boundary_path.exists():
            raise FileNotFoundError(
                f"Verified India boundary dataset not found at: {boundary_path}"
            )

        if boundary_path.suffix.lower() in {".geojson", ".json"}:
            geometries = _load_india_geometries_from_geojson(boundary_path)
            if not geometries:
                raise ValueError(
                    f"No India polygon feature found in boundary file: {boundary_path}"
                )
        else:
            import geopandas as gpd

            gdf = gpd.read_file(boundary_path)
            if gdf.crs is None:
                gdf = gdf.set_crs("EPSG:4326")
            else:
                gdf = gdf.to_crs("EPSG:4326")

            india_rows = gdf[
                (gdf.get("ADMIN") == "India")
                | (gdf.get("ISO_A3") == "IND")
                | (gdf.get("ADM0_A3") == "IND")
            ]
            if india_rows.empty:
                raise ValueError(
                    f"No India polygon feature found in boundary file: {boundary_path}"
                )
            geometries = india_rows.geometry.tolist()

        self._geometry: BaseGeometry = unary_union(geometries)
        self._prepared: PreparedGeometry = prep(self._geometry)
        self.boundary_path = boundary_path
        self.crs = "EPSG:4326"
        logger.info("Loaded verified India boundary polygon from %s", boundary_path.name)

    def is_within_boundary(self, latitude: float, longitude: float) -> bool:
        """Return True if (latitude, longitude) lies inside or on the India boundary.

        Uses Shapely ``covers`` so points exactly on the boundary are included.
        """
        if not (-90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0):
            return False
        point = Point(longitude, latitude)
        return bool(self._prepared.covers(point))


BUNDLED_INDIA_BOUNDARY_PATH = (
    Path(__file__).resolve().parents[2] / "data" / "india_boundary.geojson"
)


@lru_cache(maxsize=4)
def get_india_boundary_filter(boundary_path_str: str | None = None) -> IndiaBoundaryFilter:
    """Load and cache the IndiaBoundaryFilter for the configured GeoJSON path."""
    settings = get_settings()
    resolved = (
        Path(boundary_path_str).resolve()
        if boundary_path_str
        else settings.resolve_path(settings.india_boundary_path)
    )
    if not resolved.exists() and boundary_path_str is None and BUNDLED_INDIA_BOUNDARY_PATH.exists():
        logger.warning(
            "Configured India boundary not found at %s; falling back to bundled %s",
            resolved,
            BUNDLED_INDIA_BOUNDARY_PATH.name,
        )
        resolved = BUNDLED_INDIA_BOUNDARY_PATH
    return IndiaBoundaryFilter(resolved)
