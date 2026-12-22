# AMBER — Minor Project Progress Summary & Talking Points

**Project:** AMBER — AI-Powered Real-Time Multi-Source Fire Detection & Early Warning System  
**Current Stage:** Phase 1 Complete & Accepted | Phase 2 Dataset Curation, Integrity Audit & Baseline Verification Complete (50-Epoch Colab T4 Benchmark Next)

---

## 1. What Is Live & Working Today (Phase 1 — Satellite Intelligence)

* **Architecture:** FastAPI + SQLite + SQLAlchemy backend; React + TypeScript + Vite + Tailwind CSS + Leaflet frontend (`http://localhost:5173`, API docs at `http://127.0.0.1:8000/docs`).
* **Real Satellite Data Ingested:**
  * **`121,200`** unique NASA FIRMS NOAA-21 VIIRS 375m observations ingested across **62 files** (with **`121,200`** immutable revision-history records).
  * **`80,733`** observations inside India (filtered using a verified **Natural Earth India boundary polygon** via GeoPandas/Shapely, never a rough bounding box) and **`40,467`** outside India across South Asia.
  * **`80,733`** linked unverified `DetectionEvent`s (+ `3` clearly labeled simulated demo records).
* **Key Safeguard:** Thermal anomalies are never auto-classified as confirmed fires and never trigger autonomous public emergency alerts.

---

## 2. Phase 2 Progress — Computer Vision Research, Curation & Verification

### A. Dataset Selection & License Auditing
* **D-Fire (`21,527` images, `CC0 1.0` core):** Selected for fire/smoke object detection (`0=smoke`, `1=fire`). Excluded **`1,336` `PublicDataset*`** images because their third-party provider terms could not be verified.
* **FASDD_CV:** **Quarantined** (DataCite metadata shows `CC BY-SA 4.0` ShareAlike terms and unitemized source-image rights).
* **FIRESENSE (`49` videos, `CC BY 4.0`):** Kept strictly separate for **external video-level evaluation** (no fabricated frame bounding boxes).

### B. Leakage Discovery & Quality Fixes (High-Impact Engineering Result)
* **Problem Found:** `AoF` (*Apaga o Fogo*) consists of fixed surveillance cameras (`Camera0001`, `Camera0002`). Naive visual clustering + 5-fold splitting initially created an `8,395`-image mega-group and skewed splits to `80.5% / 9.8% / 9.7%`.
* **Fix Implemented:**
  * Separated **`duplicate_group_id`** (`12,140` exact SHA-256 / strict `pHash<=4 & dHash<=4` groups) from **`source_group_id`** (`11,966` origin/sequence groups).
  * Visual contact-sheet validation of `200` boundary pairs ([dedup_merged_sample.jpg](file:///c:/Users/yasha/OneDrive/Documents/IIST/SEM%20V/Minor/Datasets/processed/phase2/samples/dedup_merged_sample.jpg), [dedup_unmerged_part1.jpg](file:///c:/Users/yasha/OneDrive/Documents/IIST/SEM%20V/Minor/Datasets/processed/phase2/samples/dedup_unmerged_part1.jpg)).
  * Rebalanced using 3-way group-aware allocation (`seed=42`) keeping the entire `8,391`-image `AoF` camera cluster intact in `train` while achieving **`70.03% / 14.98% / 14.98%`** (`14,128` train / `3,023` val / `3,023` test) with **`0` cross-split leakage**.
* **Annotation Audit:** Audited `25` out-of-bounds raw labels ([invalid_bbox_overshoot_8.jpg](file:///c:/Users/yasha/OneDrive/Documents/IIST/SEM%20V/Minor/Datasets/processed/phase2/samples/invalid_bbox_overshoot_8.jpg)): excluded `17` zero-area boxes and geometrically clipped `8` minor `>1.0` overshoots (`-0.28%` to `-5.33%` area change) into separate repaired files while keeping all raw files untouched.
* **Frozen Snapshot (`t21_frozen_v1`):** Immutable `SHA-256`-verified dataset snapshot (`20,174` active images) ready for reproducible training.

### C. Hardware Verification & 1-Epoch Sanity Baseline (RTX 3050, 4 GB VRAM)
* **Environment:** Isolated Python `3.14.6` `.venv-cv` with `torch 2.11.0+cu128` and `ultralytics 8.4.251` on `NVIDIA GeForce RTX 3050 Laptop GPU`.
* **Progressive VRAM Benchmark:** `YOLO11n` (`1.19 GB` reserved at `batch=8`) and `YOLO11s` (`2.07 GB` reserved at `batch=8`) at `imgsz=640`, FP16 AMP.
* **1-Epoch `YOLO11n` End-to-End Sanity Check:** Ran across all `20,174` active images (`1.2 GB` peak VRAM, `~10 min/epoch`, `6.2 ms` GPU inference, `0` dataloader errors; unconverged 1-epoch `val mAP@50 = 0.1030`, `test mAP@50 = 0.1023`).

---

## 3. Immediate Next Step (In Progress)
* Run the **50-epoch `YOLO11n` vs `YOLO11s`** benchmark on **Google Colab T4 (16 GB VRAM)** using [AMBER_T21_Colab_T4_Benchmark.ipynb](file:///c:/Users/yasha/OneDrive/Documents/IIST/SEM%20V/Minor/Datasets/processed/phase2/scripts/AMBER_T21_Colab_T4_Benchmark.ipynb), followed by **T2.2** (threshold calibration, FIRESENSE video evaluation, and ONNX CPU deployment).
