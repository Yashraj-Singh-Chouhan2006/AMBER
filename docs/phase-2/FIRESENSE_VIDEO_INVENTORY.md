# AMBER Phase 2 — Canonical FIRESENSE Video Inventory (C1)

This document describes the canonical FIRESENSE inventory utility used by Member C for dataset verification and external video-level evaluation preparation.

> **Important:** FIRESENSE (`10.5281/zenodo.836749`, **CC BY 4.0**) provides **video-level labels only** (no native frame-level labels or bounding boxes). Do **not** compute object-detection `mAP@50` / `mAP@50:95` on FIRESENSE.

---

## 1. Script & Expected Directory Layout

- **Canonical script:** `scripts/phase2/inspect_and_prepare_firesense.py` (replaces hardcoded teammate paths while remaining compatible with existing Phase 2 scripts)
- **Default input directory:** `data/raw/firesense/` (gitignored)
  ```text
  data/raw/firesense/
  ├── fire/
  │   ├── pos/   # 11 .avi videos
  │   └── neg/   # 16 .avi videos
  └── smoke/
      ├── pos/   # 13 .avi videos
      └── neg/   #  9 .avi videos
  ```
- **Default output directory:** `data/processed/firesense/inventory/` (gitignored)
  - `firesense_eval_manifest.csv` — Canonical video-level inventory manifest
  - `firesense_eval_manifest.json` — Same records as a JSON array
  - `firesense_inventory_summary.json` — Aggregate counts, codecs, duration stats, corrupted/unsupported/error lists

Legacy `extracted/{fire,smoke}/` layouts and optional Zenodo archive MD5 verification/extraction (`--verify-md5`, `--extract-zips`) are also supported.

---

## 2. Required Dependencies & Tested Versions

- **Python:** `3.11.0` (3.11+ supported)
- **OpenCV:** `opencv-python-headless==4.14.0.94` (**do not use `5.1.0.95`**, which crashes/hangs with `0xC0000005` on the 6 uncompressed `DIB` / `BI_RGB` FIRESENSE AVIs)
- **NumPy:** `2.4.6` (`>=2.0.0`)
- **Testing:** `pytest==9.2.0` (`>=8.3.4`)

```powershell
# Recommended minimal install inside a gitignored virtualenv (does not modify global site-packages)
python -m venv --system-site-packages .venv
.\.venv\Scripts\Activate.ps1
pip install "opencv-python-headless>=4.10,<5" pytest
```

### Shared Video Reader & Fallback Decoder (`scripts/phase2/video_reader.py`)
Both the inventory utility (C1) and future frame extraction (C2) share `open_video_reader()`:
1. **Primary backend:** OpenCV `cv2.VideoCapture` (`opencv-python-headless==4.14.0.94`, decodes **49/49** FIRESENSE videos via `FFMPEG`).
2. **Fallback backend (`avi_bi_rgb_fallback`):** Zero-dependency stdlib + NumPy `UncompressedAviReader` for uncompressed 24-bit `BI_RGB` (`vidsDIB`) AVI files when OpenCV is unavailable or fails to open/decode (pass `--no-dib-fallback` to disable). Subprocess isolation and timeout protection (`--probe-timeout-s`) remain enabled by default.

---

## 3. Execution Commands

Run from the repository root (`AMBER/`):

```powershell
# Standard inventory scan (isolated per-video probing, decodes first 2 frames + SHA-256)
python scripts/phase2/inspect_and_prepare_firesense.py

# Full frame-by-frame decode audit (verified 49/49 ok with OpenCV 4.14.0.94)
python scripts/phase2/inspect_and_prepare_firesense.py `
  --input-dir data/raw/firesense `
  --output-dir data/processed/firesense/inventory `
  --full-decode-check `
  --probe-timeout-s 60 `
  --log-level INFO

# Custom OpenCV backend or disabling DIB fallback
python scripts/phase2/inspect_and_prepare_firesense.py --backend auto --no-dib-fallback
```

Environment variable overrides (optional):
- `FIRESENSE_RAW_DIR` — overrides default `--input-dir`
- `FIRESENSE_INVENTORY_OUT_DIR` — overrides default `--output-dir`
- `FIRESENSE_MANIFEST_PATH` — overrides default `--manifest` in `scripts/phase2/evaluate_firesense_onnx.py`

---

## 4. Compatibility with Existing Evaluation Scripts

Each row in `firesense_eval_manifest.csv` includes canonical columns that satisfy **both** existing Phase 2 scripts without duplicating manifests:

| Consumer Script | Columns Used |
|---|---|
| `scripts/phase2/run_t22_calibrate_and_firesense.py` | `video_id`, `relative_path`, `category`, `is_positive` |
| `scripts/phase2/evaluate_firesense_onnx.py` | `video_id`, `video_path` (or `relative_path`), `target_class` (or `category`), `label_polarity` (or `is_positive`), `processing_status`, `readable` |

Run unit tests with:

```powershell
# Inside a full backend virtualenv (with FastAPI installed):
pytest backend/tests/test_firesense_inventory.py -v

# Inside a minimal OpenCV-only virtualenv (skips conftest.py's FastAPI fixture):
pytest --noconftest backend/tests/test_firesense_inventory.py -v
```
