# AMBER Phase 2 — Experimental & Evaluation Protocol (Second-Pass Audit)

**Verification Date:** 2026-12-17

---

## 1. Leak-Free Dataset Splitting (`D-Fire` + `FASDD_CV`)

1. **No random frame splitting.**
2. Build a unified deduplicated manifest (`SHA-256` -> provisional `pHash`/`dHash` & visual embedding similarity calibrated via manual inspection of candidate duplicate/non-duplicate pairs) **while independently grouping source/video IDs and `PublicDataset` prefixes** into `duplicate_group_id`.
3. Split `duplicate_group_id` clusters into **Train (70%) / Validation (15%) / Internal Test (15%)** using `StratifiedGroupKFold` stratified by image class composition (`fire_only`, `smoke_only`, `fire_and_smoke`, `negative`).
4. Preserve original dataset provenance (`source_dataset`, `original_filename`, `original_annotations`, `duplicate_group_id`, `split`) in an immutable manifest file.

---

## 2. Internal Object-Detection Metrics (`D-Fire` + `FASDD_CV` Test Split)

* **Metrics:** Precision, Recall, F1-score, `mAP@50`, `mAP@50:95` (overall + **per-class** `fire` and `smoke`), Confusion Matrix, Mean/P95 CPU ONNX latency (ms), FPS, ONNX size (MB), and peak RAM (MB).
* **Baseline Comparison:** `YOLO11n`, `YOLO11s`, and `RT-DETR-R18` (Apache-2.0) must be trained and evaluated on the **exact same** `70/15/15` split manifest.
* **Calibration:** Sweep `τ ∈ [0.15, 0.75]` on **Validation only** to select per-class `τ*` balancing Recall (`>= 0.75` target) and False-Positive-Per-Image (FPPI) on negative/confounder images, then freeze `τ*` before evaluating the held-out Test set. Raw scores remain **uncalibrated** unless reliability/ECE is measured.

---

## 3. Valid External Evaluation on FIRESENSE (Video-Level Only)

* **Verified Annotation Structure:** Native Zenodo FIRESENSE (`10.5281/zenodo.836749`) provides **video-level / clip-level labels only** (11 pos / 16 neg flame videos; 13 pos / 9 neg smoke videos). It has **no native frame-level labels or bounding boxes**.
* **Mandatory Rule:** **Do NOT compute object-detection `mAP@50` or `mAP@50:95` on native FIRESENSE.**
* **Valid FIRESENSE Evaluation Metrics (Clip-Level):**
  1. Sample each video at a fixed rate (e.g., `1 FPS`).
  2. Apply a temporal trigger rule (e.g., clip predicted positive if `>= K` frames within a sliding window of `W` frames exceed `τ*`, such as `K=2, W=5`).
  3. Report **Video-Level Recall (Sensitivity)**, **Video-Level Specificity**, **False-Positive Rate on Negative Videos (FPR)**, **Detection Latency** (seconds from clip start / first visible frame to trigger), and **False Positives per Minute** on negative clips.
  4. **BoWFire** (if upstream terms are verified) is evaluated separately only for **image-level False-Positive Rate on hard confounders**.

