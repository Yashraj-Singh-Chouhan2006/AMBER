# AMBER Phase 2 — CV Model Deployment Guide (`yolo11s-fire-v1`)

**Deployed Model:** `yolo11s-fire-v1` (`YOLO11s`, ONNX `opset=17`, `imgsz=640`)  
**Runtime:** `onnxruntime` CPU (`CPUExecutionProvider`) via `ONNXFireDetector`  
**Calibrated Thresholds:** `smoke = 0.30`, `fire = 0.30` (calibrated on D-Fire `val` only)  
**Checkpoint Path (gitignored):** `amber/models/checkpoints/yolo11s-fire-v1.onnx` (`36.17 MB`)  
**Verified `SHA-256`:** `f0ed7a8b080704a5e5fa99f5c6569446a6ce9a195f83520bd9a242a43ac4b7fd`  
**Config Manifest:** `amber/models/configs/yolo11s-fire-v1.json`

---

## 1. Loading & Integrity Behavior

* **Lazy Loading + Caching (`get_cached_detector()`):** `ONNXFireDetector` is loaded on the first `/api/v1/cv/detect*` request, verifies the `.onnx` file's `SHA-256` against `yolo11s-fire-v1.json`, and caches the `InferenceSession` in memory.
* **Unavailable-Model Guard:** If `yolo11s-fire-v1.onnx` is missing or its `SHA-256` mismatches, `/api/v1/cv/detect*` returns `503 MODEL_NOT_LOADED` and `/api/v1/cv/health` reports `status: "awaiting_model"`.

---

## 2. Verified API Endpoints

* `GET /api/v1/cv/health` — Returns `status: "ready"`, `loaded_models_count: 1`.
* `GET /api/v1/cv/models` — Returns `yolo11s-fire-v1` manifest with `checkpoint_present: true`.
* `POST /api/v1/cv/detect` — Runs real ONNX inference, returns normalized `[0..1]` and pixel `xyxy` boxes + `UNCALIBRATED_CONFIDENCE_NOTE`, and persists `CameraDetection` in `camera_detections`.
* `GET /api/v1/cv/detections` & `GET /api/v1/cv/detections/{id}` — Queries persisted camera detections (`camera_detections`).

---

## 3. Operational Safety Boundaries

* FIRESENSE external evaluation measured a `36.0%` clip-level false-positive rate under single-frame triggering.
* All CV detections are **candidate unverified evidence**, never confirmed wildfires.
* CV inference **never** creates `Incident` or `Alert` records and never triggers public emergency notifications.
