# AMBER Phase 7 — Camera Configuration Guide

## 1. Browser Webcam Setup

1. Open **Live Monitoring** in the AMBER sidebar.
2. Select a camera device (or default browser camera).
3. Enter `Camera ID`, `Camera Name`, and sampling rate (`0.5`, `1.0`, or `2.0` FPS).
4. Optionally enter manual WGS 84 `Latitude` and `Longitude` (never auto-invented).
5. Choose DB persistence policy: `Persist fire/smoke detections only` (recommended) or `Persist all sampled frames`.
6. Click **Start Monitoring** and grant browser camera permission. Click **Stop Monitoring** to release tracks and end the session.

## 2. Optional RTSP / IP Camera Configuration

- Check adapter readiness via `GET /api/v1/cv/rtsp/status`.
- If `opencv-python` is installed in `amber/backend/.venv`, connect a stream via `POST /api/v1/cv/rtsp/start` with `stream_id` and `rtsp_url`. Embedded credentials are redacted before logging or returning status.

## 3. Optional Scheduled FIRMS Polling

- Set `FIRMS_POLL_INTERVAL_MINUTES=<minutes>` (e.g., `60`) in `amber/.env` to enable non-overlapping background NASA FIRMS polling. Leave at `0` (default) to disable automatic polling.
