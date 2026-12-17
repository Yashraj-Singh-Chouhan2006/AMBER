# AMBER — Technical Requirements Document (TRD)

**Project:** AMBER — AI-Powered Real-Time Multi-Source Fire Detection & Early Warning System  
**Version:** 0.1.0 (Phase 0 Foundation)

---

## 1. Technology Stack

| Layer | Phase 0 Implemented | Planned / Future |
|---|---|---|
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, Leaflet (`react-leaflet`) | WebSocket live updates, Vitest + React Testing Library |
| **Backend** | Python, FastAPI, Pydantic v2, SQLAlchemy 2.x, Uvicorn | Celery + Redis/RabbitMQ for async ingestion |
| **Database** | SQLite (`amber.db`, UTC timestamps) | PostgreSQL + PostGIS |
| **Data & Geospatial** | Pandas, NumPy, GeoPandas, Shapely (`EPSG:4326` / Natural Earth 1:10m polygon filter) | Advanced spatial joins & raster Land Cover integration |
| **AI / ML** | Service interfaces & `models/` directory structure | PyTorch, Ultralytics (YOLO), Scikit-learn |
| **IoT** | Service interface for ESP32 sensor events | MQTT broker integration (Mosquitto / EMQX) |
| **Testing** | Pytest, FastAPI `TestClient` | Frontend component tests, E2E smoke suite |
| **VCS** | Git, GitHub | CI workflows |

---

## 2. System Architecture

AMBER follows a layered monorepo architecture with strict separation between:
1. **Presentation Layer (`frontend/`):** React SPA communicating exclusively via versioned REST endpoints (`/api/v1/*`).
2. **API Layer (`backend/app/api/v1/`):** FastAPI routers handling HTTP validation, status codes, dependency injection, and response serialization.
3. **Domain / Service Layer (`backend/app/services/`):** Six independent modules (`satellite`, `computer_vision`, `iot`, `intelligence`, `geospatial`, `emergency_response`) behind clean Python interfaces.
4. **Data Access Layer (`backend/app/models/` & `backend/app/database/`):** SQLAlchemy ORM models and session management.

---

## 3. Module Architecture

| Module | Package Path | Phase 0 Status | Planned Responsibility |
|---|---|---|---|
| **Satellite Intelligence** | `app/services/satellite/` | Implemented (`firms_ingestor.py`, `ingestion_service.py`) | Multi-date persistence & scheduled polling |
| **Computer Vision** | `app/services/computer_vision/` | Abstract detector interface | Fire/smoke image & video inference via Ultralytics/PyTorch |
| **IoT Intelligence** | `app/services/iot/` | Abstract sensor ingestion interface | ESP32 telemetry validation, threshold anomaly detection, MQTT bridge |
| **Incident Intelligence** | `app/services/intelligence/` | Basic CRUD & event creation support | Spatiotemporal correlation, provenance, confidence & severity scoring |
| **Geospatial Intelligence** | `app/services/geospatial/` | Implemented (`india_boundary.py` boundary-inclusive polygon filter) | Facility proximity, PostGIS spatial queries, provisional impact zones |
| **Emergency Response** | `app/services/emergency_response/` | Basic alert creation & status tracking | Severity policy, duplicate suppression, operator approval, notification dispatch |

---

## 4. Backend Architecture

```text
backend/app/
├── main.py              # FastAPI app factory, CORS, exception handlers, lifespan DB init
├── core/
│   ├── config.py        # Pydantic Settings reading .env
│   ├── logging.py       # Structured logging setup
│   └── exceptions.py    # Domain exceptions & global HTTP error handlers
├── database/
│   └── session.py       # SQLAlchemy engine, SessionLocal, Base, get_db dependency
├── models/
│   └── domain.py        # DetectionEvent, Incident, Alert ORM models (UTC timestamps, indexes)
├── schemas/
│   ├── common.py        # ErrorResponse, Pagination/Health schemas
│   ├── detection.py     # DetectionEventCreate, DetectionEventRead
│   ├── incident.py      # IncidentCreate, IncidentUpdate, IncidentRead
│   ├── alert.py         # AlertCreate, AlertRead
│   └── dashboard.py     # DashboardSummaryRead
├── api/v1/
│   ├── router.py        # Aggregates v1 routers
│   ├── health.py        # GET /api/v1/health
│   ├── incidents.py     # GET/POST /api/v1/incidents, GET /api/v1/incidents/{id}
│   ├── detections.py    # GET/POST /api/v1/detections
│   ├── alerts.py        # GET/POST /api/v1/alerts
│   └── dashboard.py     # GET /api/v1/dashboard/summary
└── services/            # Modular business logic & external integration boundaries
```

---

## 5. Frontend Architecture

```text
frontend/src/
├── main.tsx             # React root
├── App.tsx              # Route/page state & main layout shell
├── layouts/             # DashboardLayout (Sidebar + TopBar)
├── pages/
│   ├── OverviewPage.tsx           # Summary cards, map preview, recent incidents, alert panel
│   └── IncidentMonitoringPage.tsx # Full interactive Leaflet map, filters, incident creation modal/form
├── components/
│   ├── Sidebar.tsx
│   ├── SummaryCards.tsx
│   ├── IncidentMap.tsx
│   ├── IncidentTable.tsx
│   ├── AlertPanel.tsx
│   ├── CreateIncidentModal.tsx
│   └── StatusBadge.tsx
├── services/            # Typed fetch client (api.ts) targeting /api/v1
├── hooks/               # Custom data-fetching hooks (useDashboardData, etc.)
├── types/               # TypeScript interfaces synchronized with Pydantic schemas
└── utils/               # Formatting, severity colour mapping, date helpers
```

---

## 6. Database Design

All timestamps are stored in **UTC**. Primary keys use string UUIDs (`String(36)`) for portability across SQLite and PostgreSQL.

1. **`detection_events`**: `id`, `source_type` (indexed), `latitude`, `longitude`, `detected_at` (indexed), `received_at`, `confidence`, `evidence` (JSON), `metadata_json` (JSON, exposed as `metadata` in API), `processing_status` (indexed), `is_simulated` (boolean flag to distinguish demo records).
2. **`incidents`**: `id`, `title`, `latitude`, `longitude`, `first_detected_at` (indexed), `last_updated_at`, `verification_status` (indexed), `severity` (indexed), `confidence`, `incident_status` (indexed), `supporting_evidence` (JSON), `is_simulated` (boolean).
3. **`alerts`**: `id`, `incident_id` (FK -> `incidents.id`, indexed), `alert_level` (indexed), `message`, `approval_status` (indexed), `approved_by`, `approved_at`, `delivery_status`, `created_at` (indexed).

4. **`ingestion_runs`**: `id`, `source_file` (indexed), `started_at`, `completed_at`, `status`, `total_rows`, `valid_rows`, `india_rows`, `outside_india_rows`, `duplicate_rows`, `updated_rows`, `malformed_rows`, `created_detections`, `error_summary` (JSON).
5. **`satellite_observations`**: `id`, `observation_hash` (unique, indexed — SHA-256 of normalized `satellite|acquired_at_utc|lat5|lon5` excluding `version`), `ingestion_run_id` (FK -> `ingestion_runs.id`), `detection_event_id` (nullable unique FK -> `detection_events.id`), `satellite`, `latitude`, `longitude`, `bright_ti4`, `bright_ti5`, `frp`, `raw_confidence` (`low`/`nominal`/`high`), `acquired_at` (UTC, indexed), `daynight`, `scan`, `track`, `version`, `within_india` (indexed), `source_file`, `processing_status`, `raw_record` (JSON), `ingested_at` (UTC).

*Confidence note:* `SatelliteObservation.raw_confidence` preserves the categorical FIRMS value verbatim. When creating a linked `DetectionEvent` (for `within_india=True` rows), `DetectionEvent.confidence` uses an uncalibrated Phase 1 heuristic (`low->0.30`, `nominal->0.60`, `high->0.90`) with an explicit `confidence_note` in `metadata_json`.

*Future PostgreSQL + PostGIS migration:* Add `geometry(Point, 4326)` / `geometry(Polygon, 4326)` columns with GIST spatial indexes via Alembic migrations.

---

## 7. API Design

- Versioned under `/api/v1`.
- Strict Pydantic v2 validation (`latitude` in `[-90, 90]`, `longitude` in `[-180, 180]`, `confidence` in `[0.0, 1.0]`).
- Standardized error envelope: `{"error": {"code": "...", "message": "...", "details": ...}}`.
- ORM models are never returned directly; all responses pass through `from_attributes=True` Pydantic schemas.

---

## 8. Data Flow (Phase 0 vs. Target)

- **Phase 0:** Client / Seeder -> `POST /api/v1/detections` or `POST /api/v1/incidents` -> Pydantic validation -> SQLAlchemy -> SQLite -> `GET /api/v1/dashboard/summary` & `GET /api/v1/incidents` -> React + Leaflet UI.
- **Target (Phases 1–5):** FIRMS / YOLO / ESP32 -> Normalization & India Polygon Filter -> `DetectionEvent` -> Correlation Engine -> `Incident` -> Geospatial Risk & Impact Assessment -> Emergency Response Agent -> Operator Approval -> Notification Gateway & Audit Log.

---

## 9. AI/ML Integration Strategy

- **No training in Phase 0.**
- Computer Vision models (Ultralytics YOLO / PyTorch) will sit behind `BaseFireDetector` in `services/computer_vision/` so architectures can be swapped and benchmarked without changing API contracts.
- Tabular/multimodal hotspot classification (Scikit-learn Random Forest baseline + PyTorch deep-learning model) will consume engineered features (FRP, `bright_ti4`, `bright_ti5`, land cover, OSM facility distance, persistence) only after multi-date reference labels are assembled.

---

## 10. Geospatial Architecture

- Coordinates use **WGS 84 (EPSG:4326)** (`latitude`, `longitude`).
- **India Boundary Filtering Rule:** South Asia FIRMS files contain observations outside India (e.g., Thailand, Myanmar, Pakistan). Phase 1 **must** filter using a verified India boundary polygon (GeoJSON/Shapefile via GeoPandas/Shapely), never a rough lat/lon bounding box.
- Automatically generated impact zones must be tagged `provisional_area_of_concern` and never presented as official evacuation boundaries.

---

## 11. IoT Architecture

- ESP32 nodes publish JSON telemetry (`device_id`, `latitude`, `longitude`, `temperature_c`, `smoke_ppm`, `timestamp`).
- Phase 0 defines the `IoTSensorPayload` contract and ingestion service interface; Phase 4 adds an MQTT subscriber/webhook bridge and configurable threshold rules.

---

## 12. Security Requirements

- No secrets or API keys in code; all configuration loaded from `.env` via `pydantic-settings`.
- Input validation on all endpoints; CORS restricted to configured frontend origins.
- Future phases: JWT/RBAC for operator vs. approver roles, rate limiting, TLS in transit, and PII minimization for alert recipients.

---

## 13. Error Handling & Logging

- **Error Handling:** Custom `AMBERException` hierarchy mapped to consistent JSON error responses (`400`, `404`, `422`, `500`). Unhandled exceptions log full tracebacks server-side and return a safe `500` envelope without leaking internals.
- **Logging:** Python `logging` configured in `core/logging.py` with structured key-value formatting (`timestamp`, `level`, `logger`, `message`, `request_id`/context).

---

## 14. Testing

- Backend: `pytest` with an isolated in-memory or temporary SQLite test database and FastAPI `TestClient`.
- Frontend: TypeScript type-checking (`tsc --noEmit`), production build verification (`vite build`), and component tests (Vitest/RTL planned as frontend grows).

---

## 15. Deployment Architecture

- **Phase 0 (Local Dev):** Uvicorn serving FastAPI on `http://127.0.0.1:8000` and Vite dev server on `http://localhost:5173` (with API proxy or CORS).
- **Future Production:** Dockerized FastAPI + Uvicorn/Gunicorn workers, Nginx/static CDN for React build, PostgreSQL + PostGIS, Redis + Celery workers, and MQTT broker.
