"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import List, Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Central configuration for the AMBER backend service."""

    app_name: str = "AMBER"
    app_version: str = "0.1.0"
    environment: str = "development"
    log_level: str = "INFO"

    database_url: str = "sqlite:///./amber.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    raw_data_dir: str = "../Datasets"
    processed_data_dir: str = "./data/processed"
    india_boundary_path: str = "../Datasets/WorldCover_India/ne_10m_admin_0_countries.geojson"
    model_checkpoints_dir: str = "./models/checkpoints"

    # NASA FIRMS live API configuration (MAP_KEY loaded strictly from environment/.env)
    firms_map_key: Optional[str] = Field(default=None, repr=False)
    firms_api_base_url: str = "https://firms.modaps.eosdis.nasa.gov/api/area/csv"
    firms_api_source: str = "VIIRS_NOAA21_NRT"
    firms_india_bbox: str = "68.0,6.0,97.5,37.5"
    firms_api_timeout_seconds: float = 30.0
    firms_poll_interval_minutes: int = 0
    max_live_frame_bytes: int = 4 * 1024 * 1024

    # Operator authentication (JWT HS256; dev-mode X-Operator-Id allowed only when amber_require_auth=False)
    amber_auth_secret: Optional[str] = Field(default=None, repr=False)
    amber_require_auth: bool = False
    amber_token_ttl_minutes: int = 480

    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).resolve().parents[3] / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def amber_root(self) -> Path:
        """Return the repository root directory (amber/)."""
        return Path(__file__).resolve().parents[3]

    def resolve_path(self, configured_path: str) -> Path:
        """Resolve a configured relative path against amber/ root."""
        p = Path(configured_path)
        return p.resolve() if p.is_absolute() else (self.amber_root / p).resolve()

    @property
    def resolved_database_url(self) -> str:
        """Resolve relative SQLite paths against amber/backend/ regardless of CWD."""
        if self.database_url.startswith("sqlite:///./"):
            rel_path = self.database_url.removeprefix("sqlite:///./")
            backend_root = Path(__file__).resolve().parents[2]
            return f"sqlite:///{(backend_root / rel_path).as_posix()}"
        return self.database_url

    @property
    def cors_origin_list(self) -> List[str]:
        """Return parsed list of allowed CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
