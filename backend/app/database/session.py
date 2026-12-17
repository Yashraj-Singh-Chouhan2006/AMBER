"""SQLAlchemy database engine, session factory, and declarative base."""

from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Declarative base for all AMBER ORM models."""


settings = get_settings()

connect_args = (
    {"check_same_thread": False} if settings.resolved_database_url.startswith("sqlite") else {}
)
engine = create_engine(settings.resolved_database_url, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, class_=Session)


def init_db() -> None:
    """Create database tables and ensure performance indexes exist."""
    import app.models.domain  # noqa: F401

    Base.metadata.create_all(bind=engine)
    if settings.resolved_database_url.startswith("sqlite"):
        with engine.begin() as conn:
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_sat_obs_india_acq_frp "
                    "ON satellite_observations (within_india, acquired_at DESC, frp DESC)"
                )
            )
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_sat_obs_acq_frp "
                    "ON satellite_observations (acquired_at DESC, frp DESC)"
                )
            )
            conn.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_sat_obs_conf_acq_frp "
                    "ON satellite_observations (raw_confidence, acquired_at DESC, frp DESC)"
                )
            )


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and ensure closure."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
