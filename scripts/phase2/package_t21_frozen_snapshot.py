"""Verify frozen T2.1 snapshot integrity and package archive for Colab T4 upload."""

from __future__ import annotations

import csv
import hashlib
import json
import zipfile
from collections import Counter
from pathlib import Path

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
SNAP_DIR = PHASE2_DIR / "snapshots" / "t21_frozen_v1"
YOLO_DIR = PHASE2_DIR / "yolo_dataset"
ZIP_OUT = PHASE2_DIR / "snapshots" / "amber_dfire_t21_frozen_v1.zip"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    meta = json.loads((SNAP_DIR / "snapshot_metadata.json").read_text(encoding="utf-8"))
    manifest_path = SNAP_DIR / "manifest.csv"
    data_yaml_path = SNAP_DIR / "data.yaml"

    # 1. Verify frozen file hashes
    actual_manifest_sha = sha256_file(manifest_path)
    actual_yaml_sha = sha256_file(data_yaml_path)
    assert actual_manifest_sha == meta["snapshot_file_sha256"]["manifest.csv"], "manifest.csv SHA mismatch!"
    assert actual_yaml_sha == meta["snapshot_file_sha256"]["data.yaml"], "data.yaml SHA mismatch!"

    # 2. Verify split counts & aggregate hash
    with manifest_path.open("r", encoding="utf-8", newline="") as f:
        snap_rows = list(csv.DictReader(f))
    counts = Counter(r["final_split"] for r in snap_rows)
    assert counts["train"] == 14128 and counts["val"] == 3023 and counts["test"] == 3023, f"Bad counts: {counts}"

    agg = hashlib.sha256()
    for sr in sorted(snap_rows, key=lambda x: x["original_filename"]):
        agg.update(f"{sr['original_filename']}|{sr['image_sha256']}|{sr['active_label_sha256']}|{sr['final_split']}\n".encode("utf-8"))
    actual_agg_sha = agg.hexdigest()
    assert actual_agg_sha == meta["dataset_aggregate_sha256"], "dataset_aggregate_sha256 mismatch!"

    # 3. Package yolo_dataset + snapshot metadata into stored/deflated zip
    with zipfile.ZipFile(ZIP_OUT, "w", compression=zipfile.ZIP_STORED) as zf:
        for sp in ("train", "val", "test"):
            for sub in ("images", "labels"):
                folder = YOLO_DIR / sp / sub
                for fp in sorted(folder.iterdir()):
                    zf.write(fp, arcname=f"{sp}/{sub}/{fp.name}")
        zf.write(data_yaml_path, arcname="data.yaml")
        zf.write(manifest_path, arcname="snapshot/manifest.csv")
        zf.write(SNAP_DIR / "snapshot_metadata.json", arcname="snapshot/snapshot_metadata.json")

    zip_sha = sha256_file(ZIP_OUT)
    zip_info = {
        "archive_path": str(ZIP_OUT),
        "archive_size_bytes": ZIP_OUT.stat().st_size,
        "archive_sha256": zip_sha,
        "manifest_sha256": actual_manifest_sha,
        "dataset_aggregate_sha256": actual_agg_sha,
        "split_counts": dict(counts),
    }
    (SNAP_DIR / "archive_manifest.json").write_text(json.dumps(zip_info, indent=2), encoding="utf-8")
    print(json.dumps(zip_info, indent=2))


if __name__ == "__main__":
    main()
