# AMBER Phase 7 — Live Detection API

## Endpoints (`/api/v1/cv/*`)

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/v1/cv/live/sessions/start` | Start a live monitoring session (`camera_id`, `camera_name`, `sampling_fps`, `persist_mode`, optional coordinates) |
| `POST` | `/api/v1/cv/live/sessions/{session_id}/stop` | Stop an active session and return frame/detection/error summary |
| `GET` | `/api/v1/cv/live/sessions` | List active and stopped live sessions |
| `GET` | `/api/v1/cv/live/sessions/{session_id}` | Retrieve status and metrics for a single session |
| `POST` | `/api/v1/cv/live/frame` | Submit a bounded JPEG/PNG/WEBP frame for YOLO11s ONNX inference and optional persistence |
| `GET` | `/api/v1/cv/live/events` | Server-Sent Events (`text/event-stream`) pushing live detection updates |
| `GET` | `/api/v1/cv/rtsp/status` | Report OpenCV availability and active redacted RTSP streams |
| `POST` | `/api/v1/cv/rtsp/start` | Connect an RTSP stream (`503` if OpenCV is not installed) |
| `POST` | `/api/v1/cv/rtsp/{stream_id}/stop` | Stop an RTSP stream and release resources |

All responses label detections as candidate observations requiring human verification and never automatically create `Incident` or `Alert` records.
