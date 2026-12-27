# AMBER Task A1 — CV Evidence Storage Architecture

**Table:** `camera_detections` (`CameraDetection` ORM model in `backend/app/models/domain.py`)

---

## 1. Separation from Phase 1 Satellite Records

* `CameraDetection` is stored in its own `camera_detections` table, completely separate from `satellite_observations`, `satellite_observation_revisions`, and FIRMS-derived `detection_events`.
* No Phase 1 tables (`satellite_observations`, `incidents`, `alerts`, `ingestion_runs`) were modified.
* When `latitude` and `longitude` are supplied and `persist=true`, a linked `DetectionEvent(source_type="cv_camera")` is also created and referenced via `CameraDetection.detection_event_id` (`SET NULL` on delete).

---

## 2. Why Image Binaries Are Not Stored in SQLite

* Raw image bytes are **not** stored as BLOBs in SQLite to prevent database bloat and keep query latency low (matching Phase 1's lightweight row design).
* Instead, `image_reference` stores `<filename>#sha256:<16-hex-prefix>` along with `image_width`, `image_height`, and `detections_json` (bounding boxes + raw scores).

---

## 3. Stored Fields (`camera_detections`)

* Identity & Provenance: `id`, `detection_event_id`, `source_type`, `camera_id`, `image_reference`, `source_metadata`, `is_simulated`
* Spatial & Temporal (UTC): `latitude`, `longitude` (`ix_camera_detections_coords`), `captured_at`, `processed_at`
* Model & Inference: `model_name`, `model_version`, `runtime_backend`, `predicted_class`, `raw_confidence`, `detections_json`, `image_width`, `image_height`, `inference_duration_ms`, `processing_status`
