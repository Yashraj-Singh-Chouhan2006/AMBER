"""Pytest fixtures providing an isolated SQLite database per test."""

from collections.abc import Generator
from pathlib import Path
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.database.session import Base, get_db
from app.main import app
from app.services.satellite.scheduler import firms_scheduler


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch) -> Generator[TestClient, None, None]:
    """Yield a FastAPI TestClient backed by a fresh temporary SQLite file."""
    monkeypatch.setattr(firms_scheduler, "start", lambda _interval: None)
    with tempfile.TemporaryDirectory() as tmp_dir:
        db_path = Path(tmp_dir) / "test_amber.db"
        engine = create_engine(
            f"sqlite:///{db_path}", connect_args={"check_same_thread": False}, future=True
        )
        TestingSessionLocal = sessionmaker(
            autocommit=False, autoflush=False, bind=engine, class_=Session
        )
        Base.metadata.create_all(bind=engine)

        def override_get_db() -> Generator[Session, None, None]:
            db = TestingSessionLocal()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[get_db] = override_get_db
        with TestClient(app) as test_client:
            yield test_client
        app.dependency_overrides.clear()
        engine.dispose()
