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

### C4. Runbook for the next lead-supplied detector

Treat the [T2.2 report](reports/T22_MODEL_VALIDATION_REPORT.md) as historical.
The following procedure defines a future run. Keep FIRESENSE external to training,
threshold selection and model selection. Never infer the other class from a clip's label.

1. From the repository root, run the [C3 full validation](FIRESENSE_EVALUATION_MANIFEST.md)
   with `--verify-video-hashes`. Require a pass, no subset or caps, and all 49 unique
   C1 IDs. Archive the validation report and hashes with the run. Fix input errors first.
2. Record Git revision, model SHA-256, export configuration, ONNX Runtime/OpenCV
   versions, CPU, decoder, sampling and frozen validation thresholds. Verify the
   supplied export matches [the evaluator](../../scripts/phase2/evaluate_firesense_onnx.py)
   including 640-pixel letterboxing and score order (smoke 0, fire 1). Stop on mismatch.
3. Use a fresh output directory for each run. In PowerShell, set `$model` to the
   approved ONNX path, `$tau` to the frozen threshold and `$run` to a new run ID.

   ```powershell
   python scripts/phase2/evaluate_firesense_onnx.py --onnx $model --sample-fps 1 --threshold $tau --out "data/processed/firesense/reports/$run/clips.json"
   ```

   The CLI takes one threshold. If they differ, run once per frozen threshold with
   distinct outputs and use only the matching target-class rows from each report.
   Use the recorded decisions before score rounding. Do not pool the two CLI summaries.
4. The primary rule follows T2.2. Sample from frame zero at stride
   `max(1, round(source_fps / 1))` on the original videos. One target score at or
   above threshold triggers a positive clip. Record effective rates for fractional FPS.
   C2's 2-second JPEG interval is a separate sampling condition. The example 2-of-5
   rule above is an optional secondary analysis, fixed before inference.
5. Join output to C1 by ID. Check labels and expect exactly one row per clip and
   `ceil(frame_count / stride)` samples. Report unreadable, skipped, partial or
   zero-sample clips as failures with reasons. Withhold a complete benchmark until
   reconciled. Never count missing predictions as true negatives.

### Reporting and limitations

Report TP, FP, TN, FN separately for fire (11 positive, 16 negative) and smoke
(13 positive, 9 negative). Include denominators, recall TP/(TP+FN), specificity
TN/(TN+FP) and negative-clip FPR FP/(FP+TN). Use N/A for empty denominators.
List false alarms and misses by ID. Predefine condition groups from C1 resolution,
codec or duration. Show counts and flag small groups as descriptive. Use lighting
or weather only with independently reviewed tags, retaining an unknown group.

The current CLI exports clip maxima, sample counts and inference runtime. For
temporal metrics a future instrumented run must also retain video ID, source index,
validated timestamp and unrounded target score per sample. Mark these metrics
unavailable without that trace. Never derive them from a clip maximum.

* Detection frequency is the number of samples at or above threshold divided by
  sampled frames in each clip. Summarize clip fractions by class and polarity.
* Time to first detection is the first trigger's seconds from clip start. Report
  median and P95 among detected positive clips, plus misses censored at clip end.
  This measures neither time from visible onset nor CPU runtime.
* For negative clips, count one false-alarm episode per contiguous run of positive
  samples, resetting at each clip boundary. Divide total episodes by total negative
  video minutes per target. Keep this separate from negative-clip FPR.

Archive raw outputs, per-class tables, exclusions and run settings together. These
are offline observations only. No incident or alert follows from the evaluation.

