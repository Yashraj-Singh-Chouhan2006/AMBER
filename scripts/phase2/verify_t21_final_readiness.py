"""Final T2.1 pre-training verification: 8 repaired boxes geometry, AoF 8395->8391 reconciliation, and frozen snapshot."""

from __future__ import annotations

import csv
import hashlib
import json
import shutil
from collections import Counter, defaultdict
from pathlib import Path

from PIL import Image

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
DFIRE_ROOT = ROOT / "Datasets" / "raw" / "phase2" / "dfire"
MANIFEST_PATH = PHASE2_DIR / "manifests" / "dfire_master_manifest.csv"
YOLO_DIR = PHASE2_DIR / "yolo_dataset"
REPORTS_DIR = PHASE2_DIR / "reports"
SCRIPTS_DIR = PHASE2_DIR / "scripts"
SNAPSHOT_DIR = PHASE2_DIR / "snapshots" / "t21_frozen_v1"

SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def hamming_hex(h1: str, h2: str) -> int:
    return (int(h1, 16) ^ int(h2, 16)).bit_count()


def verify_eight_repaired_boxes(rows_by_name: dict[str, dict[str, str]]) -> list[dict[str, object]]:
    repaired_names = [
        "WEB10769.jpg",
        "WEB10770.jpg",
        "WEB10775.jpg",
        "WEB10821.jpg",
        "WEB11090.jpg",
        "WEB11598.jpg",
        "WEB11600.jpg",
        "WEB11606.jpg",
    ]
    results = []
    for name in repaired_names:
        r = rows_by_name[name]
        img_path = DFIRE_ROOT / r["relative_image_path"]
        raw_lbl_path = DFIRE_ROOT / r["relative_label_path"]
        rep_lbl_path = PHASE2_DIR / r["repaired_label_path"]

        with Image.open(img_path) as im:
            img_w, img_h = im.size

        raw_lines = [ln.strip() for ln in raw_lbl_path.read_text(encoding="utf-8").splitlines() if ln.strip()]
        rep_lines = [ln.strip() for ln in rep_lbl_path.read_text(encoding="utf-8").splitlines() if ln.strip()]
        assert len(raw_lines) == len(rep_lines), f"Line count mismatch for {name}"

        for idx, (raw_ln, rep_ln) in enumerate(zip(raw_lines, rep_lines), start=1):
            c_r, xc_r, yc_r, w_r, h_r = map(float, raw_ln.split())
            c_p, xc_p, yc_p, w_p, h_p = map(float, rep_ln.split())
            assert int(c_r) == int(c_p)

            x1_r, y1_r = xc_r - w_r / 2.0, yc_r - h_r / 2.0
            x2_r, y2_r = xc_r + w_r / 2.0, yc_r + h_r / 2.0

            # Only report the boxes that actually extended beyond [0, 1]
            if x1_r < 0.0 or y1_r < 0.0 or x2_r > 1.0 or y2_r > 1.0:
                x1_clip = max(0.0, x1_r)
                y1_clip = max(0.0, y1_r)
                x2_clip = min(1.0, x2_r)
                y2_clip = min(1.0, y2_r)
                nw = x2_clip - x1_clip
                nh = y2_clip - y1_clip
                nxc = (x1_clip + x2_clip) / 2.0
                nyc = (y1_clip + y2_clip) / 2.0

                assert abs(nxc - xc_p) < 1e-5 and abs(nyc - yc_p) < 1e-5
                assert abs(nw - w_p) < 1e-5 and abs(nh - h_p) < 1e-5
                assert w_p > 0.0 and h_p > 0.0
                assert 0.0 <= xc_p - w_p / 2.0 + 1e-6 and xc_p + w_p / 2.0 <= 1.0 + 1e-6
                assert 0.0 <= yc_p - h_p / 2.0 + 1e-6 and yc_p + h_p / 2.0 <= 1.0 + 1e-6

                orig_area = w_r * h_r
                rep_area = w_p * h_p
                pct_change = 100.0 * (rep_area - orig_area) / orig_area

                results.append(
                    {
                        "filename": name,
                        "line": idx,
                        "class_id": int(c_r),
                        "img_size": f"{img_w}x{img_h}",
                        "orig_xywh": [round(xc_r, 6), round(yc_r, 6), round(w_r, 6), round(h_r, 6)],
                        "orig_xyxy_norm": [round(x1_r, 6), round(y1_r, 6), round(x2_r, 6), round(y2_r, 6)],
                        "orig_xyxy_px": [round(x1_r * img_w, 1), round(y1_r * img_h, 1), round(x2_r * img_w, 1), round(y2_r * img_h, 1)],
                        "rep_xywh": [round(xc_p, 6), round(yc_p, 6), round(w_p, 6), round(h_p, 6)],
                        "rep_xyxy_px": [round(x1_clip * img_w, 1), round(y1_clip * img_h, 1), round(x2_clip * img_w, 1), round(y2_clip * img_h, 1)],
                        "orig_area_norm": round(orig_area, 6),
                        "rep_area_norm": round(rep_area, 6),
                        "area_change_pct": round(pct_change, 2),
                    }
                )
    return results


def reconcile_aof_cluster(rows: list[dict[str, str]]) -> dict[str, object]:
    eligible = [r for r in rows if r["excluded"] == "False"]
    # Build connected components of (duplicate_group_id, source_group_id)
    parent = list(range(len(eligible)))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    by_dup: dict[str, list[int]] = defaultdict(list)
    by_src: dict[str, list[int]] = defaultdict(list)
    for i, r in enumerate(eligible):
        by_dup[r["duplicate_group_id"]].append(i)
        by_src[r["source_group_id"]].append(i)
    for m in (by_dup, by_src):
        for idxs in m.values():
            for j in idxs[1:]:
                union(idxs[0], j)

    comps: dict[int, list[dict[str, str]]] = defaultdict(list)
    for i, r in enumerate(eligible):
        comps[find(i)].append(r)

    largest = max(comps.values(), key=len)
    largest_srcs = Counter(r["source_identifier"] for r in largest)
    largest_splits = Counter(r["final_split"] for r in largest)
    web_in_largest = sorted(r["original_filename"] for r in largest if r["source_identifier"] == "WEB")

    # Find candidate WEB images within pHash<=6 of any AoF image that are NOT in `largest` (explaining the 4-image T2.0 vs T2.0.1 diff)
    aof_phashes = [r["phash"] for r in largest if r["source_identifier"] == "AoF"]
    # Sample unique AoF phashes for fast check
    unique_aof_ph = list(set(aof_phashes))
    web_near_aof = []
    for r in eligible:
        if r["source_identifier"] == "WEB" and r["original_filename"] not in web_in_largest:
            ph = r["phash"]
            min_d = min(hamming_hex(ph, aph) for aph in unique_aof_ph)
            if min_d <= 6:
                web_near_aof.append(
                    {
                        "filename": r["original_filename"],
                        "min_phash_to_aof": min_d,
                        "final_split": r["final_split"],
                        "duplicate_group_id": r["duplicate_group_id"],
                        "source_group_id": r["source_group_id"],
                    }
                )

    return {
        "largest_component_total": len(largest),
        "largest_component_sources": dict(largest_srcs),
        "largest_component_splits": dict(largest_splits),
        "web_images_in_largest_component_count": len(web_in_largest),
        "web_images_in_largest_component": web_in_largest,
        "other_web_images_within_phash6_of_aof_count": len(web_near_aof),
        "other_web_images_within_phash6_of_aof": web_near_aof,
    }


def create_frozen_snapshot(rows: list[dict[str, str]]) -> dict[str, object]:
    active = [r for r in rows if r["excluded"] == "False"]
    snap_manifest = SNAPSHOT_DIR / "manifest.csv"
    snap_rows = []
    lbl_hashes = []

    for r in active:
        lbl_path = (PHASE2_DIR / r["repaired_label_path"]) if r["repaired_label_path"] else (DFIRE_ROOT / r["relative_label_path"])
        lbl_sha = sha256_file(lbl_path)
        lbl_hashes.append((r["original_filename"], lbl_sha))
        snap_rows.append(
            {
                "original_filename": r["original_filename"],
                "image_sha256": r["sha256"],
                "final_split": r["final_split"],
                "duplicate_group_id": r["duplicate_group_id"],
                "source_group_id": r["source_group_id"],
                "annotation_version": "t201_clipped_v1" if r["repaired_label_path"] else "raw_dfire_v1",
                "active_label_sha256": lbl_sha,
                "category": r["category"],
            }
        )

    with snap_manifest.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(snap_rows[0].keys()))
        writer.writeheader()
        writer.writerows(snap_rows)

    shutil.copy2(YOLO_DIR / "data.yaml", SNAPSHOT_DIR / "data.yaml")

    # Deterministic aggregate hash over sorted (filename, image_sha256, label_sha256, split)
    agg = hashlib.sha256()
    for sr in sorted(snap_rows, key=lambda x: x["original_filename"]):
        agg.update(f"{sr['original_filename']}|{sr['image_sha256']}|{sr['active_label_sha256']}|{sr['final_split']}\n".encode("utf-8"))

    meta = {
        "snapshot_version": "t21_frozen_v1",
        "active_images": len(snap_rows),
        "split_counts": dict(Counter(sr["final_split"] for sr in snap_rows)),
        "allocator": {
            "method": "allocate_3way_groups",
            "target_ratios": [0.70, 0.15, 0.15],
            "seed": 42,
            "grouping": "connected_components(duplicate_group_id, source_group_id)",
            "duplicate_rule": "sha256_exact OR (pHash<=4 AND dHash<=4)",
        },
        "script_sha256": {
            "apply_t201_curation.py": sha256_file(SCRIPTS_DIR / "apply_t201_curation.py"),
            "prepare_yolo_dataset.py": sha256_file(SCRIPTS_DIR / "prepare_yolo_dataset.py"),
            "verify_curation_invariants.py": sha256_file(SCRIPTS_DIR / "verify_curation_invariants.py"),
        },
        "snapshot_file_sha256": {
            "manifest.csv": sha256_file(snap_manifest),
            "data.yaml": sha256_file(SNAPSHOT_DIR / "data.yaml"),
        },
        "dataset_aggregate_sha256": agg.hexdigest(),
    }
    meta_path = SNAPSHOT_DIR / "snapshot_metadata.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def main() -> None:
    with MANIFEST_PATH.open("r", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    rows_by_name = {r["original_filename"]: r for r in rows}

    rep_results = verify_eight_repaired_boxes(rows_by_name)
    aof_recon = reconcile_aof_cluster(rows)
    snap_meta = create_frozen_snapshot(rows)

    out = {
        "repaired_boxes_geometry": rep_results,
        "aof_cluster_reconciliation": aof_recon,
        "frozen_snapshot": snap_meta,
    }
    out_path = REPORTS_DIR / "t21_final_readiness_data.json"
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
