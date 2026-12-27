# AMBER Task A1 — CV Inference Architecture

**Status:** Implemented (Awaiting T2.1/T2.2 `.onnx` Checkpoints)

---

## 1. Detector Abstraction (`backend/app/services/computer_vision/`)

```text
BaseFireDetector (base.py)
  ├── ONNXFireDetector (onnx_detector.py)  [Primary CPU runtime via onnxruntime]
  └── YOLOFireDetector (yolo_detector.py)  [Optional PyTorch/Ultralytics adapter]
```

* **`BaseFireDetector` (`base.py`):** Model-independent `Protocol` exposing `model_name`, `model_version`, `is_available()`, `runtime_info()`, and `detect_image(image: Image.Image) -> CVInferenceOutput`.
* **No Ultralytics Runtime Coupling:** `ONNXFireDetector` uses only `onnxruntime`, `numpy`, and `Pillow`. `YOLOFireDetector` imports `ultralytics` lazily only if explicitly instantiated.
* **No Fake Inference:** When no `.onnx` file is present in `models/checkpoints/`, `resolve_model_config()` raises `ModelNotLoadedError` (**HTTP 503 `MODEL_NOT_LOADED`**).

---

## 2. Image Validation, Preprocessing & Bounding-Box Conventions

* **Allowed Formats:** `.jpg`, `.jpeg`, `.png`, `.webp` (verified via `PIL.Image.verify()`).
* **Upload Limit:** `10 MB` (`10,485,760` bytes) for images; oversized or corrupt uploads fail before inference (`400 INVALID_MEDIA`).
* **Preprocessing:** Aspect-ratio-preserving letterbox resize to `640x640` RGB (`[0, 1]` float32 NCHW), NumPy greedy NMS (`IoU=0.45`).
* **Bounding-Box Coordinates:** Every detection returns both `bbox_xyxy` (pixel coordinates `[x1, y1, x2, y2]` clipped to image bounds) and `bbox_norm` (`[x1/W, y1/H, x2/W, y2/H]` normalized in `[0.0, 1.0]`).
* **Inference Timeout:** Guarded by `CV_INFERENCE_TIMEOUT_SEC = 10.0` (`504 INFERENCE_TIMEOUT`).

---

## 3. Incident Intelligence Boundaries

* Visual detections are raw unverified evidence (`UNCALIBRATED_CONFIDENCE_NOTE`).
* Raw CV detections **never** automatically create `Incident` or `Alert` records; spatial-temporal correlation with NASA FIRMS / IoT belongs to Phase 3 and requires independent validation + human operator approval for public alerts.
