r"""CLI script to ingest an allowlisted NASA FIRMS dataset file into AMBER.

Usage (from amber/):
    .\backend\.venv\Scripts\python.exe scripts\ingest_firms.py --file J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt
"""

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.database.session import SessionLocal, init_db  # noqa: E402
from app.services.satellite.ingestion_service import ingest_firms_dataset  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest a NASA FIRMS file into AMBER.")
    parser.add_argument(
        "--file",
        required=True,
        help="Filename inside the configured RAW_DATA_DIR (e.g. J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt)",
    )
    parser.add_argument(
        "--all-detections",
        action="store_true",
        help="Create DetectionEvent records for outside-India rows too (default: India only)",
    )
    args = parser.parse_args()

    init_db()
    db = SessionLocal()
    try:
        run = ingest_firms_dataset(
            db=db,
            filename=args.file,
            create_detection_events=True,
            detection_india_only=not args.all_detections,
        )
        print(
            f"Run {run.id} ({run.status}) for {run.source_file}:\n"
            f"  total_rows={run.total_rows}\n"
            f"  valid_rows={run.valid_rows}\n"
            f"  india_rows={run.india_rows}\n"
            f"  outside_india_rows={run.outside_india_rows}\n"
            f"  duplicate_rows={run.duplicate_rows}\n"
            f"  updated_rows={run.updated_rows}\n"
            f"  malformed_rows={run.malformed_rows}\n"
            f"  created_detections={run.created_detections}"
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
