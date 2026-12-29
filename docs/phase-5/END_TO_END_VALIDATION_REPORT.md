# AMBER Phase 5 — End-to-End System Validation Report

## 1. Database Integrity (`amber/backend/amber.db`)

- **`PRAGMA integrity_check`:** `ok`
- **`satellite_observations`:** `121,583` total (`80,979` within India, `40,604` outside India) — real NASA FIRMS NOAA-21 VIIRS archive + live `2026-12-27` ingestion (`383` rows).
- **`camera_detections`:** `2` records (YOLO11s ONNX inference).
- **`evidence_correlations`:** `0` records (temporal gap between `2026-12-26` camera records and `2026-12-27` satellite pass).
- **`incidents`:** `5` records (`4` simulated demo records + `1` operator-created `Fire in Indore` test incident linked to `3` evidence records).
- **`incident_evidence_links`:** `3` validated links.
- **`operator_audit_logs`:** `10` append-only audit records.
- **`alerts`:** `3` records (`approval_status` / `delivery_status` controlled by operator authorization).

## 2. End-to-End Workflow Verification Matrix

| Workflow Step | Status | Evidence |
|---|---|---|
| 1. FIRMS ingestion & storage | **Verified** | `121,583` `SatelliteObservation` rows (`PRAGMA integrity_check = ok`) |
| 2. Dashboard satellite display | **Verified** | `GET /api/v1/satellite/stats` & `/observations` return live `2026-12-27` rows |
| 3. Camera image inference | **Verified** | `test_real_yolo11s_onnx_inference_and_persistence` (`yolo11s-fire-v1.onnx`, SHA-256 verified) |
| 4. Camera detection persistence | **Verified** | `2` persisted `CameraDetection` records in SQLite |
| 5. Evidence correlation | **Partially Verified** | API & deduplication verified (`test_correlation_api.py`); `0` real pairs due to timestamp gap |
| 6. Unified evidence investigation | **Verified** | `GET /api/v1/evidence/investigate` (`200 OK`) + `IncidentInvestigationPanel` |
| 7. Evidence-linked incident creation | **Verified** | `Fire in Indore` (`c18d6d80-6518-4df8-ac51-1b9a0060a04b`) created with `3` validated links |
| 8. Incident lifecycle transitions | **Verified** | `test_phase4_incident_intelligence.py` + `7` audit entries on `Fire in Indore` |
| 9. Append-only audit history | **Verified** | `10` `OperatorAuditLog` records; `DELETE` rejected (`405`) |
| 10. Operator alert authorization | **Verified** | `POST /api/v1/alerts/{id}/authorize` (`approve`/`reject`/`issue_internal`) tested |
| 11. Internal alert issuance | **Verified** | `delivery_status = "internal_authorized"`, `issued_at` recorded; zero external dispatch |

## 3. Automated Test & Build Results

- **Backend (`pytest -v`):** `34 passed` (exit code `0`)
- **Frontend (`npm test -- --run`):** `10 test files passed, 23 tests passed` (exit code `0`)
- **Frontend Production Build (`tsc -b && vite build`):** Succeeded in `1.63s`
