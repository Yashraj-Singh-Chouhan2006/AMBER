# AMBER Phase 2 — Proposed Computer Vision Architecture

**Status:** Design Specification (Not yet implemented)  
**Integration Target:** Existing FastAPI backend (`backend/app/services/computer_vision/`) and `DetectionEvent` model (`source_type="cv_camera"`).

---

## 1. Processing Pipeline

```text
Image / Video Input (.jpg, .png, .mp4)
        │
        ▼
Input Validation (MIME/extension, max size, dimensions)
        │
        ▼
Frame Extraction / Preprocessing (Video: fixed-FPS sampler -> 640x640 letterbox RGB)
        │
        ▼
Fire & Smoke Detection Model (BaseFireDetector -> ONNXRuntime / PyTorch adapter)
        │
        ▼
Post-processing (NMS if applicable, per-class calibrated threshold τ*)
        │
        ▼
Detection Validation (finite coords, bbox bounds [0..1] / px, valid label)
        │
        ▼
Structured Visual Detection Event (VisionDetectionResult -> DetectionEventCreate)
        │
        ▼
AMBER Backend (SQLite DetectionEvent persistence; NO auto-Incident or auto-Alert)
```

---

## 2. Interface & Contract Alignment with Phase 0/1 Codebase

* **Existing Interface (`backend/app/services/computer_vision/__init__.py`):**
  * `VisionDetectionResult(label: str, confidence: float, bbox_xyxy: tuple[float, float, float, float], model_name: str)`
  * `BaseFireDetector.detect(image_path: str) -> list[VisionDetectionResult]`
* **Proposed Phase 2 Extensions (backward-compatible):**
  * Add `model_version: str` and `inference_latency_ms: float` to a `VisionInferenceBatch` wrapper while keeping `BaseFireDetector` swappable across `ONNXYoloDetector`, `UltralyticsYoloDetector`, and `OnnxRtDetrDetector`.
  * **Input Formats:** Images (`.jpg`, `.jpeg`, `.png`, `.webp` up to 10 MB) and short local/uploaded video clips (`.mp4`, `.avi` sampled at configurable `sample_fps = 1.0`, capped at max frames per request so CPU-only machines do not stall).
  * **Class Labels:** Strictly normalized to `{"fire", "smoke"}` (mapping dataset labels `flame` -> `fire`).
  * **Bounding-Box Representation:** Both pixel `bbox_xyxy` `[x1, y1, x2, y2]` and normalized `[0..1]` coordinates stored inside `DetectionEvent.evidence`.

---

## 3. Mapping to Existing `DetectionEvent` Model

Visual detections **reuse** the existing `detection_events` table (`source_type="cv_camera"`) without altering the Phase 1 database schema:

* `source_type`: `"cv_camera"`
* `latitude`, `longitude`: Camera coordinates (explicitly supplied in request or camera registry; rejected with `422` if missing/invalid).
* `detected_at`: UTC frame/image capture timestamp (or server UTC receipt time if unavailable, flagged in metadata).
* `confidence`: Raw model score `[0.0, 1.0]`, accompanied by an explicit `confidence_note` in `metadata_json` stating that the score is **uncalibrated detector confidence**, not a calibrated fire probability.
* `evidence`: `{"detections": [{"label": "smoke", "score": 0.74, "bbox_xyxy": [...]}], "frame_index": 0}`
* `metadata`: `{"camera_id": "...", "model_name": "yolo11s-fire-v1", "model_version": "1.0.0", "threshold_used": 0.35, "inference_ms": 48.2}`
* `processing_status`: `"received"`
* `is_simulated`: `False` for real camera/video inference; `True` for test/demo inputs.

**Safety Invariant:** Visual detections **never** automatically create a `verified` `Incident` or an emergency `Alert`. Correlation with FIRMS/IoT happens in Phase 3.

---

## 4. Planned API Endpoints (`/api/v1/cv/*`)

* `GET /api/v1/cv/models` — List configured detector checkpoints & versions from `models/configs/`.
* `POST /api/v1/cv/detect/image` — Run inference on an uploaded image + camera metadata; optionally persist `DetectionEvent` (`persist: bool = False` for dry-run preview).
* `POST /api/v1/cv/detect/video` — Sample frames from an uploaded video clip and return aggregated frame detections.

---

## 5. Error Handling & Model Version Tracking

* Missing checkpoint file -> `503 Service Unavailable` (`MODEL_NOT_LOADED`) with clear instructions (never fall back to fake detections).
* Unsupported media format or corrupt image -> `400`/`422` `ErrorResponse` envelope.
* Every model checkpoint in `models/checkpoints/` must have a companion JSON manifest in `models/configs/` recording `model_name`, `model_version`, `architecture`, `input_size`, `class_names`, `calibrated_thresholds`, `training_dataset`, and `sha256`.
