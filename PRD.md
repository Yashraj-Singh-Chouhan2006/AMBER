# AMBER — Product Requirements Document (PRD)

**Project:** AMBER — AI-Powered Real-Time Multi-Source Fire Detection & Early Warning System  
**Version:** 0.2.0 (Phase 1 — Satellite Intelligence Implemented)  
**Primary Deployment Focus:** India (extensible to international deployment)  
**Document Status:** Active Baseline

---

## 1. Executive Summary

AMBER is a modular, multi-source geospatial AI platform designed to detect potential fire incidents, distinguish accidental industrial fires from persistent thermal sources and natural/agricultural fires, correlate multi-source evidence, and support human-authorized emergency alerting.

In Phase 0 (current foundation), AMBER establishes a clean monorepo, versioned REST APIs, a persistent SQLite database schema, an interactive dark-themed geospatial dashboard, and an extensible service architecture that three undergraduate developers can build upon independently across six phases.

---

## 2. Problem Statement

Satellite thermal anomaly feeds such as NASA FIRMS (VIIRS/MODIS) detect heat worldwide in near-real time, but raw hotspot records **cannot identify what is burning**. Refineries, steel plants, power stations, gas flares, open-pit mines, agricultural crop burning, and wildfires all produce thermal signatures.

Treating every thermal hotspot as an emergency causes alert fatigue and wasted response resources, while missing an accidental industrial fire puts workers, nearby communities, and critical infrastructure at risk. AMBER addresses this gap by combining satellite thermal observations, land-cover context, infrastructure proximity, computer vision (CCTV/video), and IoT environmental sensors into a single auditable incident intelligence workflow.

---

## 3. Project Objectives

1. **Multi-Source Ingestion:** Ingest and normalize thermal anomaly records (NASA FIRMS NOAA-21 VIIRS), camera/video fire-smoke detections, and IoT (ESP32/MQTT) sensor events with full provenance.
2. **Source Classification & Persistence Analysis:** Distinguish industrial fires from wildfires, gas flares, mining activity, and agricultural burning using spatial context, temporal persistence, and ML/DL models (planned in Phases 1–3).
3. **Incident Correlation & Verification:** Group related detections into unified incidents with explicit verification status, provisional confidence, and supporting evidence.
4. **Geospatial Intelligence:** Filter observations to verified India geographic boundaries (polygon-based, not a rough bounding box) and visualize incidents and provisional areas of concern on an interactive map.
5. **Controlled Emergency Response:** Support operator-reviewed alert generation, severity levels, duplicate suppression, and delivery audit logging without autonomous public emergency broadcasting.

---

## 4. Target Users

| User Role | Needs & Responsibilities |
|---|---|
| **Control Room Operator** | Monitor incoming detections and incidents on a map, inspect source provenance, review provisional impact areas, and escalate or dismiss incidents. |
| **Incident Commander / Approver** | Review Level 2/3 alerts, verify evidence, and explicitly authorize or cancel notifications. |
| **Industrial Safety & Disaster Response Team** | Receive verified incident alerts with coordinates, severity, and context. |
| **Engineering / Research Team (AMBER Developers)** | Ingest datasets, benchmark CV/ML models, inspect data quality, and evaluate system latency and false-alert rates. |

---

## 5. Functional Requirements

### 5.1 Phase 0 (Implemented in Initial Skeleton)
- **FR-01:** Backend REST API (`/api/v1/health`, `/api/v1/incidents`, `/api/v1/detections`, `/api/v1/alerts`, `/api/v1/dashboard/summary`) with OpenAPI/Swagger documentation.
- **FR-02:** Persistent relational storage (SQLite via SQLAlchemy) for `DetectionEvent`, `Incident`, and `Alert` records with UTC timestamps.
- **FR-03:** Strict separation between internal database models and Pydantic API request/response schemas.
- **FR-04:** Interactive web dashboard with Overview and Incident Monitoring pages, Leaflet map, incident summary cards, recent incidents table, alert status panel, and clear distinction between real, simulated/sample, and unavailable data.
- **FR-05:** Configurable local dataset path and extensible FIRMS ingestion interface definition (without embedding large raw datasets in source control).

### 5.2 Phase 1 (Implemented — Satellite Intelligence)
- **FR-06:** Allowlisted NASA FIRMS NOAA-21 VIIRS CSV/TXT ingestion (`services/satellite/firms_ingestor.py` & `ingestion_service.py`), preserving raw records, categorical confidence (`low`, `nominal`, `high`), UTC timestamps, and source provenance.
- **FR-07:** Boundary-inclusive India polygon filtering (`services/geospatial/india_boundary.py`) using Natural Earth 1:10m country geometry (`EPSG:4326`), retaining all valid South Asia observations with `within_india` flags and configurable API filtering.
- **FR-08:** Deterministic observation identity (`observation_hash` excluding `version`) supporting idempotent re-ingestion and NRT-to-final updates without duplicate physical rows, plus auditable `IngestionRun` reports.
- **FR-09:** Satellite map layer, date/region/confidence filters, and detailed observation inspector in the React + Leaflet dashboard.

### 5.3 Planned Functional Requirements (Phases 2–6)
- **FR-10 (Phase 2):** Computer vision service (PyTorch/Ultralytics abstraction) for fire and smoke detection on images/video streams.
- **FR-11 (Phase 3):** Spatiotemporal incident correlation engine, persistence scoring, and multi-class hotspot classification.
- **FR-12 (Phase 4):** ESP32/MQTT environmental sensor ingestion and threshold anomaly detection.
- **FR-13 (Phase 5):** PostGIS spatial queries, infrastructure proximity analysis, provisional impact-area estimation, and notification channel integrations (SMS/WhatsApp/FCM/Email) with mandatory human approval for public warnings.

---

## 6. Non-Functional Requirements

- **Modularity:** Independent backend service modules (`satellite`, `computer_vision`, `iot`, `intelligence`, `geospatial`, `emergency_response`) communicating through typed interfaces.
- **Reproducibility:** Environment-based configuration (`.env`), pinned dependencies, preserved raw datasets, and explicit provenance metadata.
- **Reliability & Auditability:** UTC timestamps everywhere, structured JSON/key-value logging, explicit error responses, and immutable alert approval/delivery records (planned full audit trail in Phase 5).
- **Accessibility for Undergraduate Team:** Clear folder boundaries so three developers can work in parallel with minimal merge conflicts.
- **Safety:** Public emergency warnings must never be issued autonomously from AI confidence alone; automatically computed zones must be labelled **provisional**, not official evacuation boundaries.

---

## 7. Core Modules

1. **Satellite Intelligence (`services/satellite`)** — FIRMS NOAA-21 VIIRS parsing, normalization, validation, India polygon filtering, FRP/thermal feature extraction, persistence analysis.
2. **Computer Vision (`services/computer_vision`)** — Model-agnostic fire/smoke inference wrapper (Ultralytics/PyTorch) producing standardized `DetectionEvent` payloads.
3. **IoT Intelligence (`services/iot`)** — ESP32/MQTT sensor ingestion, configurable threshold checks, anomaly event generation.
4. **Incident Intelligence Engine (`services/intelligence`)** — Spatiotemporal correlation, provenance tracking, provisional confidence, severity assessment, lifecycle management.
5. **Geospatial Intelligence (`services/geospatial`)** — Verified India boundary filtering, facility proximity, spatial queries, provisional areas of concern, future PostGIS migration.
6. **Emergency Response (`services/emergency_response`)** — Alert generation, severity policy, duplicate suppression, operator approval workflow, notification gateway abstraction, audit logs.

---

## 8. User Workflows

1. **System Health & Overview (Phase 0):** Operator opens the AMBER dashboard -> Frontend queries `/api/v1/dashboard/summary` and `/api/v1/incidents` -> Displays active counts, severity breakdown, map markers, and explicit sample/simulated data badges.
2. **Detection Ingestion & Incident Creation (Phase 0):** External script or test client posts a `DetectionEvent` to `POST /api/v1/detections` or creates an `Incident` via `POST /api/v1/incidents` -> Backend validates via Pydantic, persists to SQLite, and returns structured JSON.
3. **Alert Creation & Review (Phase 0+):** Operator or service creates a provisional alert linked to an incident via `POST /api/v1/alerts` (`approval_status=pending_approval`) -> Alert appears in the Alert Status Panel for operator review.

---

## 9. MVP Scope (Academic Prototype)

- Working FastAPI + SQLite backend with Incident, DetectionEvent, and Alert CRUD/ingestion endpoints.
- Working React + TypeScript + Tailwind + Leaflet dashboard connected to live backend APIs.
- Clearly labelled sample/demonstration incident seeding script (never presented as live satellite telemetry).
- Verified India polygon filtering and NOAA-21 VIIRS ingestion pipeline (Phase 1).
- Safe end-to-end demonstration with simulated incidents and consenting test recipients (no live public broadcasting).

---

## 10. Out-of-Scope Features

- Autonomous public emergency broadcasting (Cell Broadcast / NDMA SACHET live integration requires official government/telecom authorization).
- Training the five-class satellite classifier during Phase 0 setup (the single-day South Asia VIIRS file is unlabelled and insufficient on its own).
- Production Kubernetes/cloud multi-region orchestration in Phase 0.
- Treating circular distance buffers as official evacuation zones.

---

## 11. Success Criteria

- Clean local startup of both backend and frontend with documented commands.
- All Phase 0 unit and API integration tests passing via `pytest`.
- Database persistence verified across backend restarts.
- Zero hardcoded secrets, zero raw datasets committed to Git, and synchronized frontend/backend API contracts.

---

## 12. Risks and Limitations

- **Single-source ambiguity:** NASA FIRMS detects thermal anomalies, not fire causes; facility proximity is contextual evidence, not ground truth.
- **Label scarcity:** Supervised five-class classification requires multi-date observations and independently verified reference labels.
- **Boundary accuracy:** Rough lat/lon bounding boxes misclassify border regions in South Asia; a verified India polygon is mandatory.
- **Alerting liability:** Unverified automated alerts pose safety and regulatory risks; human-in-the-loop approval is enforced by design.

---

## 13. Future Enhancements

- Multi-sensor fusion (Sentinel-2, Landsat, SAR) for cloud-free and higher-resolution verification.
- Temporal deep-learning models (LSTM/Transformer) for persistence scoring.
- Live WebSocket event streaming to the operator console.
- PostgreSQL + PostGIS spatial database migration and Redis/Celery task queues.
