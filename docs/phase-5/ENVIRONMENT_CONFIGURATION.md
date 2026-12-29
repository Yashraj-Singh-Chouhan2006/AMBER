# AMBER Phase 5 — Environment Configuration

## 1. Backend Environment Variables (`amber/.env`)

Reference template: `amber/.env.example` (never commit `.env` or real secrets).

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `APP_NAME` | No | `AMBER` | Application display name |
| `APP_VERSION` | No | `0.1.0` | API version reported by `/api/v1/health` and `/api/v1/ready` |
| `ENVIRONMENT` | Recommended | `development` | Set to `production` for deployed environments |
| `LOG_LEVEL` | No | `INFO` | Logging verbosity (`DEBUG`, `INFO`, `WARNING`, `ERROR`) |
| `DATABASE_URL` | Yes | `sqlite:///./amber.db` | SQLAlchemy database connection URL |
| `CORS_ORIGINS` | Yes (prod) | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |
| `RAW_DATA_DIR` | No | `../Datasets` | Allowlisted directory for local FIRMS CSV/TXT ingestion |
| `PROCESSED_DATA_DIR` | No | `./data/processed` | Directory for processed artifacts and uploaded CV evidence references |
| `INDIA_BOUNDARY_PATH` | Yes | `../Datasets/WorldCover_India/ne_10m_admin_0_countries.geojson` | Natural Earth polygon file for India boundary filtering |
| `MODEL_CHECKPOINTS_DIR` | Yes (for CV) | `./models/checkpoints` | Directory containing ONNX checkpoint and JSON manifest |
| `FIRMS_MAP_KEY` | For live FIRMS | *(unset)* | Personal NASA FIRMS API key (`repr=False`; never logged or returned) |
| `FIRMS_API_BASE_URL` | No | `https://firms.modaps.eosdis.nasa.gov/api/area/csv` | Official NASA FIRMS Area API base URL |
| `FIRMS_API_SOURCE` | No | `VIIRS_NOAA21_NRT` | Active NASA FIRMS satellite product |
| `FIRMS_INDIA_BBOX` | No | `68.0,6.0,97.5,37.5` | India bounding box (`west,south,east,north`) |
| `FIRMS_API_TIMEOUT_SECONDS` | No | `30.0` | HTTP client timeout for NASA FIRMS requests |

## 2. Frontend Environment Variables (`amber/frontend/.env`)

Reference template: `amber/frontend/.env.example`.

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `VITE_API_BASE_URL` | Yes (prod) | `/api/v1` | Backend API base URL compiled into the Vite production bundle |

- In local development, leave `VITE_API_BASE_URL` unset so Vite proxies `/api` to `http://127.0.0.1:8000` (`amber/frontend/vite.config.ts`).
- In production, set `VITE_API_BASE_URL` to your reverse-proxied `/api/v1` path or deployed backend origin before running `npm run build`.
