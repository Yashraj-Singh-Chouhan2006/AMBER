# AMBER Phase 7 — Live Camera Architecture

## 1. End-to-End Pipeline

1. **Browser Webcam Capture (`LiveMonitoringPage.tsx`):**
   - Explicitly activated by the operator via **Start Monitoring** (`navigator.mediaDevices.getUserMedia`); never auto-started on page load.
   - Samples frames via an offscreen `<canvas>` at a configurable rate (`0.5`, `1.0`, or `2.0` FPS; default `1.0` FPS).
   - Uses an in-flight guard (`inFlightRef`) so slow backend inference never creates an unbounded request queue.
2. **Backend Live Inference (`POST /api/v1/cv/live/frame`):**
   - Enforces `max_live_frame_bytes` (4 MB default) and decodes via `validate_and_decode_image`.
   - Executes `ONNXFireDetector.detect_image` (`yolo11s-fire-v1.onnx`, CPU `onnxruntime`) in a worker thread with `CV_INFERENCE_TIMEOUT_SEC`.
   - Preserves existing confidence thresholds (`0.30`) and model version metadata.
   - Persists `CameraDetection` (and `DetectionEvent` when coordinates are provided) under `detections_only` (default) or `all_frames`.
3. **Real-Time UI Updates (`GET /api/v1/cv/live/events`):**
   - Uses Server-Sent Events (SSE) backed by an in-process `asyncio.Queue` broadcaster (`LiveSessionManager`), avoiding Redis, Kafka, or Celery.
4. **Optional RTSP Adapter (`RTSPCameraAdapter`):**
   - Lazy `cv2.VideoCapture` wrapper with credential redaction (`redact_rtsp_url`) and clean `503` reporting when `opencv-python` is not installed.
5. **Optional Scheduled FIRMS Polling (`FirmsScheduler`):**
   - Controlled by `FIRMS_POLL_INTERVAL_MINUTES` (`0` = disabled by default) with an `asyncio.Lock` preventing overlapping runs.
