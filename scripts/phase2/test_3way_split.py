"""Test 3-way stratified group allocation and inspect AoF vs WEB distributions."""

from __future__ import annotations

import csv
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
MANIFEST_PATH = ROOT / "Datasets" / "processed" / "phase2" / "manifests" / "dfire_master_manifest.csv"

from analyze_t201_groups import UnionFind, build_strict_dup_groups


def allocate_3way_groups(
    group_items: dict[str, list[dict[str, str]]],
    target_ratios: tuple[float, float, float] = (0.70, 0.15, 0.15),
) -> dict[str, str]:
    """Allocate whole groups into train/val/test matching target ratios and class balance."""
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

        # Compute current fill deficit before placing; pick split with best combined deficit reduction
        best_sp = "train"
        best_score = float("-inf")
        for sp in ["train", "val", "test"]:
            # Fraction of target remaining before placement
            rem_ratio = (targets[sp] - split_counts[sp]) / max(1.0, targets[sp])
            # Penalize if placing this group overshoots target
            overshoot = max(0.0, (split_counts[sp] + g_size - targets[sp]) / max(1.0, targets[sp]))
            # Category deficit alignment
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

    # Include the 8 overshoot WEB rows? Let's test both 20166 and 20174
    eligible = [r for r in all_rows if r["excluded"] == "False"]

    aof_cats = Counter(r["category"] for r in eligible if r["source_identifier"] == "AoF")
    web_cats = Counter(r["category"] for r in eligible if r["source_identifier"] == "WEB")
    print("AoF categories:", dict(aof_cats), "total=", sum(aof_cats.values()))
    print("WEB categories:", dict(web_cats), "total=", sum(web_cats.values()))

    dup_roots = build_strict_dup_groups(eligible, phash_thresh=4, dhash_thresh=4)
    n = len(eligible)
    uf_split = UnionFind(n)
    for i, r_root in enumerate(dup_roots):
        uf_split.union(i, r_root)
    by_tok: dict[str, list[int]] = defaultdict(list)
    for i, r in enumerate(eligible):
        by_tok[r["scene_token"]].append(i)
    for idxs in by_tok.values():
        for j in idxs[1:]:
            uf_split.union(idxs[0], j)

    split_groups: dict[str, list[dict[str, str]]] = defaultdict(list)
    for i, r in enumerate(eligible):
        split_groups[f"sg_{uf_split.find(i)}"].append(r)

    assign = allocate_3way_groups(split_groups, (0.70, 0.15, 0.15))
    sp_totals = Counter()
    sp_cats = {sp: Counter() for sp in ["train", "val", "test"]}
    sp_srcs = {sp: Counter() for sp in ["train", "val", "test"]}
    for k, items in split_groups.items():
        sp = assign[k]
        sp_totals[sp] += len(items)
        for r in items:
            sp_cats[sp][r["category"]] += 1
            sp_srcs[sp][r["source_identifier"]] += 1

    print("\nBalanced 3-way group split (strict dup + scene_token intact):")
    for sp in ["train", "val", "test"]:
        pct = 100.0 * sp_totals[sp] / len(eligible)
        print(f"  {sp}: {sp_totals[sp]} ({pct:.2f}%) | cats={dict(sp_cats[sp])} | srcs={dict(sp_srcs[sp])}")


if __name__ == "__main__":
    main()
