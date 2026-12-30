"""Geospatial context enrichment for Indian regions, reference hubs, and WorldCover tiles."""

import math
from typing import Any

from app.core.config import get_settings
from app.services.geospatial.india_boundary import get_india_boundary_filter

REFERENCE_HUBS: tuple[tuple[str, str, float, float], ...] = (
    ("New Delhi", "Delhi NCR", 28.6139, 77.2090),
    ("Mumbai", "Maharashtra", 19.0760, 72.8777),
    ("Indore / Pithampur", "Madhya Pradesh", 22.7196, 75.8577),
    ("Bhopal", "Madhya Pradesh", 23.2599, 77.4126),
    ("Nagpur", "Maharashtra", 21.1458, 79.0882),
    ("Surat / Hazira", "Gujarat", 21.1702, 72.8311),
    ("Dehradun", "Uttarakhand", 30.3165, 78.0322),
    ("Shimla", "Himachal Pradesh", 31.1048, 77.1734),
    ("Guwahati", "Assam", 26.1445, 91.7362),
    ("Bhubaneswar", "Odisha", 20.2961, 85.8245),
    ("Raipur", "Chhattisgarh", 21.2514, 81.6296),
    ("Hyderabad", "Telangana", 17.3850, 78.4867),
    ("Bengaluru", "Karnataka", 12.9716, 77.5946),
    ("Chennai", "Tamil Nadu", 13.0827, 80.2707),
    ("Kolkata", "West Bengal", 22.5726, 88.3639),
)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def _classify_india_region(latitude: float, longitude: float, within_india: bool) -> str:
    if not within_india:
        return "Outside India (South Asia)"
    if longitude >= 88.0 and latitude >= 21.5:
        return "Northeast India"
    if latitude >= 26.5:
        return "Northern India / Himalayan Foothills"
    if latitude >= 19.5 and longitude <= 76.5:
        return "Western India / Gujarat-Konkan"
    if latitude >= 19.5 and longitude > 76.5 and longitude < 88.0:
        return "Central & Eastern India"
    return "Southern Peninsula"


def _worldcover_tile_name(latitude: float, longitude: float) -> str:
    lat_floor = math.floor(latitude / 3.0) * 3
    lon_floor = math.floor(longitude / 3.0) * 3
    ns = "N" if lat_floor >= 0 else "S"
    ew = "E" if lon_floor >= 0 else "W"
    return f"ESA_WorldCover_10m_2021_v200_{ns}{abs(lat_floor):02d}{ew}{abs(lon_floor):03d}_Map.tif"


def get_geospatial_context(latitude: float, longitude: float) -> dict[str, Any]:
    """Compute India boundary membership, macro-region, nearest hub, and WorldCover tile status."""
    within_india = get_india_boundary_filter().is_within_boundary(latitude, longitude)
    region = _classify_india_region(latitude, longitude, within_india)

    nearest_name, nearest_state, nearest_km = min(
        (
            (name, state, _haversine_km(latitude, longitude, hub_lat, hub_lon))
            for name, state, hub_lat, hub_lon in REFERENCE_HUBS
        ),
        key=lambda item: item[2],
    )

    tile_name = _worldcover_tile_name(latitude, longitude)
    settings = get_settings()
    tile_path = (settings.resolve_path(settings.raw_data_dir) / "WorldCover_India" / tile_name).resolve()

    return {
        "latitude": latitude,
        "longitude": longitude,
        "within_india": within_india,
        "india_region": region,
        "nearest_reference_hub": {
            "name": nearest_name,
            "state": nearest_state,
            "distance_km": round(nearest_km, 2),
        },
        "worldcover_tile": {
            "filename": tile_name,
            "present_locally": tile_path.is_file(),
        },
    }
