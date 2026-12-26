# AMBER — Frontend Requirements & API Integration Specification

Use this specification if building or redesigning the AMBER frontend in any 3rd-party UI tool (e.g., v0, Lovable, Bolt, Figma Make) so it aligns 100% with the existing FastAPI backend.

---

## 1. Core Pages & Navigation

1. **Overview Page (`/`)**
   * **KPI Summary Cards (4):** Active Incidents (with simulated count note), Detection Events (broken down by `firms_viirs`, `cv_camera`, `iot_sensor`), Pending Alerts, High/Critical Severity count.
   * **Satellite Telemetry Strip:** Total VIIRS observations (`121,200`), Inside India vs Outside India (`80,733` / `40,467`), Avg/Max FRP (MW), and categorical confidence breakdown (`high` / `nominal` / `low`).
   * **Display Limit Notice:** Clearly state when the map is capped at `limit=500` observations vs total matching records.
   * **Geospatial Map (Leaflet):** Plot actual VIIRS observations (`within_india=true` vs `within_india=false`), simulated incidents (`is_simulated=true`), and detection events.
   * **Alert Status Panel:** Show alerts with `alert_level`, `approval_status`, `delivery_status`, and human-approval requirement.
   * **Recent Incidents Table:** Latest incidents with severity, verification status, confidence, and simulated badge.

2. **Incident Monitoring & Geospatial Map Page**
   * **Interactive Filters:** `within_india` (`all` / `india` / `outside`), `confidence` (`all` / `high` / `nominal` / `low`), `start_date`, `end_date`, `min_frp`, `limit` (up to `500`), and incident `severity`/`status`.
   * **Create Incident Modal:** `POST /api/v1/incidents` (must require `is_simulated` flag for demo/manual entries).
   * **Satellite Observation Inspector Drawer/Panel:** Clicking a map marker calls `GET /api/v1/satellite/observations/{id}` and displays coordinates, `bright_ti4`, `bright_ti5`, `frp`, `raw_confidence`, `acquired_at` (UTC), `within_india`, `source_file`, `raw_record`, and immutable `revisions[]` history.

---

## 2. Mandatory Domain & Design Rules

* **Visual Direction:** Dark navy/charcoal geospatial intelligence dashboard (`#060913`–`#0f172a`), restrained amber/emerald/rose accents, `tabular-nums` for telemetry, no decorative clutter.
* **Actual vs Simulated:** Every simulated incident/detection (`is_simulated: true`) MUST carry a visible `[SIMULATED]` badge distinct from actual NASA FIRMS VIIRS observations.
* **Scientific Honesty:**
  * Display FIRMS `raw_confidence` categorically (`low`, `nominal`, `high`) — never as a calibrated probability percentage.
  * Never label raw VIIRS thermal anomalies as confirmed wildfires.
  * Public emergency alerts require operator approval (`approval_status`); never show autonomous public warning triggers.
* **States Required:** Loading skeleton/spinner, empty state, and explicit API error banner with retry button (including error handling if `GET /satellite/observations/{id}` fails).

---

## 3. FastAPI Backend Endpoints (`VITE_API_BASE_URL` = `/api/v1`, proxied to `http://127.0.0.1:8000`)

| Method & Path | Query / Body | Response Shape |
|---|---|---|
| `GET /api/v1/health` | — | `{ status, service, version, database, timestamp }` |
| `GET /api/v1/dashboard/summary` | — | `{ total_incidents, active_incidents, total_detections, total_alerts, pending_alerts, simulated_incidents, severity_breakdown, source_breakdown }` |
| `GET /api/v1/incidents` | `?status=&severity=` | `Incident[]` |
| `POST /api/v1/incidents` | `{ title, latitude, longitude, severity, confidence, is_simulated, ... }` | `Incident` |
| `GET /api/v1/detections` | — | `DetectionEvent[]` |
| `GET /api/v1/alerts` | — | `AlertItem[]` |
| `GET /api/v1/satellite/stats` | — | `{ total_observations, india_observations, outside_india_observations, linked_detection_events, avg_frp_mw, max_frp_mw, confidence_breakdown, recent_ingestion_runs }` |
| `GET /api/v1/satellite/observations` | `?within_india=&start_date=&end_date=&confidence=&min_frp=&limit=500` | `SatelliteObservation[]` |
| `GET /api/v1/satellite/observations/{id}` | — | `SatelliteObservationDetail` (includes `raw_record` and `revisions[]`) |
| `GET /api/v1/satellite/files` | — | `string[]` |
| `POST /api/v1/satellite/ingest` | `{ filename }` | `IngestionRun` |
| `GET /api/v1/cv/health` | — | `CVHealthStatus` (`ready` / `awaiting_model`) |
| `GET /api/v1/cv/models` | — | `CVModelInfo[]` |
| `POST /api/v1/cv/detect` | Multipart `file`, optional `camera_id`, `latitude`, `longitude`, `captured_at`, `persist`, `is_simulated` | `CVDetectResponse` (candidate detections + `UNCALIBRATED_CONFIDENCE_NOTE`) |
| `GET /api/v1/cv/detections` | `?camera_id=&predicted_class=&limit=&offset=` | `CameraDetectionRecord[]` |
| `GET /api/v1/cv/detections/{id}` | — | `CameraDetectionRecord` |
