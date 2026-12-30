# AMBER Phase 2 — FIRESENSE Evaluation Manifest & Validation (C3)

C3 **reuses** the canonical C1 video inventory and C2 frame extraction manifests directly (no redundant manifest copy is created) and adds a lightweight cross-manifest validator: `scripts/phase2/validate_firesense_eval_manifest.py`.

> **Scientific Safeguard:** FIRESENSE (`10.5281/zenodo.836749`, **CC BY 4.0**) provides **video-level labels only**. Positive-video frames are **not** individually annotated positive frames, no bounding boxes exist, no cross-class labels are inferred, and object-detection `mAP@50`/`mAP@50:95` must **not** be computed on FIRESENSE.

---

## 1. Reused Canonical Manifest Structure

| Layer | File (gitignored under `data/processed/firesense/`) | Key Fields |
|---|---|---|
| **Video-level (C1)** | `inventory/firesense_eval_manifest.{csv,json}` | `video_id`, `filename`, `relative_path`, `video_path`, `category`, `target_class`, `label_polarity`, `video_label`, `is_positive`, `sha256`, `fps`, `width`, `height`, `resolution`, `frame_count`, `duration_s`, `codec`, `capture_backend`, `processing_status`, `annotation_level` |
| **Frame-level (C2)** | `frames/firesense_frames_manifest.{csv,json}` | `frame_id`, `video_id` (join key to C1), `source_filename`, `source_video_path`, `category`, `video_label`, `label_polarity`, `is_positive`, `annotation_level="video_level_only"`, `frame_label_available=False`, `source_frame_index`, `requested_timestamp_s`, `timestamp_s`, `timestamp_source`, `extracted_frame_path`, `resolution`, `jpeg_quality`, `file_size_bytes`, `sha256`, `decoder_backend`, `extraction_status`, `params_hash` |
| **Extraction config (C2)** | `frames/extraction_config.json` & `frames/firesense_frames_summary.json` | `manifest_sha256`, `interval_s`, `max_frames_per_video`, `max_total_frames`, `jpeg_quality`, `params_hash`, `frame_set_sha256` |
| **Validation report (C3)** | `evaluation/firesense_eval_validation_summary.json` | `status`, `checks`, `reproducibility_hashes`, `counts`, `timestamp_validation`, `evaluation_script_compatibility`, `videos[]` roll-up, `errors`, `warnings`, `scientific_disclaimer` |

---

## 2. What `validate_firesense_eval_manifest.py` Verifies

1. **Referential & metadata integrity:** Every frame joins to a valid `video_id` in C1. The validator rebuilds the sample schedule with the C2 function `compute_sample_schedule()` in inventory order, respecting selected IDs and per-video and global limits. It checks the exact indices and requested times. The fields `category`, `video_label`, `label_polarity`, `is_positive`, `source_filename`, `source_video_path`, `resolution`, and `annotation_level` match across C1 and C2.
2. **Uniqueness:** No duplicate `video_id`, `video_path`, `frame_id`, `extracted_frame_path`, or `(video_id, source_frame_index)`.
3. **File integrity:** Source videos exist (optional `--verify-video-hashes`); every extracted JPEG exists, is non-empty, matches `file_size_bytes` and `sha256`, decodes cleanly via `cv2.imdecode`, and matches manifest `(width, height)`.
4. **Stale & orphan detection:** On-disk `*.jpg` count under `frames/{fire,smoke}` exactly matches manifest rows (flags both missing and extra/stale files); summary JSON counts match live manifest/disk counts.
5. **CSV ↔ JSON consistency:** Field-by-field parity for both C1 and C2 manifests.
6. **Hash freshness:** Live C1 CSV SHA-256 matches `extraction_config.json["manifest_sha256"]` and `firesense_frames_summary.json["params"]["manifest_sha256"]`; recomputed `params_hash` and `frame_set_sha256` match stored values.
7. **Timestamp validation:** Strictly increasing `source_frame_index`, non-decreasing `requested_timestamp_s` and `timestamp_s`, valid `timestamp_source` (`decoder_provided` | `calculated_from_fps`), and bounds `0 <= timestamp_s <= duration_s + max(1/fps, 0.05)`.
8. **Portability & scientific safeguards:** Relative POSIX paths enforced on manifest rows; `annotation_level="video_level_only"`, `frame_label_available=False`, and zero forbidden box/mAP/frame-label columns.
9. **Evaluation-script compatibility (no inference):** Checks C1 columns and resolved row paths for both `scripts/phase2/evaluate_firesense_onnx.py` and `scripts/phase2/run_t22_calibrate_and_firesense.py`.

---

## 3. Execution & Test Commands

```powershell
# Run full C3 validation (decodes all 892 JPEGs and verifies SHA-256 hashes; no model inference)
.venv\Scripts\python.exe scripts\phase2\validate_firesense_eval_manifest.py

# Include raw source AVI SHA-256 verification (~1.17 GB)
.venv\Scripts\python.exe scripts\phase2\validate_firesense_eval_manifest.py --verify-video-hashes

# Run C1 + C2 + C3 unit tests (minimal OpenCV-only venv)
.venv\Scripts\python.exe -m pytest --noconftest `
  backend\tests\test_firesense_inventory.py `
  backend\tests\test_firesense_frames.py `
  backend\tests\test_firesense_eval_manifest.py -v
```

## 4. Reading the report

Exit code 0 indicates that the requested checks passed. Exit code 1 indicates a failure. Inspect
`errors`, `checks` and `verification_options` before using the data. A run with limits or selected
video IDs verifies only that extraction scope. For a full run use the uncapped C2 configuration
with no ID filter and enable `--verify-video-hashes`.

C3 reads C1 and C2 without changing them. Rebuild stale metadata through the producer scripts.
If C3 reports an out-of-range decoder timestamp, rerun [C2](FIRESENSE_FRAME_EXTRACTION.md)
with the original settings to apply its FPS fallback. Verify the frame-set digest after regeneration.

The current extraction interval is 2 seconds (0.5 FPS). The ONNX evaluator independently
samples the source videos at 1 FPS by default. Record the actual sampling protocol with any results.

Two portability warnings can appear on this checkout. The C1 summary stores absolute paths
while the manifest rows use relative paths. The legacy T2.2 script has machine-specific directory
settings. Compatibility covers manifest fields and row paths only. Runtime execution and model
inference are outside C3.
