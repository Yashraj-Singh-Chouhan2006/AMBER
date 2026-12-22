# AMBER — T2.1 Pre-Training Integrity Audit Report

**Date:** 2026-12-21  
**Scope:** Independent verification of dataset membership (`T2.0` vs `T2.0.1` vs `yolo_dataset/`), the `8` repaired labels (and all `25` originally excluded out-of-bounds annotations), group-aware split integrity, materialized YOLO dataset integrity, and `AMBER_T21_Colab_T4_Benchmark.ipynb`.

---

## 1. Dataset Membership Reconciliation (`T2.0` → `T2.0.1` → `yolo_dataset/`)

Full per-image reconciliation (`21,527` rows) is recorded in `reports/DATASET_MEMBERSHIP_RECONCILIATION.csv` (`reports/t21_pretraining_audit_summary.json`).

| Corpus / Version | Total Raw | Excluded | Active (`train` / `val` / `test`) | Notes |
|---|---:|---:|---:|---|
| **T2.0 (Original)** | 21,527 | 1,361 (`1,336` `PublicDataset*` + `25` `bbox_out_of_bounds`) | **20,166** (`16,243` / `1,972` / `1,951`) | `StratifiedGroupKFold(n_splits=5)` over `grp_003594` (`8,395` images) |
| **T2.0.1 (Reviewed)** | 21,527 | 1,353 (`1,336` `PublicDataset*` + `17` `zero_area_bbox`) | **20,174** (`14,128` / `3,023` / `3,023`) | Separated `duplicate_group_id` & `source_group_id`; 3-way group allocation (`70.03% / 14.98% / 14.98%`); repaired `8` `>1.0` overshoot labels |
| **`yolo_dataset/` (Materialized)** | — | 0 (excluded omitted) | **20,174** (`14,128` / `3,023` / `3,023`) | Exact 1:1 NTFS hardlink match to `T2.0.1` active splits |

* **8-Image Difference Explained (`20,166` → `20,174`):** Legitimate restoration of **`8` `WEB*` images** (`WEB10769`, `WEB10770`, `WEB10775`, `WEB10821`, `WEB11090`, `WEB11598`, `WEB11600`, `WEB11606`) whose only defect in T2.0 was a minor `> 1.0` bounding-box width/height overshoot (`1.0028`–`1.0563`).
* **Transparency Note on Per-Image Split Moves (`T2.0` → `T2.0.1`):** T2.0's `splits/{train,val,test}.csv` were overwritten in-place during T2.0.1, so per-image old-vs-new split assignments are not retained on disk; eligibility membership (`20,166` unchanged active, `8` restored, `17` still excluded zero-area, `1,336` still excluded `PublicDataset`) is 100% reconciled.

---

## 2. Audit of the `8` Repaired Labels & `25` Out-of-Bounds Annotations

Full record in `reports/LABEL_REPAIR_AUDIT.csv`:

* **`17` Zero-Area Annotations (`none_excluded_zero_area`):** `AoF05470`, `AoF06155`, `AoF06348`, `AoF06439`, `AoF06456`, `AoF07743`, `AoF07774`, `AoF08348`, `WEB04243`, `WEB04527`, `WEB04742`, `WEB04849`, `WEB05882`, `WEB06900`, `WEB07998`, `WEB08540`, `WEB10669`. Each has `w=0.0` or `h=0.0` and remains **excluded**.
* **`8` Repaired Annotations (`clip_to_unit_bounds_[0,1]`):**

| Filename | SHA-256 (prefix) | Split | Original Overshoot Box (`cls, xc, yc, w, h`) | Repaired Clipped Box (`cls, xc, yc, w, h`) |
|---|---|---|---|---|
| `WEB10769.jpg` | `a03012c75038` | `val` | `c0(0.505469, 0.362500, 1.029688, 0.708333)` | `c0(0.500000, 0.362500, 1.000000, 0.708333)` |
| `WEB10770.jpg` | `515766502207` | `test` | `c0(0.507031, 0.362500, 1.007812, 0.713889)` | `c0(0.501563, 0.362500, 0.996875, 0.713889)` |
| `WEB10775.jpg` | `bd1f43134f56` | `val` | `c0(0.496875, 0.270833, 1.015625, 0.575000)` | `c0(0.500000, 0.279167, 1.000000, 0.558333)` |
| `WEB10821.jpg` | `315b04bcf271` | `test` | `c0(0.498438, 0.338889, 1.009375, 0.616667)` | `c0(0.500000, 0.338889, 1.000000, 0.616667)` |
| `WEB11090.jpg` | `3a6338f9217b` | `val` | `c0(0.543750, 0.501389, 0.537500, 1.002778)` | `c0(0.543750, 0.500000, 0.537500, 1.000000)` |
| `WEB11598.jpg` | `dbbb99473ec5` | `test` | `c0(0.499219, 0.401389, 1.035937, 0.813889)` | `c0(0.500000, 0.404167, 1.000000, 0.808333)` |
| `WEB11600.jpg` | `3e732b66fa58` | `val` | `c0(0.496875, 0.422222, 1.056250, 0.838889)` | `c0(0.500000, 0.422222, 1.000000, 0.838889)` |
| `WEB11606.jpg` | `3f6970dce424` | `train` | `c0(0.257812, 0.498611, 0.506250, 1.002778)` | `c0(0.257812, 0.500000, 0.506250, 1.000000)` |

* **Raw Files Untouched:** All `25 / 25` raw `.txt` files under `Datasets/raw/phase2/dfire/` were verified unmodified (repaired `.txt` files live separately in `annotations/repaired_labels/`).

---

## 3. Group-Aware Split Integrity

* **Leakage Checks:**
  * `cross_split_sha256_violations = 0`
  * `cross_split_duplicate_group_violations = 0` (`12,140` unique `duplicate_group_id` clusters; top 5: `810, 702, 411, 350, 288`)
  * `cross_split_source_group_violations = 0` (`11,966` unique `source_group_id` clusters; top 5: `50` each)
* **Justification for Split Change (`80.5/9.8/9.7` → `70.03/14.98/14.98`):**
  * T2.0 used `StratifiedGroupKFold(n_splits=5)` over a conflated `8,395`-image `AoF` cluster (`41.6%`), forcing `41.6% + 3 folds = 80.5%` into `train`.
  * T2.0.1 kept the `8,391`-image `AoF` fixed-camera component intact in `train` while using 3-way group allocation (`allocate_3way_groups`, deterministic across repeated runs), yielding `train=14,128 (70.03%)`, `val=3,023 (14.98%)`, `test=3,023 (14.98%)` with exact class parity (`val` and `test` each have `1,440` negative, `748` smoke_only, `678` fire_and_smoke, `157` fire_only). The T2.0.1 split is scientifically justified and retained.

---

## 4. Materialized YOLO Dataset Verification (`yolo_dataset/`)

* `yolo_active_images_verified = 20,174` (`train=14,128`, `val=3,023`, `test=3,023`)
* `hardlinks_inode_verified = 20,174` (every image shares the exact NTFS inode with raw `Datasets/raw/phase2/dfire/`)
* `yolo_labels_byte_identical = 20,174` (`8` match `repaired_labels/*.txt`, `20,166` match raw `.txt`)
* `extra_images = 0`, `missing_images = 0`, `extra_labels = 0`, `missing_labels = 0` across all 3 splits
* `data.yaml` verified (`nc: 2`, `0: smoke`, `1: fire`)
* `verify_curation_invariants.py`: **PASSED** (`total_rows=21527`, `active_rows=20174`, `excluded_rows=1353`, `0` violations).

---

## 5. Colab Notebook Audit (`AMBER_T21_Colab_T4_Benchmark.ipynb`)

Initial inspection found **3 reproducibility gaps** in the draft notebook, which were fixed in-place before Colab execution:
1. Added explicit split-count assertions (`train == 14128`, `val == 3023`, `test == 3023`) before training.
2. Added `environment` (`python`, `torch`, `cuda`, `ultralytics`, `gpu_name`, `seed=42`) and checkpoint `SHA-256` hashes (`best_pt_sha256`, `last_pt_sha256`, `onnx_sha256`) to `t21_colab_results.json`.
3. Added Drive export for `last.pt`, `results.csv`, `results.png`, `confusion_matrix*.png`, `BoxPR_curve.png`, and `BoxF1_curve.png` alongside `best.pt` and `.onnx`.
4. Confirmed `test` is never used during `.train()`, `FIRESENSE` is never used in detection mAP, and `RT-DETR-R18` (`Apache-2.0`) is explicitly noted as requiring separate COCO JSON export (not run in this Ultralytics YOLO11 notebook).

---

## Verdict

All pre-training integrity checks **PASSED** (`0` leakage violations, `20,174 / 20,174` hardlinks & labels verified, `25 / 25` raw out-of-bounds files untouched). **Ready for your approval to run the 50-epoch Colab T4 training.**
