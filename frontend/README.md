# AMBER Frontend

React + TypeScript + Vite + Tailwind CSS + Leaflet geospatial intelligence dashboard for **AMBER** (AI-Powered Real-Time Multi-Source Fire Detection & Early Warning System).

---

## Architecture & Design System

- **Palette & Typography:** Dark cartographic mission-control theme (`#090D13` canvas, `#101720` chrome, `#141C26` surface, `#253241` hairline borders, `#E7A93B` amber, `#45C99A` emerald, `#EF6262` red, `#65A8E8` blue) with `Space Grotesk`, `IBM Plex Sans`, and `IBM Plex Mono` (`tabular-nums`).
- **API Client (`src/services/api.ts`):** Typed REST client targeting `/api/v1` (proxied to `http://127.0.0.1:8000` in Vite dev mode or configured via `VITE_API_BASE_URL`).
- **State & Partial Resilience (`src/hooks/useAmberDashboard.ts`):** Uses `Promise.allSettled` so individual endpoint failures surface localized retry banners without blocking available telemetry.
- **Geospatial Map (`src/components/IncidentMap.tsx`):**
  - Default basemap: **Esri World Dark Gray** (`server.arcgisonline.com`, key-free), with switcher for **OSM Dark** (filtered OpenStreetMap) and **OpenStreetMap** (`tile.openstreetmap.org`, all with required attribution and no API keys).
  - Zoom-aware spatial grid clustering for dense NOAA-21 VIIRS observations (toggleable).
  - Layer toggles for VIIRS, Incidents (simulated vs. observed), CV Camera events and candidate CV detections, correlation links, and IoT Sensor detections.
  - Hover tooltips, selected-marker highlight rings, and India bounds reset.
- **Pages:**
  - `OverviewPage.tsx`: Summary KPIs, VIIRS telemetry bar, truncation notice, interactive geospatial map, observation inspector, alert feed (human-approval policy), and recent incidents.
  - `IncidentMonitoringPage.tsx`: Boundary, geographic zone preset, VIIRS confidence, date, minimum FRP, observation limit, incident severity/status/provenance filters, incident creation modal, and full `SatelliteObservationInspector` (including `raw_record` and `revisions`).
  - `SatelliteIntelligencePage.tsx`: Satellite KPIs, India vs. outside-India geographic distribution, FIRMS confidence distribution, FRP bucket analytics, UTC observation pass trends, allowlisted dataset browser, `POST /api/v1/satellite/ingest` workflow, and ingestion run history.
  - `DetectionEventsPage.tsx`: Multi-source detection stream (`GET /api/v1/detections`) with source-type and pagination query controls, processing status/provenance/confidence filters, and evidence/metadata inspector.
  - `AlertsResponsePage.tsx`: Provisional and approved alerts (`GET /api/v1/alerts`) with pagination, client-side level/approval/delivery filters, alert detail inspector, and read-only human-approval policy notice.
  - `CVDetectionPage.tsx`: Live CV inference workflow (`GET /api/v1/cv/health`, `GET /api/v1/cv/models`, `POST /api/v1/cv/detect`, `GET /api/v1/cv/detections`) with camera image upload, candidate bounding-box overlay, persisted camera detection filters, and an embedded Event Provenance tab (`CvEventProvenancePanel.tsx`, backed by `GET /api/v1/detections?source_type=cv_camera`) for derived camera source status and event payload inspection.
  - `CorrelationPage.tsx`: Provisional satellite–camera evidence correlation (`POST /api/v1/correlation/run`, `GET /api/v1/correlation`, `GET /api/v1/correlation/:id`) with map links, associated evidence pairs, and chronological evidence timeline.

---

## Commands

```powershell
cd frontend
npm.cmd install
npm.cmd run dev      # http://localhost:5173 (proxies /api -> http://127.0.0.1:8000)
npm.cmd test         # Vitest + React Testing Library
npm.cmd run lint     # Oxlint
npm.cmd run build    # tsc -b && vite build
```
