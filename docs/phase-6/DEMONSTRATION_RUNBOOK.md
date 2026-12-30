# AMBER Phase 6 — Demonstration Runbook

## 1. Evidence Provenance Distinction

During any live demonstration, clearly distinguish:
- **Actual Satellite Observations:** NASA FIRMS NOAA-21 VIIRS records (`within_india` polygon-filtered; not confirmed fires).
- **Candidate Camera Detections:** YOLO11s ONNX predictions (`raw_confidence` is uncalibrated).
- **Spatial-Temporal Correlations:** Provisional associations only; never fire confirmations.
- **Simulated Demo Records:** Explicitly tagged `is_simulated=true` (`[SIMULATED]` prefix).
- **Operator-Verified Incidents:** Created and transitioned explicitly by an operator with audit attribution.

## 2. Step-by-Step Demonstration Flow

1. **Health & Readiness:** Verify `GET /api/v1/health` (`200 ok`) and `GET /api/v1/ready` (`200 ready`).
2. **Overview & India Map:** Show the `121,583` ingested FIRMS observations (`80,979` within India), filter by date `2026-12-27`, India boundary, and confidence (`high`/`nominal`/`low`), and open an observation detail inspector.
3. **CV Detection:** Upload a test fire/smoke image on the **CV Detection** page; verify bounding boxes, raw uncalibrated confidence disclaimer, and `CameraDetection` persistence.
4. **Correlation View:** Open **Evidence Correlation** and show how spatial (`10 km`) and temporal (`180 min`) thresholds prevent false matches across non-overlapping dates.
5. **Unified Evidence Investigation & Incident Lifecycle:** In **Incident Monitoring**, select evidence records, create an operator-reviewed incident, transition its lifecycle status (`open → monitoring`), add notes, and inspect the append-only **Audit Trail**.
6. **Alert Authorization:** In **Alerts & Response**, create a provisional alert for an incident, execute **Authorize Approval** and **Record Internal Issuance**, and inspect the alert **Audit Trail** (no external SMS/email dispatch).
