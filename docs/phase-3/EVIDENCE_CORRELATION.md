# AMBER Phase 3 — Satellite–Camera Evidence Correlation

**Scope:** Software-only spatial-temporal correlation between NASA FIRMS VIIRS `SatelliteObservation`s and YOLO11s `CameraDetection`s (no IoT/ESP32/MQTT).

---

## 1. Architecture & Storage (`evidence_correlations`)

* **Model:** `EvidenceCorrelation` in `backend/app/models/domain.py` with `UniqueConstraint("satellite_observation_id", "camera_detection_id", name="uq_sat_cam_correlation")` to prevent duplicate associations.
* **Service:** `backend/app/services/intelligence/correlation.py`:
  * Uses a SQLite bounding-box + datetime-range pre-filter followed by exact WGS-84 Haversine distance (`distance_km <= spatial_radius_km`) and `|t_cam - t_sat|` (`time_delta_minutes <= temporal_window_minutes`).
  * Computes a heuristic `association_score` in `[0, 1]` from spatial closeness, temporal closeness, and source quality (`CORRELATION_SAFETY_NOTE`: **provisional association only; not a fire probability**).
* **Observed Model Limitation:** `CameraDetection.latitude`, `longitude`, and `captured_at` are optional at upload time. Detections lacking valid finite coordinates are safely skipped (`skipped_missing_coordinates`), and detections lacking `captured_at` fall back to `processed_at` (`timestamp_source="processed_at_fallback"`).

---

## 2. API Endpoints (`/api/v1/correlation/*`)

* `POST /api/v1/correlation/run` — Run correlation with configurable `spatial_radius_km`, `temporal_window_minutes`, `india_only`, `start_date`, `end_date`, `camera_id`.
* `GET /api/v1/correlation` — List persisted associations with date, source, and camera filters.
* `GET /api/v1/correlation/observation/{observation_id}` — Retrieve associations linked to a satellite or camera observation.
* `GET /api/v1/correlation/{correlation_id}` — Retrieve individual correlation detail + chronological `timeline[]`.

---

## 3. Safety Invariants

* Correlation **never** creates `Incident` or `Alert` records and **never** triggers public warnings.
* Satellite and camera evidence remain distinct records in all API and UI views.
