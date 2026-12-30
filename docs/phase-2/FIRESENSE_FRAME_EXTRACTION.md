# AMBER Phase 2 — Reproducible FIRESENSE Frame Extraction (C2)

This document describes Member C's deterministic, reproducible frame extraction utility (`scripts/phase2/extract_firesense_frames.py`), which reads the canonical C1 inventory manifest and reuses the shared `scripts/phase2/video_reader.py` (including its uncompressed `DIB` / `BI_RGB` fallback decoder).

> **Label Safeguard:** FIRESENSE (`10.5281/zenodo.836749`, **CC BY 4.0**) provides **video-level labels only**. Every extracted frame row explicitly records `annotation_level="video_level_only"` and `frame_label_available=False`. Never use video-level labels as frame-level annotations or bounding boxes.

---

## 1. Dependencies

Matches C1 exactly (no additional dependencies required):
- **Python:** `3.11.0` (3.11+ supported)
- **OpenCV:** `opencv-python-headless==4.14.0.94` (`>=4.10,<5`)
- **NumPy:** `2.4.6` (`>=2.0.0`)
- **Pytest:** `9.2.0` (`>=8.3.4`, tests only)

---

## 2. Deterministic Directory Layout (Gitignored)

```text
data/processed/firesense/frames/
├── fire/
│   ├── pos/<video_id>/<video_id>__f000000__t000000ms.jpg
│   └── neg/<video_id>/...
├── smoke/
│   ├── pos/<video_id>/...
│   └── neg/<video_id>/...
├── firesense_frames_manifest.csv
├── firesense_frames_manifest.json
├── firesense_frames_summary.json
└── extraction_config.json
```

All outputs under `data/processed/` are excluded by `.gitignore`.

---

## 3. Execution Commands

Run from repository root (`AMBER/`):

```powershell
# 1. Dry-run estimate across all 49 videos (writes no files)
.venv\Scripts\python.exe scripts\phase2\extract_firesense_frames.py --dry-run

# 2. Extract specific videos (e.g., 1 per category + a DIB video)
.venv\Scripts\python.exe scripts\phase2\extract_firesense_frames.py `
  --video-id fire_posVideo1.868 `
  --video-id fire_negsVideo10.1072 `
  --video-id smoke_testpos01.817 `
  --video-id smoke_testneg01.807 `
  --output-dir data\processed\firesense\frames_smoke_test

# 3. Full extraction across all 49 videos (default: every 2.0s, JPEG quality 95)
.venv\Scripts\python.exe scripts\phase2\extract_firesense_frames.py `
  --interval-s 2.0 `
  --jpeg-quality 95 `
  --output-dir data\processed\firesense\frames

# 4. Change settings cleanly (removes previously manifested stale outputs first)
.venv\Scripts\python.exe scripts\phase2\extract_firesense_frames.py `
  --interval-s 1.0 `
  --clean
```

Optional flags:
- `--max-frames-per-video N` — cap frames extracted per video
- `--max-total-frames N` — global cap across all videos
- `--backend {auto,default,ffmpeg,msmf,dshow}` — OpenCV backend override
- `--no-dib-fallback` — disable `avi_bi_rgb_fallback` reader
- `--force` — re-encode existing JPEGs even when `params_hash` matches

---

## 4. Sampling & Timestamp Rules

- Target times: `t_k = k * interval_s` (`k = 0, 1, 2, ...`).
- Deterministic frame index: `floor(t_k * fps + 0.5)`, deduplicated and bounded to `[0, frame_count)`.
- Short videos (`duration_s < interval_s`) always yield frame `0`.
- Sequential decoding (`reader.read()`) avoids codec-dependent seek drift.
- Each frame records both `requested_timestamp_s` and actual `timestamp_s`, with `timestamp_source` set to `"decoder_provided"` (when `CAP_PROP_POS_MSEC` is finite, nonnegative, monotonic and within the clip duration plus `max(1 / fps, 0.05)` seconds) or `"calculated_from_fps"` (`source_frame_index / fps`).

---

For the IV50 clip `smoke_testneg03.809`, OpenCV reported increasing times beyond the 6.067-second duration. Frames 60, 120 and 180 now use 2, 4 and 6 seconds at 30 FPS. Running extraction again with the same settings refreshes the manifests and reuses existing JPEGs. Run [C3 validation](FIRESENSE_EVALUATION_MANIFEST.md) after regeneration.

## 5. Unit Tests

```powershell
# Minimal OpenCV-only venv (skips conftest.py's FastAPI fixture)
.venv\Scripts\python.exe -m pytest --noconftest backend\tests\test_firesense_inventory.py backend\tests\test_firesense_frames.py -v
```
