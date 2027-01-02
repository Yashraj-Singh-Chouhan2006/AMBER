"""FastAPI application entrypoint for AMBER."""

from contextlib import asynccontextmanager
import asyncio
import logging
import os
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_v1_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import setup_logging
from app.database.session import SessionLocal, init_db
from app.services.demo_seed import seed_demo_data_if_empty
from app.services.satellite.scheduler import firms_scheduler

settings = get_settings()
setup_logging(settings.log_level)
logger = logging.getLogger("amber.main")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize database schema on startup."""
    logger.info("Initializing AMBER backend (%s)", settings.environment)
    init_db()
    bootstrap_task: asyncio.Task | None = None
    if settings.environment.lower() == "production" and not os.environ.get("PYTEST_CURRENT_TEST"):
        with SessionLocal() as db:
            seed_demo_data_if_empty(db)
        bootstrap_task = asyncio.create_task(firms_scheduler.bootstrap_if_empty())
    firms_scheduler.start(settings.firms_poll_interval_minutes)
    yield
    if bootstrap_task is not None and not bootstrap_task.done():
        bootstrap_task.cancel()
    await firms_scheduler.stop()
    logger.info("Shutting down AMBER backend")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    application = FastAPI(
        title="AMBER API",
        description="AI-Powered Real-Time Multi-Source Fire Detection & Early Warning System",
        version=settings.app_version,
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)
    application.include_router(api_v1_router)
    return application


app = create_app()
