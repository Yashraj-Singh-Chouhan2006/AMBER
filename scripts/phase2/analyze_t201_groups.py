"""Analyze source groups, duplicate groups, and achievable split ratios for D-Fire (T2.0.1)."""

from __future__ import annotations

import csv
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
MANIFEST_PATH = PHASE2_DIR / "manifests" / "dfire_master_manifest.csv"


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


def build_strict_dup_groups(rows: list[dict[str, str]], phash_thresh: int, dhash_thresh: int) -> list[int]:
    """Group by exact sha256 OR (phash <= phash_thresh AND dhash <= dhash_thresh) using BK-like bucketed prefix."""
    n = len(rows)
    uf = UnionFind(n)

    # 1. Exact SHA-256
    by_sha: dict[str, list[int]] = defaultdict(list)
    for i, r in enumerate(rows):
        by_sha[r["sha256"]].append(i)
    for idxs in by_sha.values():
        for j in idxs[1:]:
            uf.union(idxs[0], j)

    # 2. Exact/near perceptual hash via 4x16-bit band pigeonhole indexing (guaranteed exact for dist <= 3; for dist <= 4 use 5 bands? 16 hex chars = 64 bits -> split into 5 chunks of 3,3,3,3,4 hex chars => pigeonhole guarantees >=1 chunk identical for dist <= 4!)
    bands: list[dict[str, list[int]]] = [defaultdict(list) for _ in range(5)]
    slices = [(0, 3), (3, 6), (6, 9), (9, 12), (12, 16)]
    for i, r in enumerate(rows):
        ph = r["phash"]
        for b_idx, (s, e) in enumerate(slices):
            bands[b_idx][ph[s:e]].append(i)

    checked: set[tuple[int, int]] = set()
    for b_idx, bucket_map in enumerate(bands):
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


def greedy_stratified_group_split(
    group_items: dict[str, list[dict[str, str]]],
    target_ratios: tuple[float, float, float] = (0.70, 0.15, 0.15),
) -> dict[str, str]:
    """Assign whole groups to train/val/test preserving ratios and category distribution."""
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

    # Sort groups largest-first, deterministic tie-breaker by group key
    sorted_groups = sorted(group_items.items(), key=lambda kv: (-len(kv[1]), kv[0]))
    for gkey, items in sorted_groups:
        g_size = len(items)
        g_cats = Counter(r["category"] for r in items)

        best_sp = "train"
        best_score = float("inf")
        for sp in ["train", "val", "test"]:
            # Normalized squared error after placing group in sp
            new_total = split_counts[sp] + g_size
            size_err = ((new_total - targets[sp]) / max(1.0, targets[sp])) ** 2
            cat_err = 0.0
            for c, cnt in g_cats.items():
                t_c = max(1.0, cat_targets[sp][c])
                cat_err += (((split_cat_counts[sp][c] + cnt) - cat_targets[sp][c]) / t_c) ** 2
            # Penalize overflowing val/test heavily if already above target
            overflow_pen = 2.0 * max(0.0, (new_total - targets[sp]) / max(1.0, targets[sp]))
            score = size_err + 0.25 * cat_err + overflow_pen
            if score < best_score:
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

    # Eligible rows (current excluded==False, plus note 8 overshoot rows)
    eligible = [r for r in all_rows if r["excluded"] == "False"]
    print(f"Total rows={len(all_rows)}, current eligible={len(eligible)}")

    # 1. Inspect current duplicate_group_id top 10
    cur_groups = Counter(r["duplicate_group_id"] for r in eligible)
    print("\nCurrent top 10 duplicate_group_id sizes:")
    for g, cnt in cur_groups.most_common(10):
        print(f"  {g}: {cnt}")

    # 2. Inspect source_identifier / scene_token distribution
    src_counts = Counter(r["source_identifier"] for r in eligible)
    tok_counts = Counter(r["scene_token"] for r in eligible)
    print(f"\nUnique source_identifier={len(src_counts)}, unique scene_token={len(tok_counts)}")
    print("Top 20 scene_token sizes:")
    for tok, cnt in tok_counts.most_common(20):
        print(f"  {tok}: {cnt}")

    # 3. Build strict visual duplicate groups (SHA-256 + pHash<=4 & dHash<=4)
    dup_roots = build_strict_dup_groups(eligible, phash_thresh=4, dhash_thresh=4)
    dup_sizes = Counter(dup_roots)
    print(f"\nStrict dedup (SHA256 or pHash<=4 & dHash<=4): unique groups={len(dup_sizes)}, multi-image groups={sum(1 for c in dup_sizes.values() if c > 1)}")
    print("Top 15 strict duplicate_group sizes:")
    for g, cnt in dup_sizes.most_common(15):
        sample_names = [eligible[i]["original_filename"] for i, r in enumerate(dup_roots) if r == g][:5]
        print(f"  root={g}: {cnt} (e.g. {sample_names})")

    # 4. Combine strict duplicate_group + scene_token (source_group_id) into connected split_groups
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

    sg_sizes = sorted([(k, len(v)) for k, v in split_groups.items()], key=lambda x: -x[1])
    print(f"\nCombined split_groups (strict dup + scene_token): total={len(sg_sizes)}")
    print("Top 20 split_group sizes:")
    for k, sz in sg_sizes[:20]:
        toks = Counter(r["scene_token"] for r in split_groups[k])
        print(f"  {k}: {sz} (tokens={dict(toks.most_common(3))})")

    assign = greedy_stratified_group_split(split_groups, (0.70, 0.15, 0.15))
    sp_totals = Counter()
    sp_cats = {sp: Counter() for sp in ["train", "val", "test"]}
    for k, items in split_groups.items():
        sp = assign[k]
        sp_totals[sp] += len(items)
        for r in items:
            sp_cats[sp][r["category"]] += 1

    print("\nAchievable split with strict dup + scene_token:")
    for sp in ["train", "val", "test"]:
        pct = 100.0 * sp_totals[sp] / len(eligible)
        print(f"  {sp}: {sp_totals[sp]} ({pct:.2f}%) | cats={dict(sp_cats[sp])}")


if __name__ == "__main__":
    main()
