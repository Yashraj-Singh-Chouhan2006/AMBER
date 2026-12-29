"""Verify AMBER deployment artifacts: SQLite persistence/integrity, India boundary, and ONNX SHA-256."""

import hashlib
import os
from pathlib import Path
import sqlite3
import sys

EXPECTED_ONNX_SHA256 = "f0ed7a8b080704a5e5fa99f5c6569446a6ce9a195f83520bd9a242a43ac4b7fd"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    amber_root = Path(__file__).resolve().parents[1]
    backend_dir = amber_root / "backend"

    db_url = os.environ.get("DATABASE_URL", "sqlite:///./amber.db")
    if db_url.startswith("sqlite:///"):
        rel = db_url.removeprefix("sqlite:///")
        db_path = Path(rel) if Path(rel).is_absolute() else (backend_dir / rel).resolve()
        if not db_path.parent.exists():
            print(f"[FAIL] SQLite directory does not exist: {db_path.parent}")
            return 1
        if not os.access(db_path.parent, os.W_OK):
            print(f"[FAIL] SQLite directory is not writable: {db_path.parent}")
            return 1
        if db_path.exists():
            conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
            res = conn.execute("PRAGMA integrity_check").fetchone()[0]
            conn.close()
            if res != "ok":
                print(f"[FAIL] SQLite integrity_check returned: {res}")
                return 1
            print(f"[OK] SQLite DB verified ({db_path}): integrity_check=ok")
        else:
            print(f"[WARN] SQLite DB will be initialized on startup at {db_path}")

    boundary_cfg = os.environ.get(
        "INDIA_BOUNDARY_PATH", "../Datasets/WorldCover_India/ne_10m_admin_0_countries.geojson"
    )
    boundary_path = (
        Path(boundary_cfg)
        if Path(boundary_cfg).is_absolute()
        else (amber_root / boundary_cfg).resolve()
    )
    if not boundary_path.is_file():
        print(f"[FAIL] India boundary GeoJSON missing: {boundary_path}")
        return 1
    print(f"[OK] India boundary verified: {boundary_path}")

    ckpt_cfg = os.environ.get("MODEL_CHECKPOINTS_DIR", "./models/checkpoints")
    ckpt_dir = Path(ckpt_cfg) if Path(ckpt_cfg).is_absolute() else (amber_root / ckpt_cfg).resolve()
    onnx_path = ckpt_dir / "yolo11s-fire-v1.onnx"
    if not onnx_path.is_file():
        print(f"[FAIL] ONNX checkpoint missing: {onnx_path}")
        return 1
    actual_sha = sha256_file(onnx_path)
    if actual_sha != EXPECTED_ONNX_SHA256:
        print(f"[FAIL] ONNX SHA-256 mismatch: expected {EXPECTED_ONNX_SHA256}, got {actual_sha}")
        return 1
    print(f"[OK] ONNX checkpoint SHA-256 verified: {actual_sha}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
