# AMBER Task A1 — CV API Contract (`/api/v1/cv/*`)

**Base Prefix:** `/api/v1/cv`  
**Error Envelope:** Standard AMBER `{ "error": { "code", "message", "details" } }`

---

## 1. Endpoints

| Method & Path | Purpose | Status Codes |
|---|---|---|
| `GET /api/v1/cv/health` | CV runtime & checkpoint readiness | `200` |
| `GET /api/v1/cv/models` | List configured model manifests (`models/configs/*.json`) | `200` |
| `POST /api/v1/cv/detect` | Image fire/smoke inference + optional `CameraDetection` persistence | `200`, `400`, `422`, `503`, `504` |
| `GET /api/v1/cv/detections` | List persisted `CameraDetection` records (`camera_id`, `predicted_class`, `limit`, `offset`) | `200` |
| `GET /api/v1/cv/detections/{id}` | Retrieve single `CameraDetection` record | `200`, `404` |
| `POST /api/v1/cv/detect/image` | Image-only preview/persistence endpoint | `200`, `400`, `422`, `503` |
| `POST /api/v1/cv/detect/video` | Video clip frame-sampled inference | `200`, `400`, `422`, `503` |

---

## 2. `POST /api/v1/cv/detect` Request & Response

* **Multipart Form Inputs:**
  * `file` (required): image (`.jpg`, `.jpeg`, `.png`, `.webp`, `<= 10 MB`)
  * `camera_id` (optional string)
  * `latitude` (optional float `[-90, 90]`), `longitude` (optional float `[-180, 180]`)
  * `captured_at` (optional ISO 8601 UTC timestamp; `422 INVALID_TIMESTAMP` if malformed)
  * `source_metadata` (optional JSON object string; `422 INVALID_METADATA` if malformed)
  * `persist` (bool, default `true`), `is_simulated` (bool, default `false`)
* **Response (`CVDetectResponse`):**
  * `detection_id`, `source_type="cv_camera"`, `model_name`, `model_version`, `runtime_backend`, `predicted_class` (`"fire" | "smoke" | "none"`), `raw_confidence`, `detections[]` (`label`, `confidence`, `bbox_xyxy`, `bbox_norm`), `image_width`, `image_height`, `inference_duration_ms`, `processed_at` (UTC), `captured_at` (UTC), `camera_id`, `latitude`, `longitude`, `processing_status`, `confidence_note`, `persisted_detection_event_id`.
