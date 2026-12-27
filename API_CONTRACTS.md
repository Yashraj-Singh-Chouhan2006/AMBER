# AMBER — API Contracts (v1)

**Base URL:** `/api/v1`  
**Content-Type:** `application/json`  
**Timestamps:** ISO 8601 UTC (e.g., `2026-11-07T06:16:00Z`)

---

## 1. Standard Error Format

All `4xx` and `5xx` errors return a consistent JSON envelope:

```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "Incident 'abc-123' was not found.",
    "details": null
  }
}
```

Validation errors (`422 Unprocessable Entity`) include field-level details in `error.details`.

---

## 2. Health Check

### `GET /api/v1/health`
Returns service and database connectivity status.

**Response `200 OK`:**
```json
{
  "status": "ok",
  "service": "amber-backend",
  "version": "0.1.0",
  "database": "connected",
  "timestamp": "2026-12-16T17:15:00Z"
}
```

---

## 3. Incidents

### `GET /api/v1/incidents`
List incidents ordered by `last_updated_at` descending.

**Query Parameters:**
- `status` (optional): `open` | `monitoring` | `verified` | `contained` | `closed` | `false_alarm`
- `severity` (optional): `low` | `medium` | `high` | `critical`
- `limit` (optional, default `50`, max `200`)
- `offset` (optional, default `0`)

**Response `200 OK`:** `IncidentRead[]`

### `GET /api/v1/incidents/{incident_id}`
Retrieve a single incident by ID. Returns `404` if not found.

### `POST /api/v1/incidents`
Create a new incident record.

**Request Payload (`IncidentCreate`):**
```json
{
  "title": "Simulated Thermal Cluster near Hazira Industrial Zone",
  "latitude": 21.1161,
  "longitude": 72.6331,
  "verification_status": "unverified",
  "severity": "medium",
  "confidence": 0.68,
  "incident_status": "open",
  "supporting_evidence": {
    "source": "demo_seed",
    "notes": "Sample record for Phase 0 UI verification"
  },
  "is_simulated": true
}
```

**Validation Rules:**
- `title`: non-empty string, 3–200 chars.
- `latitude`: float in `[-90.0, 90.0]`.
- `longitude`: float in `[-180.0, 180.0]`.
- `confidence`: float in `[0.0, 1.0]`.
- `verification_status`: `unverified` | `pending` | `verified` | `disputed`.
- `severity`: `low` | `medium` | `high` | `critical`.
- `incident_status`: `open` | `monitoring` | `verified` | `contained` | `closed` | `false_alarm`.

**Response `201 Created` (`IncidentRead`):**
Includes `id`, `first_detected_at`, `last_updated_at`, and all validated fields.

---

## 4. Detection Events

### `GET /api/v1/detections`
List detection events ordered by `detected_at` descending.

**Query Parameters:**
- `source_type` (optional): `firms_viirs` | `cv_camera` | `iot_sensor` | `manual`
- `limit` (optional, default `50`, max `200`)
- `offset` (optional, default `0`)

### `POST /api/v1/detections`
Ingest a normalized detection event.

**Request Payload (`DetectionEventCreate`):**
```json
{
  "source_type": "firms_viirs",
  "latitude": 22.7196,
  "longitude": 75.8577,
  "detected_at": "2026-11-07T06:18:00Z",
  "confidence": 0.75,
  "evidence": {
    "bright_ti4": 341.78,
    "bright_ti5": 296.73,
    "frp": 45.76
  },
  "metadata": {
    "satellite": "N21",
    "daynight": "D",
    "dataset_file": "J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt"
  },
  "processing_status": "received",
  "is_simulated": true
}
```

**Validation Rules:**
- `source_type`: `firms_viirs` | `cv_camera` | `iot_sensor` | `manual`.
- `latitude`: `[-90.0, 90.0]`, `longitude`: `[-180.0, 180.0]`.
- `confidence`: `[0.0, 1.0]`.
- `detected_at`: valid ISO 8601 datetime (normalized to UTC).

**Response `201 Created` (`DetectionEventRead`):**
Includes `id` and `received_at` (server UTC timestamp).

---

## 5. Alerts

### `GET /api/v1/alerts`
List alerts ordered by `created_at` descending.

### `POST /api/v1/alerts`
Create a provisional alert linked to an existing `incident_id`.

**Request Payload (`AlertCreate`):**
```json
{
  "incident_id": "<uuid>",
  "alert_level": "level_1_watch",
  "message": "Provisional thermal anomaly near industrial zone. Operator verification requested."
}
```

**Validation Rules:**
- `incident_id`: must reference an existing incident (`404` if missing).
- `alert_level`: `level_0_info` | `level_1_watch` | `level_2_verified` | `level_3_emergency`.
- `message`: non-empty string, 5–1000 chars.
- `approval_status` defaults to `pending_approval` (public emergency alerts cannot be auto-approved).
- `delivery_status` defaults to `not_sent`.

**Response `201 Created` (`AlertRead`)**

---

## 6. Dashboard Summary

### `GET /api/v1/dashboard/summary`

### `GET /api/v1/satellite/files`
Lists `.txt` and `.csv` dataset filenames available in the allowlisted `RAW_DATA_DIR`.

### `POST /api/v1/satellite/ingest`
Ingests an allowlisted local NASA FIRMS file idempotently. Arbitrary paths and directory traversal (`..`, `/`, `\`) are rejected (`400`/`403`).

**Request Payload (`SatelliteIngestRequest`):**
```json
{
  "filename": "J2_VIIRS_C2_South_Asia_VJ214IMGTDL_NRT_2026311.txt",
  "create_detection_events": true,
  "detection_india_only": true
}
```

**Response `201 Created` (`IngestionRunRead`):**
Includes `total_rows`, `valid_rows`, `india_rows`, `outside_india_rows`, `duplicate_rows`, `updated_rows`, `malformed_rows`, `created_detections`, and `error_summary`.

### `POST /api/v1/satellite/ingest/firms`
Fetches live NOAA-21 VIIRS active-fire observations (`VIIRS_NOAA21_NRT`) for the India bounding box (`68.0,6.0,97.5,37.5`) from NASA's official FIRMS Area API (`https://firms.modaps.eosdis.nasa.gov/api/area/csv`) using `FIRMS_MAP_KEY` from environment configuration, normalizes single-letter confidence codes (`l`/`n`/`h` to `low`/`nominal`/`high` while preserving raw source records), and ingests via the shared idempotent pipeline.

**Request Payload (`FirmsLiveIngestRequest`, optional body):**
```json
{
  "day_range": 1,
  "date": null,
  "create_detection_events": true,
  "detection_india_only": true
}
```
- `day_range`: integer `1..5` (default `1`).
- `date`: optional `YYYY-MM-DD` start date.

**Response `201 Created` (`FirmsLiveIngestResponse`):**
Returns `source`, `requested_day_range`, `requested_date`, `downloaded_count`, `ingested_count`, `duplicate_count`, `updated_count`, `rejected_count`, `india_count`, `outside_india_count`, `created_detections`, `ingestion_run_id`, `status`, and `ingested_at`. Never exposes `FIRMS_MAP_KEY`.

**Verified Live Run (`2026-12-27`, `day_range=1`):**
Downloaded `383` rows (`246` within India, `137` outside India), ingested `383` new observations (`0` duplicates, `0` rejected), and created `246` `DetectionEvent` records (`IngestionRun` `80d10af7-fae8-4d7b-bd8c-3c6def015afe`, `status="completed"`).

### `GET /api/v1/satellite/observations`
List persisted satellite observations with optional filters:
- `start_date`, `end_date` (`YYYY-MM-DD`)
- `within_india` (`true` | `false`)
- `confidence` (`low` | `nominal` | `high`)
- `min_frp` (float `>= 0`)
- `min_lat`, `max_lat`, `min_lon`, `max_lon`
- `limit` (`1..5000`, default `100`), `offset`

### `GET /api/v1/satellite/observations/{observation_id}`
Retrieve a single satellite observation including its full `raw_record` JSON provenance.

### `GET /api/v1/satellite/stats`
Returns aggregate counts (`total_observations`, `india_observations`, `outside_india_observations`, `linked_detection_events`), `avg_frp_mw`, `max_frp_mw`, `confidence_breakdown`, and `recent_ingestion_runs`.


### `GET /api/v1/dashboard/summary`
Aggregated operational summary for the dashboard.

**Response `200 OK`:**
```json
{
  "total_incidents": 3,
  "active_incidents": 3,
  "total_detections": 4,
  "total_alerts": 2,
  "pending_alerts": 2,
  "simulated_incidents": 3,
  "severity_breakdown": {
    "low": 1,
    "medium": 1,
    "high": 1,
    "critical": 0
  },
  "source_breakdown": {
    "firms_viirs": 2,
    "cv_camera": 1,
    "iot_sensor": 1,
    "manual": 0
  }
}
```

---

## 7. Satellite Intelligence (Phase 1)
