# AMBER T2.0 / T2.0.1 — Dataset Statistics & Split Report

**Date:** 2026-12-21 (Updated for T2.0.1)  
**Allocation Method:** `allocate_3way_groups` over connected `(duplicate_group_id, source_group_id)` components (`seed=42` deterministic ordering)

---

## 1. Eligible D-Fire Split Distribution (`20,174` Active Images)

| Split | `fire_and_smoke` | `fire_only` | `smoke_only` | `negative` | Total | Share | Fire Boxes | Smoke Boxes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`train`** (`splits/train.csv`) | 3,143 | 729 | 3,464 | 6,792 | **14,128** | **70.03%** | 9,228 | 7,396 |
| **`val`** (`splits/val.csv`) | 678 | 157 | 748 | 1,440 | **3,023** | **14.98%** | 2,545 | 1,655 |
| **`test`** (`splits/test.csv`) | 678 | 157 | 748 | 1,440 | **3,023** | **14.98%** | 2,436 | 1,690 |
| **Total Eligible** | **4,499** | **1,043** | **4,960** | **9,672** | **20,174** | **100%** | **14,209** | **10,741** |

* **Excluded (`splits/excluded.csv`):** `1,353` (`1,336` `PublicDataset*` + `17` `invalid_annotation:zero_area_bbox`).
* **Repaired Annotations:** `8` `WEB*` images with minor `> 1.0` bounding-box overshoots repaired via `[0, 1]` clipping in `annotations/repaired_labels/` (`annotations/annotation_repair_audit.csv`).
* **Split Ratio Note:** Replacing T2.0's `StratifiedGroupKFold(n_splits=5)` (`80.5% / 9.8% / 9.7%`) with direct 3-way group allocation kept the entire `8,391`-image `AoF` surveillance camera cluster intact in `train` while achieving **`70.03% / 14.98% / 14.98%`** and preserving class proportions across all three splits.

---

## 2. FIRESENSE External Video Evaluation Set (`49` Videos)

* `fire_positive`: `11` | `fire_negative`: `16`
* `smoke_positive`: `13` | `smoke_negative`: `9`
* Sampling strategy: `uniform_1fps_clip_level_eval_only` (`annotation_level=video_level_only`, no invented frame boxes).
