# AMBER Phase 6 — Deployment Architecture

## 1. Selected Hosting Architecture

To preserve AMBER's existing SQLite database (`121,583` FIRMS observations, operator audit logs, and evidence links) and CPU-based `onnxruntime` inference (`yolo11s-fire-v1.onnx`, ~37.9 MB) without rewriting the application or introducing unnecessary services:

- **Backend:** Containerized FastAPI (`amber/backend/Dockerfile`) on a persistent Python/Docker host (e.g., Render Web Service with Persistent Disk, Railway Volume, or a single Linux VM/VPS).
- **Database Persistence:** SQLite stored on a persistent mounted volume (`/var/data/amber.db`) so records survive container restarts and redeployments. Ephemeral container storage must **not** be used.
- **Model & Geospatial Artifacts:** `yolo11s-fire-v1.onnx` (SHA-256 `f0ed7a8b080704a5e5fa99f5c6569446a6ce9a195f83520bd9a242a43ac4b7fd`), `yolo11s-fire-v1.json`, and `ne_10m_admin_0_countries.geojson` placed on the persistent volume outside Git (`.gitignore` excludes `*.onnx` and `*.db`).
- **Frontend:** Static Vite production build (`amber/frontend/dist/`) hosted on static/CDN hosting (e.g., Render Static Site, Cloudflare Pages, or Vercel) with `VITE_API_BASE_URL` pointing to the deployed backend API and `CORS_ORIGINS` restricted to the deployed frontend origin.

## 2. Blueprint & Cost Considerations

- A provider-ready blueprint is included in `amber/render.yaml` (`amber-backend` Docker service + 2 GB persistent disk `/var/data` + `amber-frontend` static site).
- **Cost note:** Persistent disk attachments on managed PaaS platforms (such as Render Disk) typically require a paid instance/disk tier; free-tier ephemeral containers lose SQLite state on restart.
- **PostgreSQL note:** Retain SQLite for single-node demonstration and pilot workloads. Migrate to PostgreSQL + PostGIS only when multi-worker concurrency or horizontal scaling is required.
