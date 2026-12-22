"""Verify all T2.0.1 dataset curation invariants across manifests, repairs, and splits."""

from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
DFIRE_ROOT = ROOT / "Datasets" / "raw" / "phase2" / "dfire"
MANIFEST_PATH = PHASE2_DIR / "manifests" / "dfire_master_manifest.csv"
SPLITS_DIR = PHASE2_DIR / "splits"


def validate_yolo_file(lbl_path: Path) -> list[str]:
    errors: list[str] = []
    if not lbl_path.exists():
        return [f"missing_label:{lbl_path}"]
    text = lbl_path.read_text(encoding="utf-8").strip()
    if not text:
        return []
    for idx, ln in enumerate(text.splitlines(), start=1):
        parts = ln.strip().split()
        if len(parts) != 5:
            errors.append(f"line_{idx}_bad_cols")
            continue
        cls_id = int(parts[0])
        xc, yc, w, h = float(parts[1]), float(parts[2]), float(parts[3]), float(parts[4])
        if cls_id not in (0, 1):
            errors.append(f"line_{idx}_bad_cls:{cls_id}")
        if w <= 0.0 or h <= 0.0:
            errors.append(f"line_{idx}_zero_area")
        eps = 1e-6
        if xc < -eps or xc > 1.0 + eps or yc < -eps or yc > 1.0 + eps or w > 1.0 + eps or h > 1.0 + eps:
            errors.append(f"line_{idx}_out_of_bounds")
    return errors


def main() -> None:
    with MANIFEST_PATH.open("r", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))

    assert len(rows) == 21527, f"Expected 21527 rows, got {len(rows)}"

    dup_splits: dict[str, set[str]] = defaultdict(set)
    src_splits: dict[str, set[str]] = defaultdict(set)
    split_files: dict[str, list[dict[str, str]]] = {}

    for sp in ["train", "val", "test", "excluded"]:
        with (SPLITS_DIR / f"{sp}.csv").open("r", encoding="utf-8", newline="") as f:
            split_files[sp] = list(csv.DictReader(f))

    assert sum(len(v) for v in split_files.values()) == len(rows), "Split files do not sum to master manifest"

    repaired_count = 0
    for r in rows:
        # Provenance & license check
        assert r["source_identifier"] in ("AoF", "WEB", "PublicDataset"), f"Bad source_identifier: {r['source_identifier']}"
        assert r["source_group_id"], f"Missing source_group_id for {r['original_filename']}"
        assert r["license_status"], f"Missing license_status for {r['original_filename']}"

        img_path = DFIRE_ROOT / r["relative_image_path"]
        assert img_path.exists(), f"Missing image: {img_path}"

        if r["excluded"] == "True":
            assert r["final_split"] == "excluded", f"Excluded row in split {r['final_split']}: {r['original_filename']}"
            continue

        assert r["final_split"] in ("train", "val", "test"), f"Invalid active split: {r['final_split']}"
        assert not r["original_filename"].startswith("PublicDataset"), f"PublicDataset leaked into {r['final_split']}"
        assert r["duplicate_group_id"], f"Missing duplicate_group_id for {r['original_filename']}"

        dup_splits[r["duplicate_group_id"]].add(r["final_split"])
        src_splits[r["source_group_id"]].add(r["final_split"])

        if r["repaired_label_path"]:
            repaired_count += 1
            active_lbl = PHASE2_DIR / r["repaired_label_path"]
            # Confirm raw file was NOT overwritten (still has out-of-bounds >1.0)
            raw_lbl = DFIRE_ROOT / r["relative_label_path"]
            raw_errs = validate_yolo_file(raw_lbl)
            assert any("out_of_bounds" in e for e in raw_errs), f"Raw file was modified for {r['original_filename']}!"
        else:
            active_lbl = DFIRE_ROOT / r["relative_label_path"]

        errs = validate_yolo_file(active_lbl)
        assert not errs, f"Invalid active label for {r['original_filename']}: {errs}"

    dup_cross = {g: s for g, s in dup_splits.items() if len(s) > 1}
    src_cross = {g: s for g, s in src_splits.items() if len(s) > 1}
    assert not dup_cross, f"duplicate_group_id crossed splits: {list(dup_cross.items())[:5]}"
    assert not src_cross, f"source_group_id crossed splits: {list(src_cross.items())[:5]}"

    # Check split CSV IDs match master manifest
    for sp, sp_rows in split_files.items():
        for r in sp_rows:
            assert r["final_split"] == sp, f"Row {r['original_filename']} in {sp}.csv has final_split={r['final_split']}"
            if sp != "excluded":
                assert r["excluded"] == "False"

    print("ALL T2.0.1 CURATION INVARIANTS PASSED:")
    print(f"  total_rows={len(rows)}")
    print(f"  active_rows={sum(len(split_files[s]) for s in ('train', 'val', 'test'))}")
    print(f"  excluded_rows={len(split_files['excluded'])}")
    print(f"  repaired_active_labels={repaired_count}")
    print(f"  duplicate_group_cross_split_violations={len(dup_cross)}")
    print(f"  source_group_cross_split_violations={len(src_cross)}")
    print(
        "  split_counts="
        + ", ".join(f"{s}:{len(split_files[s])}" for s in ["train", "val", "test", "excluded"])
    )


if __name__ == "__main__":
    main()
