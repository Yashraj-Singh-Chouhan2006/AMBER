# AMBER — Task A1 Implementation Audit (`33e6fef`)

**Date:** 2026-12-25  
**Audited Commit:** `33e6fef5cf45cc2bad619641e9d5b617c1467ad6`  
**Verdict:** **PASS WITH CONDITIONS** (Technical defects fixed during audit; Git branch-workflow governance condition noted below)

---

## 1. Verified Issues & Severity

| ID | Severity | Finding | Resolution |
|---|---|---|---|
| **A1-01** | **Medium** | **Duplicate `BaseFireDetector` Protocol:** `services/computer_vision/__init__.py` retained an older `detect(image_path)` Protocol while `base.py` introduced `detect_image(image)`. `onnx_detector.py` imported from `__init__.py` while `yolo_detector.py` imported from `base.py`. | **Fixed:** Unified `__init__.py` to re-export `BaseFireDetector`, `CVBoundingBoxResult`, and `CVInferenceOutput` from `base.py`. |
| **A1-02** | **Medium** | **Unbounded RAM Upload Read & Format Spoofing:** `await file.read()` buffered entire uploads before size checking, and `validate_and_decode_image()` checked filename extension without verifying actual `PIL.Image.format` or pixel-dimension limits. | **Fixed:** Added `_read_bounded(file, max_bytes)` chunked reader in `cv.py` and verified `img.format in {"JPEG", "PNG", "WEBP"}` + `max(w, h) <= 8192` in `onnx_detector.py`. Added regression test for spoofed GIF-as-PNG upload. |
| **A1-03** | **Low** | **Backward-Compatible Alias Endpoint:** `POST /api/v1/cv/detect/image` coexists alongside `POST /api/v1/cv/detect` because `frontend/src/pages/CVDetectionPage.tsx` calls `/detect/image`. | **Documented:** Retained `/detect/image` for UI compatibility while sharing `_read_bounded` and `validate_and_decode_image`. |
| **A1-04** | **Process / Governance** | **Direct Push to `main`:** Commits `33e6fef`, `3beb397`, `635c1f0`, and `63d2489` were pushed directly to `origin/main` instead of a `feature/*` branch + PR. | **Open Condition:** Do **not** force-push or rewrite shared `main` history; enforce `feature/*` branches + GitHub branch protection going forward. |

---

## 2. Audit Area Summaries

1. **Detector Abstraction:** `BaseFireDetector` (`base.py`) is model-independent. Both `ONNXFireDetector` and `YOLOFireDetector` implement `model_name`, `model_version`, `is_available()`, `runtime_info()`, and `detect_image()`. Core inference has zero Ultralytics coupling, raises `503 MODEL_NOT_LOADED` when checkpoints are absent, and contains no fake detections.
2. **API & Validation:** `/api/v1/cv/detect`, `/detections`, `/detections/{id}`, `/models`, `/health`, `/detect/image`, and `/detect/video` follow AMBER's `{ "error": { "code", "message", "details" } }` envelope, enforce bounded uploads (`10 MB` image / `50 MB` video), validate `PIL.Image.format` and dimensions, reject invalid lat/lon (`422`) and ISO timestamps (`422 INVALID_TIMESTAMP`), and guard inference with `10.0s` timeout (`504`).
3. **Persistence & Evidence Handling:** `CameraDetection` (`camera_detections` table) is registered with SQLAlchemy `Base` and created non-destructively by `Base.metadata.create_all()` in `init_db()`. Raw image binaries are never stored in SQLite (`image_reference` stores `<filename>#sha256:<prefix>`). Camera detections remain separate from `satellite_observations` and FIRMS `detection_events`.
4. **Safety Invariants:** Verified by code inspection and `test_cv_api.py` that CV inference never creates `Incident` or `Alert` records, labels raw scores with `UNCALIBRATED_CONFIDENCE_NOTE`, and never triggers public notifications.

---

## 3. Files Modified During Audit

* `backend/app/services/computer_vision/__init__.py` — Re-export unified `BaseFireDetector` from `base.py`.
* `backend/app/services/computer_vision/onnx_detector.py` — Enforce `ALLOWED_PIL_FORMATS` and `MAX_IMAGE_DIMENSION` in `validate_and_decode_image()`.
* `backend/app/api/v1/cv.py` — Add `_read_bounded()` chunked upload guard for `MAX_IMAGE_BYTES` / `MAX_VIDEO_BYTES`.
* `backend/tests/test_cv_api.py` — Add spoofed-GIF format-validation test.
* `docs/phase-2/A1_IMPLEMENTATION_AUDIT.md` — This audit report.

---

## 4. Git Workflow Assessment & Safest Remediation

* **Current State (`git log -n 5 --oneline`):** `33e6fef` sits directly on `origin/main` (`eb728f4..33e6fef`).
* **Safest Remediation:** Do **not** rewrite shared `main` history or `git push --force`. Keep `main` intact, enable GitHub Branch Protection on `main` (require PRs before merging), and commit/push all subsequent work (starting with these audit fixes) on feature branches (e.g., `chore/a1-audit-fixes` → PR to `main`).
