# AMBER Phase 5 — Deployment Guide

## 1. Prerequisites

- Python `3.11+` (verified on Python `3.14.6` with isolated `amber/backend/.venv`)
- Node.js `20+` and npm
- Verified Natural Earth boundary file at `INDIA_BOUNDARY_PATH`
- Verified `yolo11s-fire-v1.onnx` + `yolo11s-fire-v1.json` in `MODEL_CHECKPOINTS_DIR` (SHA-256 `f0ed7a8b080704a5e5fa99f5c6569446a6ce9a195f83520bd9a242a43ac4b7fd`)

## 2. Database Initialization & Backup

- **Initialization:** On startup, FastAPI's lifespan calls `init_db()` (`amber/backend/app/database/session.py`), which executes `Base.metadata.create_all(bind=engine)`, safely adds any missing Phase 4 columns on SQLite via `ALTER TABLE`, and creates performance indexes.
- **Consistent SQLite Backup (before upgrades or bulk ingestion):**
  ```powershell
  .\amber\backend\.venv\Scripts\python.exe -c "import sqlite3; src=sqlite3.connect('amber/backend/amber.db'); dst=sqlite3.connect('amber_backup.db'); src.backup(dst); dst.close(); src.close()"
  ```

## 3. Backend Startup

```powershell
cd amber\backend
.\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
```

Verify health and readiness:
- `GET /api/v1/health` → `200 OK` (`database: "connected"`)
- `GET /api/v1/ready` → `200 OK` when DB and India boundary polygon are available (`cv_model` and `firms_map_key` status also reported)

## 4. Frontend Build & Serving

```powershell
cd amber\frontend
npm install
npm run build
```

This produces static assets in `amber/frontend/dist/`. Serve `dist/` behind a reverse proxy (e.g., Nginx or Caddy) routing `/api/v1/*` to the FastAPI backend on port `8000`, or set `VITE_API_BASE_URL` and configure `CORS_ORIGINS` on the backend.

## 5. Recommended Deployment Architecture (Target-Agnostic)

No specific cloud host is assumed in the repository. For a single-node demonstration or pilot deployment:
1. Reverse proxy (TLS termination + static `amber/frontend/dist/` serving + `/api` proxy).
2. Uvicorn ASGI server running `app.main:app` with SQLite on persistent local storage (or PostgreSQL/PostGIS in a future production phase).
3. Cron or operator-triggered calls to `POST /api/v1/satellite/ingest/firms` (`day_range=1`) respecting NASA FIRMS rate limits.
