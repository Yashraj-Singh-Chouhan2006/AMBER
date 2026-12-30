# AMBER Phase 6 — Production Deployment Guide

## 1. Pre-Deployment Artifact Verification

Run the artifact verification script before starting the backend:

```powershell
.\amber\backend\.venv\Scripts\python.exe .\amber\scripts\verify_deployment_artifacts.py
```

This verifies:
- Write permissions on the SQLite directory and `PRAGMA integrity_check == ok`
- Presence of `ne_10m_admin_0_countries.geojson`
- Presence and exact SHA-256 (`f0ed7a8b080704a5e5fa99f5c6569446a6ce9a195f83520bd9a242a43ac4b7fd`) of `yolo11s-fire-v1.onnx`

## 2. Persistent Volume Setup (Hosted Container)

On the mounted persistent volume (`/var/data`), copy:
1. Backed-up `amber.db` → `/var/data/amber.db`
2. `yolo11s-fire-v1.onnx` + `yolo11s-fire-v1.json` → `/var/data/models/checkpoints/`
3. `ne_10m_admin_0_countries.geojson` → `/var/data/ne_10m_admin_0_countries.geojson`
4. Create writable `/var/data/processed`

## 3. Required Environment Variables

**Backend:**
- `ENVIRONMENT=production`
- `DATABASE_URL=sqlite:////var/data/amber.db`
- `MODEL_CHECKPOINTS_DIR=/var/data/models/checkpoints`
- `INDIA_BOUNDARY_PATH=/var/data/ne_10m_admin_0_countries.geojson`
- `PROCESSED_DATA_DIR=/var/data/processed`
- `CORS_ORIGINS=https://<your-deployed-frontend-domain>`
- `FIRMS_MAP_KEY=<your-nasa-firms-key>` (secret; never commit)

**Frontend:**
- `VITE_API_BASE_URL=https://<your-deployed-backend-domain>/api/v1`

## 4. Backup & Recovery

Create a consistent online SQLite backup before any upgrade:

```python
import sqlite3
src = sqlite3.connect("/var/data/amber.db")
dst = sqlite3.connect("/var/data/amber_backup.db")
src.backup(dst)
dst.close()
src.close()
```
