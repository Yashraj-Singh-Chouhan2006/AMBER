# AMBER — Phased Roadmap & Team Task Board

## Development Phases

- **Phase 0:** Foundation and project skeleton *(Completed)*
- **Phase 1:** NASA FIRMS satellite ingestion and geospatial visualization *(Completed)*
- **Phase 2:** Computer vision fire/smoke detection
- **Phase 3:** Multi-source incident intelligence and correlation
- **Phase 4:** IoT sensor integration
- **Phase 5:** Geospatial risk assessment and emergency-response workflow
- **Phase 6:** End-to-end integration, evaluation, and deployment

---

## Team Workstreams

- **Member A (Technical Lead):** Architecture, Backend Core, AI/ML, Satellite Intelligence, Integration, Code Review
- **Member B (Frontend):** React Dashboard, Leaflet Map Visualization, API Integration, UI Testing
- **Member C (Data/IoT):** Dataset Inspection, FIRMS Ingestion, India Boundary Filtering, IoT Integration, API Testing, Docs

---

## Task Board

| Task ID | Description | Workstream | Priority | Dependencies | Acceptance Criteria | Expected Output |
|---|---|---|---|---|---|---|
| **T0.1** | Establish monorepo, 8 core docs, FastAPI + SQLite skeleton, React + Leaflet dashboard | Member A / All | P0 | None | Backend & frontend run locally; `pytest` & `npm run build` pass | Working Phase 0 baseline |
| **T1.1** | Implement NASA FIRMS NOAA-21 VIIRS CSV/TXT parser & normalizer (`J2_VIIRS_C2_South_Asia_*.txt`) | Member C | P0 | T0.1 | Parses all 13 columns, validates coordinates, converts `acq_date`+`acq_time` to UTC, preserves provenance | **Done:** `services/satellite/firms_ingestor.py` + unit tests |
| **T1.2** | Implement verified India boundary polygon filter (GeoPandas/Shapely, no bounding-box fallback) | Member C | P0 | T1.1 | Accurately excludes non-India South Asia rows from `2026311.txt` | **Done:** `services/geospatial/india_boundary.py` + tests |
| **T1.3** | Add CLI/API batch ingestion endpoint for local FIRMS files & duplicate observation handling | Member A + C | P1 | T1.1, T1.2 | Re-running ingestion does not duplicate identical detections; persists to SQLite | **Done:** `scripts/ingest_firms.py`, `api/v1/satellite.py` + API tests |
| **T1.4** | Upgrade Leaflet map with satellite layer, region/date/confidence filters, and observation inspector | Member B | P1 | T0.1 | Map filters by region, date & confidence; clearly labels simulated vs. real FIRMS records | **Done:** `IncidentMap.tsx`, `SatelliteObservationInspector.tsx`, `IncidentMonitoringPage.tsx` |
| **T2.1** | Implement Ultralytics YOLO inference adapter behind `BaseFireDetector` interface | Member A | P1 | T0.1 | Accepts image/frame, extracts fire/smoke boxes & confidence, emits `DetectionEventCreate` | `services/computer_vision/yolo_detector.py` |
| **T2.2** | Add image upload / test inference endpoint & UI preview panel | Member A + B | P2 | T2.1 | Operator can test an image and inspect detections without blocking main loop | CV endpoint + UI panel |
| **T3.1** | Implement spatiotemporal clustering & multi-source correlation in `services/intelligence/` | Member A | P1 | T1.3 | Groups nearby FIRMS/CV/IoT events into single `Incident` with provenance | `services/intelligence/correlator.py` + tests |
| **T3.2** | Build temporal persistence scorer across multi-date FIRMS archives | Member C + A | P2 | T1.3 | Flags repeat hotspot locations across days without claiming cause | Persistence feature module |
| **T4.1** | Implement ESP32 HTTP/MQTT payload validator & configurable threshold anomaly detector | Member C | P1 | T0.1 | Rejects malformed readings; flags temp/smoke threshold breaches as `DetectionEvent` | `services/iot/sensor_processor.py` + tests |
| **T5.1** | Add operator alert approval/rejection endpoints & audit log table | Member A | P1 | T0.1 | Level 2/3 alerts require explicit approver action; records `approved_by` & timestamp | Alert approval API + tests |
| **T5.2** | Compute provisional impact area polygon (`provisional_area_of_concern`) and display on map | Member C + B | P2 | T1.2, T5.1 | Map renders labelled provisional zone with disclaimer | Geospatial impact service + map overlay |
| **T6.1** | End-to-end integration test suite, latency/false-alert evaluation report, and Dockerfiles | All | P2 | T3.1, T4.1, T5.1 | Reproducible E2E demo with simulated + real FIRMS replay | Evaluation report & deployment configs |
