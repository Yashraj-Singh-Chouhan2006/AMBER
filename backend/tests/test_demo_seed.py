"""Tests for idempotent [SIMULATED] demonstration seeding."""

from pathlib import Path
import tempfile

from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.database.session import Base
from app.models.domain import Alert, DetectionEvent, Incident
from app.services.demo_seed import seed_demo_data_if_empty


def test_seed_demo_data_if_empty_is_idempotent_and_labelled() -> None:
    with tempfile.TemporaryDirectory() as tmp_dir:
        db_path = Path(tmp_dir) / "seed_test.db"
        engine = create_engine(
            f"sqlite:///{db_path}", connect_args={"check_same_thread": False}, future=True
        )
        SessionMaker = sessionmaker(autocommit=False, autoflush=False, bind=engine, class_=Session)
        Base.metadata.create_all(bind=engine)

        with SessionMaker() as db:
            assert seed_demo_data_if_empty(db) is True
            assert seed_demo_data_if_empty(db) is False

            incidents = db.scalars(select(Incident)).all()
            detections = db.scalars(select(DetectionEvent)).all()
            alerts = db.scalars(select(Alert)).all()

            assert len(incidents) == 3
            assert all(inc.is_simulated is True and "[SIMULATED]" in inc.title for inc in incidents)
            assert len(detections) == 3
            assert all(det.is_simulated is True for det in detections)
            assert len(alerts) == 2
            assert all(a.approval_status == "pending_approval" for a in alerts)
            assert db.scalar(select(func.count(Incident.id))) == 3

        engine.dispose()
