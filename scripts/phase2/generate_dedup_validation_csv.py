"""Record T2.0.1 manual visual inspection results for dedup_validation_candidates.csv."""

from __future__ import annotations

import csv
from collections import Counter
from pathlib import Path

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
MANIFEST_PATH = PHASE2_DIR / "manifests" / "dfire_master_manifest.csv"
CANDIDATES_PATH = PHASE2_DIR / "reports" / "dedup_validation_candidates.csv"
OUT_PATH = PHASE2_DIR / "reports" / "dedup_manual_validation_results.csv"


def hamming_hex(h1: str, h2: str) -> int:
    return (int(h1, 16) ^ int(h2, 16)).bit_count()


def main() -> None:
    manifest = {}
    with MANIFEST_PATH.open("r", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            manifest[r["original_filename"]] = r

    with CANDIDATES_PATH.open("r", encoding="utf-8", newline="") as f:
        candidates = list(csv.DictReader(f))

    merged = [c for c in candidates if c["merged"] == "True"]
    step = max(1, len(merged) // 12)
    sampled_merged_keys = {(c["image_a"], c["image_b"]) for c in merged[::step][:12]}

    out_rows = []
    cls_counts = Counter()
    strict_merged_counts = Counter()

    for idx, c in enumerate(candidates, start=1):
        a, b = c["image_a"], c["image_b"]
        ra, rb = manifest[a], manifest[b]
        ph = int(c["phash_dist"])
        dh = hamming_hex(ra["dhash"], rb["dhash"])
        strict_dup = (ra["sha256"] == rb["sha256"]) or (ph <= 4 and dh <= 4)
        strict_merged_counts[(c["merged"], strict_dup)] += 1

        if c["merged"] == "False":
            # All 51 unmerged pairs were visually inspected in dedup_unmerged_part1.jpg & part2.jpg
            inspection_method = "visual_contact_sheet_100pct"
            if a == "AoF06738.jpg" and b == "AoF04497.jpg":
                visual_class = "visually_similar_different_scene"
                notes = "Part2 #25: Camera0002 night vs 15.Sep.2019 different camera/angle"
            elif a == "AoF06728.jpg" and b == "WEB10176.jpg":
                visual_class = "same_source_diff_day"
                notes = "Part1 #6: Both Camera0001 sunset (18.Sep.2019 vs 31.Aug.2019)"
            elif a == "AoF06728.jpg" and b == "AoF00028.jpg":
                visual_class = "same_source_diff_time"
                notes = "Part1 #7: Camera0001 same day (17:57:29 vs 17:20:49)"
            elif a == "AoF06738.jpg" and ph == 4:
                visual_class = "same_source_diff_day"
                notes = "Part2 #18-24: Camera0002 night (29.Jun.2020 vs 13.Feb.2020); pHash=4 FP caught by cosine~0.79"
            else:
                visual_class = "same_source_diff_day"
                notes = "Camera0002 fixed-camera mountain/night frames from different dates/times"
        else:
            if (a, b) in sampled_merged_keys:
                inspection_method = "visual_contact_sheet_sampled_12_of_149"
                visual_class = "same_source_diff_time_or_day"
                notes = "Inspected on dedup_merged_sample.jpg: fixed Camera0001/0002 frames at different timestamps/days (including WEB01938)"
            else:
                inspection_method = "not_individually_inspected"
                visual_class = "uninspected_merged_candidate"
                notes = "Not individually rendered; AoF fixed-camera / WEB pair"

        cls_counts[(c["merged"], visual_class)] += 1
        out_rows.append(
            {
                "pair_index": idx,
                "image_a": a,
                "image_b": b,
                "phash_dist": ph,
                "dhash_dist": dh,
                "cosine_sim": c["cosine_sim"],
                "t20_merged": c["merged"],
                "t201_strict_dup_merged": str(strict_dup),
                "inspection_method": inspection_method,
                "visual_classification": visual_class,
                "notes": notes,
            }
        )

    with OUT_PATH.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(out_rows[0].keys()))
        writer.writeheader()
        writer.writerows(out_rows)

    print("Wrote", OUT_PATH)
    print("Classification summary:", dict(cls_counts))
    print("T2.0 vs T2.0.1 strict (pH<=4 & dH<=4) matrix:", dict(strict_merged_counts))


if __name__ == "__main__":
    main()
