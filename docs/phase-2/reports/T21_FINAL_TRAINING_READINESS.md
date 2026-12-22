# AMBER — T2.1 Final Training Readiness Report

**Date:** 2026-12-21  
**Snapshot:** `Datasets/processed/phase2/snapshots/t21_frozen_v1/` (`t21_frozen_v1`)  
**Status:** Ready for T2.1 Training Approval (No training started)

---

## 1. Annotation Geometry Verification (`8` Repaired Labels)

Verified in [apply_t201_curation.py](file:///c:/Users/yasha/OneDrive/Documents/IIST/SEM%20V/Minor/Datasets/processed/phase2/scripts/apply_t201_curation.py) and checked per-box in [verify_t21_final_readiness.py](file:///c:/Users/yasha/OneDrive/Documents/IIST/SEM%20V/Minor/Datasets/processed/phase2/scripts/verify_t21_final_readiness.py) against actual image dimensions (`640x360` for all `8` images, class `0=smoke`):

* **Repair Method Confirmed:** `clip_to_unit_bounds_[0,1]` converts `(xc, yc, w, h)` to corner coordinates `(x1, y1, x2, y2)`, clips corners geometrically (`max(0.0, x1)`, `max(0.0, y1)`, `min(1.0, x2)`, `min(1.0, y2)`), and converts back to `(nxc, nyc, nw, nh)`. It does **not** naively clamp `xc, yc, w, h` independently.
* **Raw Annotations Preserved:** All `25 / 25` raw `.txt` files under `Datasets/raw/phase2/dfire/` remain untouched; repaired `.txt` files are stored in `Datasets/processed/phase2/annotations/repaired_labels/`.

| Filename | Image Size | Original Pixel `xyxy` | Repaired Pixel `xyxy` | Original `xywh` | Repaired `xywh` | Orig Area | Rep Area | Area Change |
|---|---:|---|---|---|---:|---:|---:|---:|
| `WEB10769.jpg` | `640x360` | `(-6.0, 3.0, 653.0, 258.0)` | `(0.0, 3.0, 640.0, 258.0)` | `(0.505469, 0.362500, 1.029688, 0.708333)` | `(0.500000, 0.362500, 1.000000, 0.708333)` | `0.729362` | `0.708333` | **-2.88%** |
| `WEB10770.jpg` | `640x360` | `(2.0, 2.0, 647.0, 259.0)` | `(2.0, 2.0, 640.0, 259.0)` | `(0.507031, 0.362500, 1.007812, 0.713889)` | `(0.501563, 0.362500, 0.996875, 0.713889)` | `0.719466` | `0.711658` | **-1.09%** |
| `WEB10775.jpg` | `640x360` | `(-7.0, -6.0, 643.0, 201.0)` | `(0.0, 0.0, 640.0, 201.0)` | `(0.496875, 0.270833, 1.015625, 0.575000)` | `(0.500000, 0.279167, 1.000000, 0.558333)` | `0.583984` | `0.558333` | **-4.39%** |
| `WEB10821.jpg` | `640x360` | `(-4.0, 11.0, 642.0, 233.0)` | `(0.0, 11.0, 640.0, 233.0)` | `(0.498438, 0.338889, 1.009375, 0.616667)` | `(0.500000, 0.338889, 1.000000, 0.616667)` | `0.622448` | `0.616667` | **-0.93%** |
| `WEB11090.jpg` | `640x360` | `(176.0, 0.0, 520.0, 361.0)` | `(176.0, 0.0, 520.0, 360.0)` | `(0.543750, 0.501389, 0.537500, 1.002778)` | `(0.543750, 0.500000, 0.537500, 1.000000)` | `0.538993` | `0.537500` | **-0.28%** |
| `WEB11598.jpg` | `640x360` | `(-12.0, -2.0, 651.0, 291.0)` | `(0.0, 0.0, 640.0, 291.0)` | `(0.499219, 0.401389, 1.035937, 0.813889)` | `(0.500000, 0.404167, 1.000000, 0.808333)` | `0.843138` | `0.808333` | **-4.13%** |
| `WEB11600.jpg` | `640x360` | `(-20.0, 1.0, 656.0, 303.0)` | `(0.0, 1.0, 640.0, 303.0)` | `(0.496875, 0.422222, 1.056250, 0.838889)` | `(0.500000, 0.422222, 1.000000, 0.838889)` | `0.886076` | `0.838889` | **-5.33%** |
| `WEB11606.jpg` | `640x360` | `(3.0, -1.0, 327.0, 360.0)` | `(3.0, 0.0, 327.0, 360.0)` | `(0.257812, 0.498611, 0.506250, 1.002778)` | `(0.257812, 0.500000, 0.506250, 1.000000)` | `0.507656` | `0.506250` | **-0.28%** |

---

## 2. AoF Cluster Reconciliation (`8,395` → `8,391`)

* **T2.0 (`8,395`):** `8,376` `AoF` + `19` `WEB` images merged by `pHash <= 6 & cosine >= 0.92`.
* **T2.0.1 (`8,391`):** **`8,376` `AoF` + `15` `WEB`** images (`WEB01938`–`WEB01944`, `WEB04441`, `WEB06517`, `WEB06734`, `WEB07512`, `WEB07775`, `WEB11268`, `WEB11308`, `WEB11309`), **all `8,391` in `train`**.
* **The `4`-Image Difference:** Exactly `4` `WEB` images that were pulled into `grp_003594` under T2.0's looser `pHash <= 6 & cosine >= 0.92` threshold were **not** merged under T2.0.1's strict `pHash <= 4 & dHash <= 4` rule (`13` total `WEB` images outside `train`'s `8,391`-image component have `min_phash_to_aof <= 6`: `5` in `train`, `5` in `val`, `3` in `test`).
* **No genuine source group split:** All `8,376` `AoF` images and all `11,966` `source_group_id` groups remain wholly within single splits (`0` cross-split violations).

---

## 3. Final Split Counts & Leakage Checks

* **`train`:** `14,128` (`70.03%`) | **`val`:** `3,023` (`14.98%`) | **`test`:** `3,023` (`14.98%`) | **Excluded:** `1,353` (`1,336` `PublicDataset*` + `17` `zero_area_bbox`)
* **Leakage Checks (`verify_curation_invariants.py` & `run_t21_pretraining_audit.py`):**
  * `cross_split_sha256_violations = 0`
  * `cross_split_duplicate_group_violations = 0`
  * `cross_split_source_group_violations = 0`
  * `hardlinks_inode_verified = 20,174 / 20,174`
  * `yolo_labels_byte_identical = 20,174 / 20,174`

---

## 4. Frozen Dataset Snapshot (`t21_frozen_v1`)

* **Location:** `Datasets/processed/phase2/snapshots/t21_frozen_v1/`
* **Files:** `manifest.csv` (`20,174` active rows with `image_sha256`, `final_split`, `duplicate_group_id`, `source_group_id`, `annotation_version`, `active_label_sha256`), `data.yaml`, and `snapshot_metadata.json`.
* **Verified SHA-256 Hashes:**
  * `manifest.csv`: `6f11988332930694e629223f267723bad3cb490d7b8d17743212ca184dfcbdb3`
  * `data.yaml`: `0f7fcbf37e6e83a20003684aabf99cf4dbefd680c336af6f9311c7f1431dc704`
  * `dataset_aggregate_sha256`: `8fd9c14f02e22c90b910cb91ebb1ef2bcddf24b5cbdae01840f2425303534ddd`
  * `apply_t201_curation.py`: `181dd4a5736430e4e8aefd56bbcec6f9d9f9fd148305392adb24f1d97c77e020`
  * `prepare_yolo_dataset.py`: `5c42fd96806d3a96d7a9083a3a4229e39bb949c722dc8b3e86252439bb8899d7`
  * `verify_curation_invariants.py`: `ee6e3363567122336a95c2400196900125b4b97e27f0cea8cc48b5d3081d4675`

---

## 5. Outstanding Limitations

1. **Minor `WEB*` ↔ `AoF` Surveillance Overlap (`9` images in `val`/`test`):** Because `WEB*` filenames carry no camera metadata, `6` `WEB` images in `val` (`WEB01932`, `WEB01933`, `WEB01937`, `WEB10054`, `WEB10176`, `WEB10851`) and `3` in `test` (`WEB02140`, `WEB09970`, `WEB11095`) have `pHash <= 6` to `AoF` frames while `dHash > 4` (`4` others are in `train`, `13` total). That represents `~0.15%` of `val`/`test` (`9 / 6,046`).
2. **Edge-Corner Rounding in `368` Raw Labels:** `368` active raw labels have valid `0 <= xc, yc <= 1` and `0 < w, h <= 1` with `~1px` to `~1%` corner overshoot (`x1 < 0` or `x2 > 1`), which Ultralytics YOLO clips cleanly at dataloader ingestion.
3. **`RT-DETR-R18` (`Apache-2.0`):** Requires separate COCO JSON export and is not run inside `AMBER_T21_Colab_T4_Benchmark.ipynb` (which benchmarks `YOLO11n` and `YOLO11s`).
