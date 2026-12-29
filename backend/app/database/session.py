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
            # Backward-compatible Phase 4 column additions for existing SQLite databases
            _ensure_sqlite_columns(
                conn,
                "incidents",
                {
                    "description": "TEXT",
                    "created_by": "VARCHAR(120)",
                    "investigation_notes": "TEXT",
                },
            )
            _ensure_sqlite_columns(
                conn,
                "alerts",
                {
                    "target_area": "VARCHAR(255)",
                    "supporting_evidence": "JSON NOT NULL DEFAULT '{}'",
                    "created_by": "VARCHAR(120)",
                    "rejected_by": "VARCHAR(120)",
                    "rejected_at": "DATETIME",
                    "rejection_reason": "TEXT",
                    "issued_at": "DATETIME",
                },
            )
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


def _ensure_sqlite_columns(conn, table_name: str, columns: dict[str, str]) -> None:
    """Safely add missing nullable/defaulted columns to an existing SQLite table."""
    existing = {
        row[1] for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
    }
    for col_name, col_def in columns.items():
        if col_name not in existing:
            conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}"))


def get_db() -> Generator[Session, None, None]:
    """Yield a database session per request and ensure closure."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
