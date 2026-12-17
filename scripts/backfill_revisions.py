r"""Idempotent backfill script to create revision 1 for any legacy SatelliteObservation rows.

Usage (from amber/):
    .\backend\.venv\Scripts\python.exe scripts\backfill_revisions.py
"""

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import select  # noqa: E402
from sqlalchemy.orm import selectinload  # noqa: E402

from app.database.session import SessionLocal, init_db  # noqa: E402
from app.models.domain import SatelliteObservation, SatelliteObservationRevision  # noqa: E402


def backfill() -> int:
    init_db()
    db = SessionLocal()
    created = 0
    try:
        rows = db.scalars(
            select(SatelliteObservation).options(selectinload(SatelliteObservation.revisions))
        ).all()
        for obs in rows:
            if len(obs.revisions) == 0:
                db.add(
                    SatelliteObservationRevision(
                        observation_id=obs.id,
                        ingestion_run_id=obs.ingestion_run_id,
                        revision_number=1,
                        version=obs.version,
                        bright_ti4=obs.bright_ti4,
                        bright_ti5=obs.bright_ti5,
                        frp=obs.frp,
                        raw_confidence=obs.raw_confidence,
                        source_file=obs.source_file,
                        raw_record=dict(obs.raw_record),
                        recorded_at=obs.ingested_at,
                    )
                )
                created += 1
        db.commit()
        print(f"Backfilled initial revision 1 for {created} observations.")
        return created
    finally:
        db.close()


if __name__ == "__main__":
    backfill()
