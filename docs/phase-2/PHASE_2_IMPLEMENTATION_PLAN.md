# AMBER Phase 2 — Implementation Plan (Second-Pass Audit)

**Prerequisite:** Explicit user approval of the second-pass Phase 2 Decision Record.

---

## Milestones & Task Breakdown

| Task ID | Task | Owner | Dependencies | Acceptance Criteria | Est. Effort |
|---|---|---|---|---|---|
| **T2.0** | **Environment & Dataset Curation:** Set up isolated Python 3.14.6 `.venv-cv` (falling back to 3.11/3.12 only if secondary deps fail); download `D-Fire`, `FASDD_CV`, and `FIRESENSE`; audit `PublicDataset` provenance; run `SHA-256` + calibrated `pHash`/embedding dedup + independent source/video grouping; generate immutable `70/15/15` manifest. | Member C + A | Approval | Zero cross-split scene/duplicate leakage; third-party provenance audited; manifest & threshold calibration logged. | 4–5 days |
| **T2.1** | **Comparable Colab T4 Training:** Train `YOLO11n`, `YOLO11s`, and `RT-DETR-R18` (`lyuwenyu/RT-DETR` Apache-2.0) on identical `T2.0` splits in Colab T4. | Member A | T2.0 | Per-class `fire`/`smoke` Precision, Recall, F1, `mAP@50`, `mAP@50:95`, and confusion matrices logged. | 4–5 days |
| **T2.2** | **Calibration, FIRESENSE Video Eval & ONNX Export:** Calibrate thresholds `τ*` on Val; evaluate clip-level Recall/Specificity/FPR/Latency on `FIRESENSE`; export ONNX (`opset=17`) and benchmark CPU latency. | Member A + C | T2.1 | Frozen config manifests in `models/configs/`; provisional winner selected on accuracy + CPU latency + license. | 2–3 days |
| **T2.3** | **Backend CV Adapter:** Implement `ONNXFireDetector` & `VideoFrameSampler` behind `BaseFireDetector` in `services/computer_vision/` (returning `503` if model missing, never fake detections). | Member A | T2.2 | Unit tests pass on fixture images/tensors; Phase 1 untouched. | 2–3 days |
| **T2.4** | **CV API Endpoints:** Implement `/api/v1/cv/models`, `/api/v1/cv/detect/image`, `/api/v1/cv/detect/video` persisting `DetectionEvent(source_type="cv_camera")` with uncalibrated-confidence disclaimer. | Member A + C | T2.3 | `pytest` contract tests pass; no auto-Incidents or auto-Alerts. | 2–3 days |
| **T2.5** | **Frontend CV Panel:** Add CV test-upload & bounding-box preview UI and `cv_camera` map/table inspection. | Member B | T2.4 | Vitest + `vite build` pass. | 3–4 days |
| **T2.6** | **Phase 2 Documentation Sync:** Update root `PRD.md`, `TRD.md`, `API_CONTRACTS.md`, `TASKS.md`, `TESTING_STRATEGY.md` to reflect implemented features only. | All | T2.5 | Docs match implemented code. | 1 day |

