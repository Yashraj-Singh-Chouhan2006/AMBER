# AMBER — System Architecture

This document describes the modular architecture of **AMBER** and distinguishes **Phase 0 (Implemented)** from **Phases 1–6 (Planned)**.

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Sources["External Data Sources (Planned Phases 1-4)"]
        FIRMS["NASA FIRMS (NOAA-21 VIIRS)"]
        CCTV["CCTV / Video Streams"]
        ESP32["ESP32 / MQTT IoT Sensors"]
    end

    subgraph Frontend["Frontend (React + TypeScript + Vite + Leaflet) [Phase 0]"]
        UI["AMBER Dashboard UI"]
        APIClient["Typed REST Client (/api/v1)"]
        UI --> APIClient
    end

    subgraph Backend["Backend (FastAPI + Pydantic + SQLAlchemy) [Phase 0]"]
        API["API v1 Routers (/health, /incidents, /detections, /alerts, /dashboard/summary)"]
        
        subgraph Services["Modular Domain Services"]
            SAT["Satellite Service [Phase 1: FIRMS Ingestor]"]
            CV["Computer Vision Service [Interface]"]
            IOT["IoT Service [Interface]"]
            INTEL["Incident Intelligence [Basic CRUD / Planned Correlation]"]
            GEO["Geospatial Service [Phase 1: India Polygon Filter]"]
            ER["Emergency Response [Basic Alert / Planned Approval Flow]"]
        end

        DB[("SQLite (Phase 0)\nPostgreSQL + PostGIS (Planned)")]
    end

    APIClient -->|HTTP JSON| API
    API --> INTEL
    API --> ER
    API --> GEO
    FIRMS -.->|Phase 1| SAT
    CCTV -.->|Phase 2| CV
    ESP32 -.->|Phase 4| IOT
    SAT -.->|DetectionEvent| INTEL
    CV -.->|DetectionEvent| INTEL
    IOT -.->|DetectionEvent| INTEL
    INTEL --> DB
    ER --> DB
```

---

## 2. Module Interactions & Data Flow

```mermaid
sequenceDiagram
    autonumber
    participant Client as Operator / Ingestion Script
    participant API as FastAPI Router (/api/v1)
    participant Schema as Pydantic Schemas
    participant Service as Domain Service
    participant DB as SQLite / SQLAlchemy

    Client->>API: POST /api/v1/detections (JSON)
    API->>Schema: Validate coordinates, confidence, UTC timestamp
    alt Validation Fails
        Schema-->>Client: 422 Unprocessable Entity (ErrorResponse)
    else Valid Payload
        API->>Service: create_detection(payload)
        Service->>DB: INSERT DetectionEvent (UTC)
        DB-->>Service: Persisted ORM row
        Service-->>API: DetectionEventRead
        API-->>Client: 201 Created (JSON)
    end
```

---

## 3. Incident & Alert Lifecycle (Phase 0 + Target)

```mermaid
stateDiagram-v2
    [*] --> Open: Incident Created
    Open --> Monitoring: Evidence Attached
    Monitoring --> Verified: Operator / Multi-Source Verification (Phase 3+)
    Monitoring --> FalseAlarm: Dismissed
    Verified --> Contained: Response Action
    Contained --> Closed: Authority Confirmation
    FalseAlarm --> Closed
    Closed --> [*]
```

---

## 4. Architectural Decisions & Rationale

1. **Monorepo (`amber/frontend` + `amber/backend`):** Keeps API contracts, docs, and sample scripts synchronized in one repository while allowing independent dev servers.
2. **String UUID Primary Keys:** Avoids auto-increment coupling and simplifies future migration from SQLite to PostgreSQL + PostGIS.
3. **Service Interfaces First:** `satellite`, `computer_vision`, `iot`, `intelligence`, `geospatial`, and `emergency_response` each live in their own package under `backend/app/services/` so Members A, B, and C can develop concurrently without editing the same files.
4. **Explicit Provenance & Simulation Flag:** `is_simulated` is stored on `DetectionEvent` and `Incident` so demonstration data is never misrepresented as live satellite detections.
