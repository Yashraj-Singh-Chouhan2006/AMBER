# AMBER Frontend

React + TypeScript + Vite + Tailwind CSS + Leaflet geospatial intelligence frontend for **AMBER** (AI-Powered Real-Time Multi-Source Fire Detection & Early Warning System).

---

## Architecture & Design System

**Visual direction — “Dusk Watch”:** a sunset-ridge identity built on a plum/aubergine canvas with coral, rose, peach, and pale-sun accents and layered geometric ridges. Landing and dashboard share the same tokens, surface treatments, and motion language.

- **Routing (`src/appRoutes.ts`, `src/hooks/useAppRoute.ts`, `src/App.tsx`):** Dependency-free History API router with `popstate` support. The cinematic landing page renders at `/`; all dashboard sections live under `/dashboard`:

  | Route | Page |
  | --- | --- |
  | `/` | Landing page (no dashboard data hooks mounted) |
  | `/dashboard`, `/dashboard/overview` | Overview |
  | `/dashboard/monitoring` | Incident Monitoring |
  | `/dashboard/satellite` | Satellite Intelligence |
  | `/dashboard/detections` | Detection Events |
  | `/dashboard/alerts` | Alerts & Response |
  | `/dashboard/cv` | CV Detection |
  | `/dashboard/correlation` | Evidence Correlation |

  Unknown paths resolve to `/` via `history.replaceState`, and `document.title` updates per route. The router is client-side only — production static hosts must rewrite unknown paths to `index.html` for direct deep-link loads.

- **Landing Page (`src/pages/LandingPage.tsx`, `src/components/landing/`):** Built around an original CSS/SVG sunset-ridge scene (`src/components/visual/DuskScene.tsx`, hero / closing-CTA / AI-frame variants) and a payloadless `RidgeDivider` (`src/components/visual/RidgeDivider.tsx`) that seams each section into the next. Sections: navigation, hero, capability strip, platform overview, How AMBER works, satellite intelligence showcase, AI detection showcase, technology overview, closing CTA, and footer. Scroll reveals (`src/components/ui/Reveal.tsx`, `src/hooks/useReveal.ts`) stagger content in, the hero layers respond to scroll/pointer via `src/hooks/useHeroParallax.ts`, and ambient motion stays CSS-first. All motion honours `prefers-reduced-motion` (`src/hooks/useReducedMotion.ts`) and heavy effects are trimmed on small/coarse-pointer devices. Illustrative visuals are labeled as such and are not live observation feeds.

- **Design Tokens (`src/index.css`):** Tailwind CSS 4 `@theme` semantic tokens shared by landing and dashboard:
  - Surfaces: `canvas` `#110817`, `chrome` `#190D24`, `surface` `#22122F`, `surface-raised` `#2D183B`, borders `line` `#43264F` / `line-strong` `#6A3B63`.
  - Text: `ink` `#FFF1E2`, `ink-muted` `#D9BAC0`, `ink-faint` `#A78399`.
  - Sunset accents: `sun` `#FFE3A3`, `peach` `#FFB07C`, `coral` `#FF6B5E`, `rose` `#FF4F8B`, `crimson` `#FF4D6D`, `gold` `#E7A93B` (warnings / VIIRS / active nav), `mint` `#76D7BE`, `orchid` `#D79BFF`, `periwinkle` `#A8B6FF`; ridges `ridge-far` → `ridge-front`, plus legacy aliases (`accent`, `sensor`, `ember`, `critical`, `positive`).
  - Typography: `Fraunces` (display), `Manrope` (interface), `IBM Plex Mono` (telemetry/labels), loaded via Google Fonts in `index.html`.
  - Motion: `--ease-out-expo`, `--ease-soft-spring`, `--ease-dusk`; keyframes for hero entry, ambient suns/haze/embers, reveals, spotlight cards, button sheen, nav underline, and mobile-menu stagger. A global reduced-motion block disables animations, transitions, parallax, and smooth scrolling.

- **Dashboard Data Boundary (`src/DashboardApp.tsx`, `src/hooks/useAmberDashboard.ts`):** The dashboard data hook is mounted only inside the `/dashboard*` route shell. The landing page never calls dashboard APIs. Existing dashboard sections, map behavior, and sidebar semantics are preserved.

- **Shared UI (`src/components/ui/`):** `BrandMark` (sun-over-ridges tile + wordmark), `Button` / `buttonStyles` (`btn-solar`, `btn-outline`, `btn-quiet` with sheen + press states), `SectionHeading` (sun dot, gradient rule eyebrow, serif title), and `Reveal` (variants `up`, `soft`, `zoom`, optional stagger delay).

- **API Client (`src/services/api.ts`):** Typed REST client targeting `/api/v1` (proxied to `http://127.0.0.1:8000` in Vite dev mode or configured via `VITE_API_BASE_URL`).

- **State & Partial Resilience (`src/hooks/useAmberDashboard.ts`):** Uses `Promise.allSettled` so individual endpoint failures surface localized retry banners without blocking available telemetry.

- **Geospatial Map (`src/components/IncidentMap.tsx`):**
  - Default basemap: **Esri World Dark Gray** (`server.arcgisonline.com`, key-free), with switcher for **OSM Dark** (filtered OpenStreetMap) and **OpenStreetMap** (`tile.openstreetmap.org`, all with required attribution and no API keys).
  - Zoom-aware spatial grid clustering for dense NOAA-21 VIIRS observations (toggleable).
  - Layer toggles for VIIRS, Incidents (simulated vs. observed), CV Camera events and candidate CV detections, correlation links, and IoT Sensor detections.
  - Hover tooltips, selected-marker highlight rings, and India bounds reset.

- **Pages:**
  - `OverviewPage.tsx`: Summary KPIs, VIIRS telemetry bar, truncation notice, interactive geospatial map, observation inspector, alert feed (human-approval policy), and recent incidents.
  - `IncidentMonitoringPage.tsx`: Boundary, geographic zone preset, VIIRS confidence, date, minimum FRP, observation limit, incident severity/status/provenance filters, incident creation modal, and full `SatelliteObservationInspector` (including `raw_record` and `revisions`).
  - `SatelliteIntelligencePage.tsx`: Satellite KPIs, India vs. outside-India geographic distribution, FIRMS confidence distribution, FRP bucket analytics, UTC observation pass trends, allowlisted dataset browser, `POST /api/v1/satellite/ingest` workflow, and ingestion run history.
  - `DetectionEventsPage.tsx`: Multi-source detection stream (`GET /api/v1/detections`) with source-type and pagination query controls, processing status/provenance/confidence filters, and evidence/metadata inspector.
  - `AlertsResponsePage.tsx`: Provisional and approved alerts (`GET /api/v1/alerts`) with pagination, client-side level/approval/delivery filters, alert detail inspector, and read-only human-approval policy notice.
  - `CVDetectionPage.tsx`: Live CV inference workflow (`GET /api/v1/cv/health`, `GET /api/v1/cv/models`, `POST /api/v1/cv/detect`, `GET /api/v1/cv/detections`) with camera image upload, candidate bounding-box overlay, persisted camera detection filters, and an embedded Event Provenance tab (`CvEventProvenancePanel.tsx`, backed by `GET /api/v1/detections?source_type=cv_camera`) for derived camera source status and event payload inspection.
  - `CorrelationPage.tsx`: Provisional satellite–camera evidence correlation (`POST /api/v1/correlation/run`, `GET /api/v1/correlation`, `GET /api/v1/correlation/:id`) with map links, associated evidence pairs, and chronological evidence timeline.

- **Scientific Disclaimers:** VIIRS thermal anomalies are not confirmed wildfires; CV outputs are unverified candidate detections with raw, uncalibrated scores; evidence correlations are provisional; alerts require human approval and are never approved or dispatched automatically.

- **Imagery Attribution:** `src/assets/landing/hero-earth.webp` is derived from NASA Scientific Visualization Studio's *Earth at Night 2012* (public domain; NASA SVS / Sigma Space Corporation, Robert Simmon, Leann Johnson, Eric Sokolowsky). It is presented on the satellite showcase observation disc as an illustrative composite, not a live data feed. The hero and closing CTA use the original `DuskScene` sunset illustration.

---

## Commands

```powershell
cd frontend
npm.cmd install
npm.cmd run dev      # http://localhost:5173 (proxies /api -> http://127.0.0.1:8000)
npm.cmd test         # Vitest + React Testing Library
npm.cmd run lint     # Oxlint
npm.cmd run build    # tsc -b && vite build
```
