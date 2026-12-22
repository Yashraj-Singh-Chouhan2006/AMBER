"""Apply T2.0.1 quality review fixes to D-Fire curation manifests, repairs, and splits."""

from __future__ import annotations

import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
DFIRE_ROOT = ROOT / "Datasets" / "raw" / "phase2" / "dfire"
MANIFEST_PATH = PHASE2_DIR / "manifests" / "dfire_master_manifest.csv"
CANDIDATES_PATH = PHASE2_DIR / "reports" / "dedup_validation_candidates.csv"
SPLITS_DIR = PHASE2_DIR / "splits"
ANNOT_DIR = PHASE2_DIR / "annotations"
REPAIRED_DIR = ANNOT_DIR / "repaired_labels"
REPORTS_DIR = PHASE2_DIR / "reports"

REPAIRED_DIR.mkdir(parents=True, exist_ok=True)
SPLITS_DIR.mkdir(parents=True, exist_ok=True)


class UnionFind:
    def __init__(self, n: int) -> None:
        self.parent = list(range(n))
        self.rank = [0] * n

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return
        if self.rank[ra] < self.rank[rb]:
            ra, rb = rb, ra
        self.parent[rb] = ra
        if self.rank[ra] == self.rank[rb]:
            self.rank[ra] += 1


def hamming_hex(h1: str, h2: str) -> int:
    return (int(h1, 16) ^ int(h2, 16)).bit_count()


def audit_and_repair_invalid_annotations(rows: list[dict[str, str]]) -> dict[str, str]:
    """Audit all 25 bbox_out_of_bounds rows; clip 8 >1.0 overshoots, keep 17 zero-area excluded."""
    audit_rows: list[dict[str, str]] = []
    repaired_rel_paths: dict[str, str] = {}

    for r in rows:
        is_target = (
            ("bbox_out_of_bounds" in r["exclusion_reason"])
            or ("zero_area_bbox" in r["exclusion_reason"])
            or bool(r.get("repaired_label_path"))
            or (REPAIRED_DIR / f"{r['original_image_id']}.txt").exists()
        )
        if not is_target:
            continue
        lbl_path = DFIRE_ROOT / r["relative_label_path"]
        raw_lines = [ln.strip() for ln in lbl_path.read_text(encoding="utf-8").splitlines() if ln.strip()]

        has_zero_area = False
        has_overshoot = False
        repaired_lines: list[str] = []
        violations: list[str] = []

        for ln in raw_lines:
            parts = ln.split()
            cls_id = int(parts[0])
            xc, yc, w, h = float(parts[1]), float(parts[2]), float(parts[3]), float(parts[4])
            if w <= 0.0 or h <= 0.0:
                has_zero_area = True
                violations.append(f"c{cls_id}:zero_area(w={w},h={h})")
            elif w > 1.0 or h > 1.0 or xc < 0.0 or xc > 1.0 or yc < 0.0 or yc > 1.0:
                has_overshoot = True
                violations.append(f"c{cls_id}:overshoot(xc={xc:.6f},yc={yc:.6f},w={w:.6f},h={h:.6f})")

            # Compute clipped box if non-zero area
            if w > 0.0 and h > 0.0:
                x1 = max(0.0, xc - w / 2.0)
                y1 = max(0.0, yc - h / 2.0)
                x2 = min(1.0, xc + w / 2.0)
                y2 = min(1.0, yc + h / 2.0)
                nw = max(0.0, x2 - x1)
                nh = max(0.0, y2 - y1)
                nxc = (x1 + x2) / 2.0
                nyc = (y1 + y2) / 2.0
                repaired_lines.append(f"{cls_id} {nxc:.6f} {nyc:.6f} {nw:.6f} {nh:.6f}")

        if has_zero_area:
            decision = "exclude_zero_area"
            r["excluded"] = "True"
            r["exclusion_reason"] = "invalid_annotation:zero_area_bbox"
            repaired_rel = ""
        elif has_overshoot:
            decision = "repair_clip_to_unit_bounds"
            rep_file = REPAIRED_DIR / f"{r['original_image_id']}.txt"
            rep_file.write_text("\n".join(repaired_lines) + "\n", encoding="utf-8")
            repaired_rel = str(rep_file.relative_to(PHASE2_DIR))
            repaired_rel_paths[r["original_filename"]] = repaired_rel
            r["excluded"] = "False"
            r["exclusion_reason"] = ""
        else:
            decision = "keep_unchanged"
            repaired_rel = ""

        audit_rows.append(
            {
                "original_filename": r["original_filename"],
                "original_image_id": r["original_image_id"],
                "original_split": r["original_split"],
                "violation_summary": "; ".join(violations),
                "raw_label_content": " | ".join(raw_lines),
                "decision": decision,
                "repaired_label_path": repaired_rel,
            }
        )

    audit_csv = ANNOT_DIR / "annotation_repair_audit.csv"
    with audit_csv.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "original_filename",
                "original_image_id",
                "original_split",
                "violation_summary",
                "raw_label_content",
                "decision",
                "repaired_label_path",
            ],
        )
        writer.writeheader()
        writer.writerows(audit_rows)

    return repaired_rel_paths


def build_strict_dup_groups(rows: list[dict[str, str]], phash_thresh: int = 4, dhash_thresh: int = 4) -> list[int]:
    n = len(rows)
    uf = UnionFind(n)

    by_sha: dict[str, list[int]] = defaultdict(list)
    for i, r in enumerate(rows):
        by_sha[r["sha256"]].append(i)
    for idxs in by_sha.values():
        for j in idxs[1:]:
            uf.union(idxs[0], j)

    # 5-band pigeonhole guarantees >=1 exact band for Hamming distance <= 4
    bands: list[dict[str, list[int]]] = [defaultdict(list) for _ in range(5)]
    slices = [(0, 3), (3, 6), (6, 9), (9, 12), (12, 16)]
    for i, r in enumerate(rows):
        ph = r["phash"]
        for b_idx, (s, e) in enumerate(slices):
            bands[b_idx][ph[s:e]].append(i)

    checked: set[tuple[int, int]] = set()
    for bucket_map in bands:
        for idxs in bucket_map.values():
            if len(idxs) < 2:
                continue
            for a_pos in range(len(idxs)):
                ia = idxs[a_pos]
                pa, da = rows[ia]["phash"], rows[ia]["dhash"]
                for b_pos in range(a_pos + 1, len(idxs)):
                    ib = idxs[b_pos]
                    pair = (ia, ib) if ia < ib else (ib, ia)
                    if pair in checked:
                        continue
                    checked.add(pair)
                    if hamming_hex(pa, rows[ib]["phash"]) <= phash_thresh and hamming_hex(da, rows[ib]["dhash"]) <= dhash_thresh:
                        uf.union(ia, ib)

    return [uf.find(i) for i in range(n)]


def allocate_3way_groups(
    group_items: dict[str, list[dict[str, str]]],
    target_ratios: tuple[float, float, float] = (0.70, 0.15, 0.15),
) -> dict[str, str]:
    total = sum(len(v) for v in group_items.values())
    targets = {
        "train": target_ratios[0] * total,
        "val": target_ratios[1] * total,
        "test": target_ratios[2] * total,
    }
    global_cats = Counter(r["category"] for v in group_items.values() for r in v)
    cat_targets = {
        sp: {c: global_cats[c] * r_sp for c in global_cats}
        for sp, r_sp in zip(["train", "val", "test"], target_ratios)
    }

    split_counts = Counter()
    split_cat_counts = {sp: Counter() for sp in ["train", "val", "test"]}
    assignment: dict[str, str] = {}

    sorted_groups = sorted(group_items.items(), key=lambda kv: (-len(kv[1]), kv[0]))
    for gkey, items in sorted_groups:
        g_size = len(items)
        g_cats = Counter(r["category"] for r in items)

        best_sp = "train"
        best_score = float("-inf")
        for sp in ["train", "val", "test"]:
            rem_ratio = (targets[sp] - split_counts[sp]) / max(1.0, targets[sp])
            overshoot = max(0.0, (split_counts[sp] + g_size - targets[sp]) / max(1.0, targets[sp]))
            cat_align = 0.0
            for c, cnt in g_cats.items():
                t_c = max(1.0, cat_targets[sp][c])
                cat_rem = (cat_targets[sp][c] - split_cat_counts[sp][c]) / t_c
                cat_align += (cnt / g_size) * cat_rem
            score = rem_ratio + 0.35 * cat_align - 2.0 * overshoot
            if score > best_score:
                best_score = score
                best_sp = sp

        assignment[gkey] = best_sp
        split_counts[best_sp] += g_size
        for c, cnt in g_cats.items():
            split_cat_counts[best_sp][c] += cnt

    return assignment


def main() -> None:
    with MANIFEST_PATH.open("r", encoding="utf-8", newline="") as f:
        all_rows = list(csv.DictReader(f))

    # 1. Audit & repair the 25 invalid annotations
    repaired_paths = audit_and_repair_invalid_annotations(all_rows)

    # 2. Assign source_group_id for all rows, and strict duplicate_group_id for eligible rows
    for r in all_rows:
        r["source_group_id"] = f"src_{r['scene_token']}"
        r["repaired_label_path"] = repaired_paths.get(r["original_filename"], "")
        if r["excluded"] == "True":
            r["duplicate_group_id"] = ""
            r["final_split"] = "excluded"

    eligible = [r for r in all_rows if r["excluded"] == "False"]
    dup_roots = build_strict_dup_groups(eligible, phash_thresh=4, dhash_thresh=4)
    root_to_dup_id: dict[int, str] = {}
    for i, root in enumerate(dup_roots):
        if root not in root_to_dup_id:
            root_to_dup_id[root] = f"dup_{len(root_to_dup_id):06d}"
        eligible[i]["duplicate_group_id"] = root_to_dup_id[root]

    # 3. Connected components of (duplicate_group_id, source_group_id) for split assignment
    n = len(eligible)
    uf_split = UnionFind(n)
    by_dup: dict[str, list[int]] = defaultdict(list)
    by_src: dict[str, list[int]] = defaultdict(list)
    for i, r in enumerate(eligible):
        by_dup[r["duplicate_group_id"]].append(i)
        by_src[r["source_group_id"]].append(i)
    for grp_map in (by_dup, by_src):
        for idxs in grp_map.values():
            for j in idxs[1:]:
                uf_split.union(idxs[0], j)

    split_groups: dict[str, list[dict[str, str]]] = defaultdict(list)
    for i, r in enumerate(eligible):
        split_groups[f"sg_{uf_split.find(i):06d}"].append(r)

    assign = allocate_3way_groups(split_groups, (0.70, 0.15, 0.15))
    for gkey, items in split_groups.items():
        sp = assign[gkey]
        for r in items:
            r["final_split"] = sp

    # 4. Write updated master manifest and split CSVs
    fieldnames = list(all_rows[0].keys())
    with MANIFEST_PATH.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(all_rows)

    for sp_name in ["train", "val", "test", "excluded"]:
        sp_rows = [r for r in all_rows if r["final_split"] == sp_name]
        with (SPLITS_DIR / f"{sp_name}.csv").open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(sp_rows)

    # 5. Summarize & save split_summary.json
    sp_counts = Counter(r["final_split"] for r in all_rows)
    sp_cats = {
        sp: dict(Counter(r["category"] for r in all_rows if r["final_split"] == sp))
        for sp in ["train", "val", "test", "excluded"]
    }
    excl_reasons = Counter(r["exclusion_reason"] for r in all_rows if r["excluded"] == "True")
    summary = {
        "total_images": len(all_rows),
        "eligible_images": len(eligible),
        "excluded_images": len(all_rows) - len(eligible),
        "exclusion_reasons": dict(excl_reasons),
        "repaired_annotations": len(repaired_paths),
        "unique_duplicate_groups": len(root_to_dup_id),
        "unique_source_groups_eligible": len(by_src),
        "unique_split_components": len(split_groups),
        "splits": {
            sp: {
                "count": sp_counts[sp],
                "pct_of_eligible": round(100.0 * sp_counts[sp] / len(eligible), 2) if sp != "excluded" else 0.0,
                "categories": sp_cats[sp],
            }
            for sp in ["train", "val", "test", "excluded"]
        },
    }
    (SPLITS_DIR / "split_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
