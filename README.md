# AMBER — AI-Powered Real-Time Multi-Source Fire Detection & Early Warning System

**AMBER** is a modular geospatial AI platform designed to combine satellite thermal anomaly observations (NASA FIRMS NOAA-21 VIIRS), computer vision fire/smoke detection, IoT environmental sensors (ESP32/MQTT), and geospatial intelligence to monitor fire incidents and support human-authorized emergency response workflows in India.

> **Current Status:** Phase 0 Foundation (Working Backend API + SQLite Persistence + React/Leaflet Dashboard + Modular Service Interfaces).

---

## Repository Structure

```text
amber/
├── frontend/               # React + TypeScript + Vite + Tailwind + Leaflet
├── backend/                # FastAPI + Pydantic + SQLAlchemy + SQLite
│   ├── app/
│   │   ├── api/v1/         # Versioned REST endpoints
│   │   ├── core/           # Config, logging, exception handling
│   │   ├── database/       # SQLAlchemy session & engine
│   │   ├── models/         # ORM models (DetectionEvent, Incident, Alert)
│   │   ├── schemas/        # Pydantic request/response contracts
│   │   └── services/       # Modular domain services (satellite, cv, iot, intelligence, geospatial, emergency_response)
│   └── tests/              # Pytest + TestClient suite
├── data/                   # Local dataset directories (raw/excluded from Git)
├── models/                 # Model checkpoints & configs (weights excluded from Git)
├── scripts/                # Utility & demo seeding scripts
└── docs/                   # Additional reference notes
```

---

## Quick Start

### 1. Environment Configuration
```powershell
cd amber
Copy-Item .env.example .env
```

### 2. Run Backend (FastAPI)
```powershell
cd amber\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- Swagger UI: `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/v1/health`

### 3. Seed Sample Demonstration Data (Optional)
```powershell
cd amber
python scripts\seed_sample_data.py
```
*(All seeded records are explicitly flagged `is_simulated=true` for demonstration only.)*

### 4. Run Frontend (React + Vite)
```powershell
cd amber\frontend
npm.cmd install
npm.cmd run dev
```
Open `http://localhost:5173`.

---

## Documentation Index

- [PRD.md](PRD.md) — Product requirements, scope, and safety constraints
- [TRD.md](TRD.md) — Technical architecture, stack, and database design
- [ARCHITECTURE.md](ARCHITECTURE.md) — Module interactions and Mermaid diagrams
- [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md) — Developer setup, workflow, and conventions
- [API_CONTRACTS.md](API_CONTRACTS.md) — Versioned `/api/v1` endpoint specifications
- [TASKS.md](TASKS.md) — Phased roadmap and team task board
- [TESTING_STRATEGY.md](TESTING_STRATEGY.md) — Testing pyramid and verification commands
