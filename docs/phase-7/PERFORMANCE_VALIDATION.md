# AMBER Phase 7 — Performance & Validation Report

## 1. Measured CPU ONNX Inference Benchmark (`yolo11s-fire-v1.onnx`)

Measured on `onnxruntime 1.32.0` (CPU) using 10 sequential 640×480 RGB frames after 1 warm-up inference:

- **Average latency:** `318.91 ms`
- **Minimum latency:** `287.58 ms`
- **Maximum latency:** `356.86 ms`
- **Peak capacity:** `3.14 FPS` (supports sustained `1.0 FPS` monitoring with >3× headroom)
- **Traced Python peak allocation:** `9.38 MB`

## 2. Test Coverage Distinction

- **Verified with Real ONNX Checkpoint (`test_phase7_live_camera.py`):** Live session start/stop, JPEG frame inference via `yolo11s-fire-v1.onnx`, `CameraDetection` persistence, invalid file rejection, and verification that 0 automatic `Incident` or `Alert` records are created.
- **Verified with Mocked Browser Media (`LiveMonitoringPage.test.tsx`):** Camera permission denial handling, stream start/stop, and `MediaStreamTrack.stop()` cleanup.
- **Not Verified Automatically:** Physical browser webcam capture in Chrome (automated Chrome debugging `DevToolsActivePort` is unavailable in this environment) and live physical RTSP camera streaming (`opencv-python` not installed and no physical IP camera attached).
