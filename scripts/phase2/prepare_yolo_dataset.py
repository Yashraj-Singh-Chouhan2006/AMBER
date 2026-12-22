"""Materialize leak-free T2.0.1 D-Fire splits into Ultralytics YOLO format without modifying raw files."""

from __future__ import annotations

import csv
import os
import shutil
from pathlib import Path

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
DFIRE_ROOT = ROOT / "Datasets" / "raw" / "phase2" / "dfire"
SPLITS_DIR = PHASE2_DIR / "splits"
YOLO_DIR = PHASE2_DIR / "yolo_dataset"


def link_or_copy(src: Path, dst: Path) -> None:
    if dst.exists():
        return
    try:
        os.link(src, dst)
    except OSError:
        shutil.copy2(src, dst)


def main() -> None:
    counts = {}
    for sp in ("train", "val", "test"):
        img_dir = YOLO_DIR / sp / "images"
        lbl_dir = YOLO_DIR / sp / "labels"
        img_dir.mkdir(parents=True, exist_ok=True)
        lbl_dir.mkdir(parents=True, exist_ok=True)

        with (SPLITS_DIR / f"{sp}.csv").open("r", encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))

        for r in rows:
            src_img = DFIRE_ROOT / r["relative_image_path"]
            dst_img = img_dir / r["original_filename"]
            link_or_copy(src_img, dst_img)

            if r.get("repaired_label_path"):
                src_lbl = PHASE2_DIR / r["repaired_label_path"]
            else:
                src_lbl = DFIRE_ROOT / r["relative_label_path"]
            dst_lbl = lbl_dir / f"{r['original_image_id']}.txt"
            if not dst_lbl.exists():
                shutil.copy2(src_lbl, dst_lbl)

        counts[sp] = len(rows)

    data_yaml = (
        f"path: {YOLO_DIR.as_posix()}\n"
        "train: train/images\n"
        "val: val/images\n"
        "test: test/images\n"
        "nc: 2\n"
        "names:\n"
        "  0: smoke\n"
        "  1: fire\n"
    )
    (YOLO_DIR / "data.yaml").write_text(data_yaml, encoding="utf-8")
    print("Prepared YOLO dataset:", counts, "yaml:", YOLO_DIR / "data.yaml")


if __name__ == "__main__":
    main()
