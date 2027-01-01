"""Optional, non-overlapping NASA FIRMS scheduled polling helper (Phase 7)."""

import asyncio
import logging
from typing import Optional

from sqlalchemy import func, select

from app.core.config import get_settings
from app.database.session import SessionLocal
from app.models.domain import SatelliteObservation
from app.services.satellite.firms_client import SUPPORTED_FIRMS_VIIRS_SOURCES
from app.services.satellite.ingestion_service import ingest_firms_live

logger = logging.getLogger("amber.services.satellite.scheduler")


class FirmsScheduler:
    """Runs periodic NASA FIRMS ingestion without overlapping jobs or exposing MAP_KEY."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._task: Optional[asyncio.Task[None]] = None
        self._bootstrap_task: Optional[asyncio.Task[None]] = None
        self._stop_event = asyncio.Event()

    async def run_once(self, day_range: int = 2) -> Optional[str]:
        if self._lock.locked():
            logger.info("Skipping scheduled FIRMS poll because a previous run is still active.")
            return None
        async with self._lock:
            settings = get_settings()
            if not (settings.firms_map_key or "").strip():
                return None

            def _sync_ingest() -> str:
                last_run_id = ""
                with SessionLocal() as db:
                    for src in SUPPORTED_FIRMS_VIIRS_SOURCES:
                        run = ingest_firms_live(db=db, day_range=day_range, source=src)
                        last_run_id = run.id
                return last_run_id

            try:
                return await asyncio.to_thread(_sync_ingest)
            except Exception as exc:
                logger.warning("Scheduled FIRMS ingestion failed safely: %s", type(exc).__name__)
                return None

    async def bootstrap_if_empty(self) -> Optional[str]:
        """Populate an empty production SQLite database asynchronously after startup."""
        settings = get_settings()
        if settings.environment.lower() != "production" or not (settings.firms_map_key or "").strip():
            return None
        with SessionLocal() as db:
            obs_count = db.scalar(select(func.count(SatelliteObservation.id))) or 0
        if obs_count > 0:
            return None
        logger.info("Empty production database detected; bootstrapping 48h NASA FIRMS constellation feed.")
        return await self.run_once(day_range=2)

    async def _loop(self, interval_minutes: int) -> None:
        while not self._stop_event.is_set():
            await self.run_once()
            try:
                await asyncio.wait_for(
                    self._stop_event.wait(), timeout=max(60, interval_minutes * 60)
                )
            except asyncio.TimeoutError:
                continue

    def start(self, interval_minutes: int) -> None:
        if interval_minutes <= 0 or self._task is not None:
            return
        self._stop_event.clear()
        self._task = asyncio.create_task(self._loop(interval_minutes))
        logger.info("Started FIRMS scheduler (interval=%d min)", interval_minutes)

    async def stop(self) -> None:
        if self._task is None:
            return
        self._stop_event.set()
        self._task.cancel()
        try:
            await self._task
        except asyncio.CancelledError:
            pass
        self._task = None


firms_scheduler = FirmsScheduler()
