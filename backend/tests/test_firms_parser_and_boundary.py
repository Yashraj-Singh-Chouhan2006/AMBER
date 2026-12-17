"""Unit tests for NASA FIRMS parser and verified India polygon boundary filter."""

from datetime import datetime, timezone
from pathlib import Path
import tempfile

from app.core.config import get_settings
from app.services.geospatial.india_boundary import IndiaBoundaryFilter
from app.services.satellite.firms_ingestor import (
    compute_observation_hash,
    parse_firms_file,
)


def _get_real_india_filter() -> IndiaBoundaryFilter:
    settings = get_settings()
    return IndiaBoundaryFilter(settings.resolve_path(settings.india_boundary_path))


def test_india_boundary_polygon_distinguishes_india_and_neighbors() -> None:
    boundary = _get_real_india_filter()
    # Indore, Madhya Pradesh (inside India)
    assert boundary.is_within_boundary(22.7196, 75.8577) is True
    # Siliguri / North Bengal (row 9 of 2026311.txt: 26.31177, 88.89484)
    assert boundary.is_within_boundary(26.31177, 88.89484) is True
    # Thailand (row 2 of 2026311.txt: 14.63308, 101.96581) - inside South Asia bbox, outside India
    assert boundary.is_within_boundary(14.63308, 101.96581) is False
    # Myanmar (row 6 of 2026311.txt: 18.36942, 96.66663) - outside India
    assert boundary.is_within_boundary(18.36942, 96.66663) is False


def test_observation_hash_excludes_version_for_nrt_to_final_dedup() -> None:
    dt = datetime(2026, 11, 7, 6, 18, tzinfo=timezone.utc)
    h1 = compute_observation_hash("N21", dt, 22.719601, 75.857704)
    h2 = compute_observation_hash("n21", dt, 22.719604, 75.857701)
    assert h1 == h2


def test_parse_firms_file_valid_and_malformed_rows() -> None:
    boundary = _get_real_india_filter()
    csv_content = "\n".join(
        [
            "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight",
            # Valid India row
            "22.71960,75.85770,341.78,0.44,0.39,2026-11-07,06:18,N21,nominal,2.0NRT,296.73,45.76,D",
            # Valid outside-India row (Thailand)
            "14.63308,101.96581,339.67,0.44,0.38,2026-11-07,06:16,N21,high,2.0NRT,293.98,5.50,D",
            # Invalid latitude
            "95.10000,75.85770,330.00,0.44,0.38,2026-11-07,06:16,N21,low,2.0NRT,290.00,2.10,N",
            # Missing frp
            "21.11610,72.63310,330.00,0.44,0.38,2026-11-07,06:16,N21,nominal,2.0NRT,290.00,,D",
            # Malformed confidence
            "21.11610,72.63310,330.00,0.44,0.38,2026-11-07,06:16,N21,extreme,2.0NRT,290.00,3.20,D",
        ]
    )

    with tempfile.TemporaryDirectory() as tmp_dir:
        firms_path = Path(tmp_dir) / "sample_firms.txt"
        firms_path.write_text(csv_content, encoding="utf-8")

        result = parse_firms_file(firms_path, boundary)
        assert result.total_rows == 5
        assert result.valid_rows == 2
        assert result.india_rows == 1
        assert result.outside_india_rows == 1
        assert result.malformed_rows == 3
        assert len(result.rejections) == 3
        assert result.observations[0].raw_confidence == "nominal"
        assert result.observations[0].within_india is True
        assert result.observations[1].within_india is False
