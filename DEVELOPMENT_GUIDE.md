# AMBER — Development Guide

Welcome to the AMBER engineering repository. This guide explains how any team member can set up, run, modify, test, and contribute to AMBER cleanly on Windows, macOS, or Linux.

---

## 1. Prerequisites

- **Python:** 3.11+ (verified on 3.14)
- **Node.js:** 20+ and `npm`
- **Git:** 2.40+

> **Windows PowerShell Note:** If `npm` fails with an execution policy error (`running scripts is disabled on this system`), use `npm.cmd` and `npx.cmd` instead of `npm` and `npx`.

---

## 2. Initial Local Setup

### Step 1: Configure Environment Variables
From `amber/`:
```powershell
Copy-Item .env.example .env
```
Review `.env` if you want to customize `DATABASE_URL`, `RAW_DATA_DIR`, or `CORS_ORIGINS`.

### Step 2: Backend Setup (FastAPI + SQLite)
```powershell
cd amber\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Start the backend server:
```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
- API Root: `http://127.0.0.1:8000/api/v1/health`
- Swagger Docs: `http://127.0.0.1:8000/docs`

### Step 3: Seed Sample Demonstration Data (Optional)
In a separate terminal (with `backend\.venv` activated), from `amber/`:
```powershell
python scripts\seed_sample_data.py
```
This inserts clearly labelled **sample/simulated** records (`is_simulated=True`) into SQLite for UI demonstration.

### Step 4: Frontend Setup (React + Vite + Tailwind + Leaflet)
```powershell
cd amber\frontend
npm.cmd install
npm.cmd run dev
```
Open `http://localhost:5173` in your browser.

---

## 3. Running Tests

### Backend Tests
```powershell
cd amber\backend
pytest -v
```

### Frontend Typecheck & Build Verification
```powershell
cd amber\frontend
npm.cmd run build
```

---

## 4. Team Workflow & Branching Rules

1. **Never commit directly to `main`.** Create a feature branch per task:
   `git checkout -b feat/T1.1-firms-parser`
2. **Respect module boundaries:**
   - **Member A (Tech Lead):** `backend/app/core/`, `backend/app/services/intelligence/`, `backend/app/services/computer_vision/`, code reviews.
   - **Member B (Frontend):** `frontend/src/*`.
   - **Member C (Data/IoT):** `backend/app/services/satellite/`, `backend/app/services/geospatial/`, `backend/app/services/iot/`, `scripts/`, `backend/tests/`.
3. **Keep API contracts synchronized:** If a backend schema in `backend/app/schemas/` changes, update `API_CONTRACTS.md` and `frontend/src/types/` in the same PR.
4. **Never commit raw datasets, `.env`, `*.db`, or model weights.** Check `.gitignore` before `git add`.

---

## 5. Folder Guide

- `backend/app/api/v1/` — Thin HTTP route handlers only (no raw SQL or business logic).
- `backend/app/services/` — Domain logic and external integration adapters.
- `backend/app/models/` — SQLAlchemy database tables.
- `backend/app/schemas/` — Pydantic request/response contracts.
- `frontend/src/services/` — All backend HTTP calls.
- `frontend/src/types/` — TypeScript interfaces matching backend schemas.
