# AMBER Phase 5 — Deployment Readiness Report

## 1. Readiness Assessment Summary

| Subsystem | Verdict | Notes |
|---|---|---|
| Backend API & Lifespan | **Verified** | FastAPI startup/shutdown, `init_db()` safe SQLite column migration, `/api/v1/health` and `/api/v1/ready` (`200 OK`), JSON exception envelopes |
| Satellite Intelligence (FIRMS) | **Verified** | `FIRMS_MAP_KEY` loaded from `.env` (`repr=False`), `httpx`/`httpcore` URL logging suppressed, live `VIIRS_NOAA21_NRT` ingestion verified (`383` rows) |
| Computer Vision (YOLO11s ONNX) | **Verified** | `yolo11s-fire-v1.onnx` present, SHA-256 verified (`f0ed7a8b...ac4b7fd`), CPU inference (`onnxruntime`) tested, bounded upload validation |
| Evidence Correlation | **Verified** | Spatial-temporal matching & duplicate prevention verified in API/tests; real-data match count is `0` due to non-overlapping timestamps |
| Phase 4 Incident & Alert Workflow | **Verified** | Evidence investigation, validated incident creation, lifecycle transitions, append-only audit logs, and operator-controlled alert authorization |
| Frontend Build & Configuration | **Verified** | Zero hardcoded `localhost` in `src/`, `VITE_API_BASE_URL` configurable, `tsc -b && vite build` succeeds |
| Production Auth / External Alerting | **Known Limitation** | `X-Operator-Id` is dev-mode attribution only (not JWT/OIDC auth); external SMS/CAP dispatch is intentionally not integrated |

## 2. Issues Identified & Addressed in Phase 5

1. **Missing readiness endpoint (`/api/v1/ready`):** Added `GET /api/v1/ready` in `amber/backend/app/api/v1/health.py` checking database connectivity, India boundary polygon file presence, CV model readiness, and `FIRMS_MAP_KEY` presence without exposing secrets.
2. **Incomplete environment templates:** Updated `amber/.env.example` with non-secret NASA FIRMS variables (`FIRMS_MAP_KEY=`, official hostname, source, bbox, timeout) and added `amber/frontend/.env.example` documenting `VITE_API_BASE_URL`.

## 3. Known Limitations & Unresolved Risks

- **Authentication:** `X-Operator-Id` / `operator_id` is a development-mode attribution mechanism and must be replaced with verified authentication (JWT/OIDC) before public/multi-tenant deployment.
- **SQLite Concurrency:** SQLite is suitable for single-node demonstration and pilot workloads; high-concurrency multi-worker deployments should migrate to PostgreSQL + PostGIS.
- **Automated Browser UI Testing:** Chrome remote debugging (`DevToolsActivePort`) was unavailable in this environment; frontend behavior is verified via Vitest (`23` tests) and manual browser testing by the project team.
- **Scientific Correlation Baseline:** Real `CameraDetection` records (`2026-12-26`) and live FIRMS observations (`2026-12-27`) did not overlap within 180 minutes, so `0` real-world correlation pairs have been observed yet.
