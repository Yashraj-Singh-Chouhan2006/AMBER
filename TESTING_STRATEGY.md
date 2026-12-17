# AMBER — Testing Strategy

## 1. Testing Pyramid

1. **Unit Tests (Fast, Isolated):** Test Pydantic schema validation, domain service helpers, coordinate bounds, and exception formatting without network calls.
2. **API & Persistence Integration Tests (`pytest` + `TestClient`):** Verify FastAPI routes, status codes, SQLite persistence across sessions, and error envelopes using an isolated temporary SQLite database.
3. **Frontend Verification (`tsc` + `vite build` + planned Vitest/RTL):** Ensure strict TypeScript compliance, clean bundle generation, and UI state rendering (loading, empty, error, data).
4. **End-to-End Smoke Verification:** Start backend + frontend locally, verify dashboard fetches live backend data, and confirm persistence across restarts.

---

## 2. Backend Test Suite (`backend/tests/`)

- `conftest.py`: Overrides `get_db` dependency with a temporary file-backed SQLite database per test session/function so tests never touch `amber.db` and verify real SQLite persistence.
- `test_health.py`: Verifies `GET /api/v1/health` returns `200 OK` and `database: connected`.
- `test_incidents_api.py`: Verifies incident creation (`201`), listing (`200`), single retrieval (`200`), missing ID (`404` with standard error envelope), and invalid coordinates/confidence (`422`).
- `test_detections_and_alerts_api.py`: Verifies detection ingestion (`201`), alert creation linked to valid incident (`201`), alert creation with nonexistent `incident_id` (`404`), and `GET /api/v1/dashboard/summary` counts.
- `test_firms_parser_and_boundary.py`: Verifies Natural Earth India polygon boundary filtering (`EPSG:4326`), version-excluded `observation_hash` determinism, and FIRMS parsing/rejection of invalid coordinates, missing fields, and malformed confidence categories.
- `test_satellite_api.py`: Verifies allowlisted filename security (`400` on path traversal), idempotent re-ingestion, NRT-to-final version updates without row duplication, date/region/India-only API filtering, raw provenance retrieval, and `/api/v1/satellite/stats`.

---

## 3. Running Tests

```powershell
# Backend
cd amber\backend
pytest -v

# Frontend build & type check
cd amber\frontend
npm.cmd run build
```

---

## 4. Quality Gates for Pull Requests

- All existing `pytest` tests pass with zero skipped assertions.
- New backend endpoints or schema changes include corresponding `TestClient` tests.
- `npm.cmd run build` succeeds with zero TypeScript errors.
- No raw datasets, `.env` files, or `.db` files included in `git status`.
