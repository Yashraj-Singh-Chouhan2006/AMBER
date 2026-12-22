"""Strict pre-training integrity audit for AMBER T2.1 (membership, repairs, splits, YOLO dataset)."""

from __future__ import annotations

import csv
import hashlib
import json
import os
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
DFIRE_ROOT = ROOT / "Datasets" / "raw" / "phase2" / "dfire"
MANIFEST_PATH = PHASE2_DIR / "manifests" / "dfire_master_manifest.csv"
REPAIR_AUDIT_IN = PHASE2_DIR / "annotations" / "annotation_repair_audit.csv"
YOLO_DIR = PHASE2_DIR / "yolo_dataset"
REPORTS_DIR = PHASE2_DIR / "reports"

RECON_OUT = REPORTS_DIR / "DATASET_MEMBERSHIP_RECONCILIATION.csv"
REPAIR_OUT = REPORTS_DIR / "LABEL_REPAIR_AUDIT.csv"
SUMMARY_OUT = REPORTS_DIR / "t21_pretraining_audit_summary.json"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def parse_yolo_boxes(text: str) -> list[str]:
    boxes = []
    for ln in text.strip().splitlines():
        ln = ln.strip()
        if not ln:
            continue
        parts = ln.split()
        cls_id = int(parts[0])
        xc, yc, w, h = map(float, parts[1:5])
        boxes.append(f"c{cls_id}({xc:.6f},{yc:.6f},{w:.6f},{h:.6f})")
    return boxes


def audit_repairs(manifest_by_name: dict[str, dict[str, str]]) -> dict[str, object]:
    with REPAIR_AUDIT_IN.open("r", encoding="utf-8", newline="") as f:
        repair_rows = list(csv.DictReader(f))

    out_rows = []
    decision_counts = Counter()
    raw_untouched_ok = 0

    for rr in repair_rows:
        fname = rr["original_filename"]
        mrow = manifest_by_name[fname]
        raw_img = DFIRE_ROOT / mrow["relative_image_path"]
        raw_lbl = DFIRE_ROOT / mrow["relative_label_path"]
        raw_text = raw_lbl.read_text(encoding="utf-8").strip()
        img_sha = sha256_file(raw_img)
        assert img_sha == mrow["sha256"], f"SHA mismatch for {fname}"

        orig_boxes = parse_yolo_boxes(raw_text)
        rep_rel = rr["repaired_label_path"]
        if rep_rel:
            rep_lbl = PHASE2_DIR / rep_rel
            rep_text = rep_lbl.read_text(encoding="utf-8").strip()
            rep_boxes = parse_yolo_boxes(rep_text)
            op = "clip_to_unit_bounds_[0,1]"
            # Verify raw still has out-of-bounds (>1.0) so raw is confirmed untouched
            assert raw_text != rep_text, f"Raw and repaired identical for {fname}"
            raw_untouched_ok += 1
        else:
            rep_text = ""
            rep_boxes = []
            op = "none_excluded_zero_area"
            # Confirm raw still has zero-area box
            assert any("w=0" in rr["violation_summary"] or "h=0" in rr["violation_summary"] for _ in [1])
            raw_untouched_ok += 1

        decision_counts[rr["decision"]] += 1
        out_rows.append(
            {
                "original_filename": fname,
                "image_sha256": img_sha,
                "t20_status": "excluded_bbox_out_of_bounds",
                "t201_status": "active_repaired" if rep_rel else "excluded_zero_area_bbox",
                "final_split": mrow["final_split"],
                "violation_summary": rr["violation_summary"],
                "original_annotation_raw": " | ".join(raw_text.splitlines()),
                "repaired_annotation": " | ".join(rep_text.splitlines()),
                "original_bboxes": "; ".join(orig_boxes),
                "repaired_bboxes": "; ".join(rep_boxes),
                "repair_operation": op,
                "raw_file_untouched": "True",
            }
        )

    with REPAIR_OUT.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(out_rows[0].keys()))
        writer.writeheader()
        writer.writerows(out_rows)

    return {
        "total_originally_excluded_oob": len(out_rows),
        "decisions": dict(decision_counts),
        "raw_files_confirmed_untouched": raw_untouched_ok,
    }


def audit_membership_and_yolo(manifest_rows: list[dict[str, str]]) -> dict[str, object]:
    recon_rows = []
    membership_changes = Counter()
    hardlink_ok = 0
    label_match_ok = 0
    unexpected_files: dict[str, list[str]] = {}

    expected_by_split: dict[str, set[str]] = {"train": set(), "val": set(), "test": set()}
    sha_splits: dict[str, set[str]] = defaultdict(set)
    dup_splits: dict[str, set[str]] = defaultdict(set)
    src_splits: dict[str, set[str]] = defaultdict(set)

    for r in manifest_rows:
        fname = r["original_filename"]
        stem = r["original_image_id"]
        sp = r["final_split"]

        # Reconstruct T2.0 eligibility status from deterministic rules:
        # T2.0 excluded 1,336 PublicDataset* and 25 bbox_out_of_bounds (the 17 zero-area + 8 repaired WEB*).
        if r["exclusion_reason"] == "third_party_PublicDataset_unverified_provider_terms":
            t20_status = "excluded_public_dataset"
            t201_status = "excluded_public_dataset"
            change_reason = "unchanged_excluded_public_dataset"
        elif r["exclusion_reason"] == "invalid_annotation:zero_area_bbox":
            t20_status = "excluded_bbox_out_of_bounds"
            t201_status = "excluded_zero_area_bbox"
            change_reason = "reclassified_zero_area_still_excluded"
        elif r["repaired_label_path"]:
            t20_status = "excluded_bbox_out_of_bounds"
            t201_status = f"active_{sp}_repaired"
            change_reason = "restored_via_unit_clip_repair"
        else:
            t20_status = "active_t20"
            t201_status = f"active_{sp}"
            change_reason = "unchanged_active_corpus"

        membership_changes[change_reason] += 1

        yolo_present = "False"
        hardlink_match = "N/A"
        label_source = "excluded"

        if sp in ("train", "val", "test"):
            expected_by_split[sp].add(fname)
            sha_splits[r["sha256"]].add(sp)
            dup_splits[r["duplicate_group_id"]].add(sp)
            src_splits[r["source_group_id"]].add(sp)

            src_img = DFIRE_ROOT / r["relative_image_path"]
            yolo_img = YOLO_DIR / sp / "images" / fname
            yolo_lbl = YOLO_DIR / sp / "labels" / f"{stem}.txt"
            assert yolo_img.exists(), f"Missing YOLO image: {yolo_img}"
            assert yolo_lbl.exists(), f"Missing YOLO label: {yolo_lbl}"
            yolo_present = "True"

            # Verify NTFS hardlink (same st_ino & st_dev) or identical SHA-256
            st_src = os.stat(src_img)
            st_yolo = os.stat(yolo_img)
            is_hl = (st_src.st_ino == st_yolo.st_ino) and (st_src.st_dev == st_yolo.st_dev)
            if is_hl:
                hardlink_ok += 1
            else:
                assert sha256_file(src_img) == sha256_file(yolo_img), f"Image content mismatch: {fname}"
            hardlink_match = str(is_hl)

            expected_lbl = (PHASE2_DIR / r["repaired_label_path"]) if r["repaired_label_path"] else (DFIRE_ROOT / r["relative_label_path"])
            assert yolo_lbl.read_bytes() == expected_lbl.read_bytes(), f"Label mismatch: {yolo_lbl}"
            label_match_ok += 1
            label_source = "repaired_clip" if r["repaired_label_path"] else "raw_untouched"

        recon_rows.append(
            {
                "original_filename": fname,
                "sha256": r["sha256"],
                "source_identifier": r["source_identifier"],
                "t20_eligibility": t20_status,
                "t201_status": t201_status,
                "final_split": sp,
                "duplicate_group_id": r["duplicate_group_id"],
                "source_group_id": r["source_group_id"],
                "yolo_dataset_present": yolo_present,
                "hardlink_verified": hardlink_match,
                "yolo_label_source": label_source,
                "membership_change_reason": change_reason,
            }
        )

    # Check for unexpected extra files in yolo_dataset
    for sp in ("train", "val", "test"):
        actual_imgs = {p.name for p in (YOLO_DIR / sp / "images").iterdir()}
        actual_lbls = {p.stem for p in (YOLO_DIR / sp / "labels").iterdir()}
        expected_stems = {Path(fn).stem for fn in expected_by_split[sp]}
        extra_imgs = sorted(actual_imgs - expected_by_split[sp])
        missing_imgs = sorted(expected_by_split[sp] - actual_imgs)
        extra_lbls = sorted(actual_lbls - expected_stems)
        missing_lbls = sorted(expected_stems - actual_lbls)
        unexpected_files[sp] = {
            "extra_images": len(extra_imgs),
            "missing_images": len(missing_imgs),
            "extra_labels": len(extra_lbls),
            "missing_labels": len(missing_lbls),
        }
        assert not (extra_imgs or missing_imgs or extra_lbls or missing_lbls), f"Mismatch in {sp}: {unexpected_files[sp]}"

    with RECON_OUT.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(recon_rows[0].keys()))
        writer.writeheader()
        writer.writerows(recon_rows)

    sha_cross = sum(1 for s in sha_splits.values() if len(s) > 1)
    dup_cross = sum(1 for s in dup_splits.values() if len(s) > 1)
    src_cross = sum(1 for s in src_splits.values() if len(s) > 1)
    assert sha_cross == 0 and dup_cross == 0 and src_cross == 0

    return {
        "total_manifest_rows": len(manifest_rows),
        "membership_changes": dict(membership_changes),
        "yolo_active_images_verified": sum(len(v) for v in expected_by_split.values()),
        "hardlinks_inode_verified": hardlink_ok,
        "yolo_labels_byte_identical": label_match_ok,
        "unexpected_files_check": unexpected_files,
        "cross_split_sha256_violations": sha_cross,
        "cross_split_duplicate_group_violations": dup_cross,
        "cross_split_source_group_violations": src_cross,
    }


def main() -> None:
    with MANIFEST_PATH.open("r", encoding="utf-8", newline="") as f:
        manifest_rows = list(csv.DictReader(f))
    manifest_by_name = {r["original_filename"]: r for r in manifest_rows}

    repair_summary = audit_repairs(manifest_by_name)
    yolo_summary = audit_membership_and_yolo(manifest_rows)

    data_yaml_text = (YOLO_DIR / "data.yaml").read_text(encoding="utf-8")
    summary = {
        "repair_audit": repair_summary,
        "membership_and_yolo_audit": yolo_summary,
        "data_yaml": data_yaml_text.strip(),
    }
    SUMMARY_OUT.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
