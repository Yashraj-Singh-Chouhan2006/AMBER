"""Inspect FIRESENSE videos and generate a video-level external evaluation manifest.

Does NOT invent frame-level labels or bounding boxes.
"""

import csv
import hashlib
import json
import zipfile
from pathlib import Path

import cv2

RAW_FS_DIR = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor\Datasets\raw\phase2\firesense")
OUT_DIR = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor\Datasets\processed\phase2")

EXPECTED_MD5 = {
    "smoke_videos.1407.zip": "5ee6bc867c4a9332b4e75f308c26fc23",
    "fire_videos.1406.zip": "7cfe8286cc4b45193149186bf67ea00d",
}


def file_hash(path: Path, algo: str) -> str:
    h = hashlib.new(algo)
    with path.open("rb") as f:
        while chunk := f.read(4 * 1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def extract_if_needed(zip_path: Path, target_dir: Path) -> None:
    if target_dir.exists() and any(target_dir.rglob("*")):
        return
    target_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(target_dir)


def infer_label(rel_parts: tuple[str, ...], category: str) -> tuple[str, bool]:
    joined = "/".join(p.lower() for p in rel_parts)
    if "neg" in joined:
        return f"{category}_negative", False
    if "pos" in joined:
        return f"{category}_positive", True
    return f"{category}_unknown", False


def main() -> None:
    extracted_root = RAW_FS_DIR / "extracted"
    for zname, expected_md5 in EXPECTED_MD5.items():
        zpath = RAW_FS_DIR / zname
        assert zpath.exists(), f"Missing {zpath}"
        md5 = file_hash(zpath, "md5")
        assert md5 == expected_md5, f"MD5 mismatch for {zname}: {md5} != {expected_md5}"
        sub = "fire" if "fire" in zname else "smoke"
        extract_if_needed(zpath, extracted_root / sub)

    video_exts = {".avi", ".mp4", ".mov", ".mkv", ".mpg", ".mpeg"}
    records = []
    for category in ("fire", "smoke"):
        cat_dir = extracted_root / category
        for vpath in sorted(cat_dir.rglob("*")):
            if not vpath.is_file() or vpath.suffix.lower() not in video_exts:
                continue
            rel = vpath.relative_to(cat_dir)
            label_str, is_positive = infer_label(rel.parts, category)

            cap = cv2.VideoCapture(str(vpath))
            opened = cap.isOpened()
            fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
            frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
            cap.release()

            duration_s = round(frame_count / fps, 2) if fps > 0 and frame_count > 0 else None
            records.append(
                {
                    "video_id": f"{category}_{vpath.stem}",
                    "dataset": "FIRESENSE",
                    "source_doi": "10.5281/zenodo.836749",
                    "license": "CC BY 4.0",
                    "category": category,
                    "video_label": label_str,
                    "is_positive": is_positive,
                    "relative_path": str(vpath.relative_to(RAW_FS_DIR)),
                    "sha256": file_hash(vpath, "sha256"),
                    "size_bytes": vpath.stat().st_size,
                    "readable": opened and frame_count > 0,
                    "fps": round(fps, 3),
                    "frame_count": frame_count,
                    "duration_s": duration_s,
                    "resolution": f"{width}x{height}",
                    "sampling_strategy": "uniform_1fps_clip_level_eval_only",
                    "annotation_level": "video_level_only",
                }
            )

    manifest_csv = OUT_DIR / "manifests" / "firesense_eval_manifest.csv"
    manifest_json = OUT_DIR / "manifests" / "firesense_eval_manifest.json"
    if records:
        with manifest_csv.open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(records[0].keys()))
            writer.writeheader()
            writer.writerows(records)
    manifest_json.write_text(json.dumps(records, indent=2), encoding="utf-8")

    pos_cnt = sum(1 for r in records if r["is_positive"])
    neg_cnt = len(records) - pos_cnt
    print(f"FIRESENSE videos={len(records)} positive={pos_cnt} negative={neg_cnt}")


if __name__ == "__main__":
    main()
