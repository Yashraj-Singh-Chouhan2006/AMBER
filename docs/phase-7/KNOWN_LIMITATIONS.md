# AMBER Phase 7 — Known Limitations

1. **Physical Browser Webcam Not Auto-Tested in Chrome:** `DevToolsActivePort` remote debugging is unavailable on this machine, so real hardware webcam capture in `LiveMonitoringPage` must be verified manually by the operator in Chrome/Edge at `http://127.0.0.1:5173/`.
2. **RTSP Backend Optional (`cv2` Not Installed):** `opencv-python` is not installed in `amber/backend/.venv` and no physical IP camera is attached; `/api/v1/cv/rtsp/start` returns `503 RTSP_BACKEND_UNAVAILABLE` until `opencv-python` is installed.
3. **In-Memory Session Registry:** Live session metadata (`LiveSessionManager`) is held in process memory and resets on backend restart (persisted `CameraDetection` records remain in SQLite).
4. **Candidate Observations Only:** Continuous detections are uncalibrated AI predictions and never automatically confirm wildfires or issue alerts.
