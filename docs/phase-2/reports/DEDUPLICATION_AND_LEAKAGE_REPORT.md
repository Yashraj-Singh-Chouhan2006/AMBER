# AMBER T2.0 / T2.0.1 — Deduplication & Leakage Analysis Report

**Date:** 2026-12-21 (Updated for T2.0.1)

---

## 1. Deduplication & Source Grouping Architecture

1. **Exact Bytes (`SHA-256`):** `21,527` unique SHA-256 hashes (`0` byte-exact duplicates).
2. **Separated Group Identifiers (T2.0.1 Correction):**
   * **`duplicate_group_id`** (`dup_000000`...): Exact `SHA-256` or strict visual near-duplicate (`pHash <= 4 AND dHash <= 4`), computed independently of `AoF_seq_*` chaining (`12,140` unique groups across `20,174` active images; largest strict visual groups: `810`, `702`, `411`, `350`, `288`).
   * **`source_group_id`** (`src_AoF_seq_0`..., `src_WEB...`): Origin/sequence grouping (`11,966` unique active source groups; top 20 `source_group_id`s are `AoF_seq_*` blocks of size `50`).
   * **Split-level union:** Connected components of `(duplicate_group_id, source_group_id)` (`10,819` components) are kept wholly inside one split (`train`, `val`, or `test`).
3. **Manual Threshold Validation (`dedup_manual_validation_results.csv`):**
   * Inspected all `51` unmerged pairs (`samples/dedup_unmerged_part1.jpg`, `part2.jpg`): `49` `same_source_diff_day`, `1` `same_source_diff_time`, `1` `visually_similar_different_scene`.
   * Inspected `12 / 149` sampled merged pairs (`samples/dedup_merged_sample.jpg`): all `12` were `same_source_diff_time_or_day` fixed-camera `AoF`/`WEB` surveillance frames; `137` remaining merged pairs are recorded as `uninspected_merged_candidate`.
   * `pHash <= 6` and `cosine >= 0.92` remain provisional thresholds; under strict `pHash <= 4 & dHash <= 4`, `76` of the `149` T2.0-merged pairs are separated from `duplicate_group_id` while remaining leakage-protected via `source_group_id`.

---

## 2. Leakage Verification (`verify_curation_invariants.py`)

* `total_rows = 21,527`, `active_rows = 20,174`, `excluded_rows = 1,353`, `repaired_active_labels = 8`
* `duplicate_group_cross_split_violations = 0`
* `source_group_cross_split_violations = 0`
* `missing_files = 0`, `PublicDataset` or `excluded` rows in active splits = `0`
