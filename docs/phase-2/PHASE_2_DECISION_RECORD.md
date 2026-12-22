# AMBER Phase 2 — Architecture Decision Record (Second-Pass Audit)

**Verification Date:** 2026-12-17  
**Status:** Provisional Research Recommendation (Awaiting User Approval)

---

## 1. Provisional Decisions

| Decision Area | Provisional Choice | Rationale & Evidence |
|---|---|---|
| **Training & Val Datasets** | **`D-Fire` (CC0 1.0 core; `PublicDataset` audited) + `FASDD_CV` (CC BY 4.0, source-rights caveat)** | Conditional clearance for academic prototyping; `PublicDataset` third-party rows audited/filtered before inclusion. |
| **External Video Eval** | **`FIRESENSE`** (verified **CC BY 4.0**, video-level metrics only) | Evaluates temporal false-positive rate and clip-level recall without fabricating box-level mAP. |
| **First Baseline Model** | **`YOLO11n` & `YOLO11s`** (`AGPL-3.0`, benchmarked side-by-side) | Lowest compute/latency risk for CPU ONNX deployment; `YOLO11n` (6.5 GFLOPs) is the safest fast baseline, `YOLO11s` (21.5 GFLOPs) tests small-smoke recall gain. |
| **Alternative Benchmark** | **`RT-DETR-R18` via `lyuwenyu/RT-DETR` / `PekingU/rtdetr_r18vd` (`Apache-2.0`)** | Avoids Ultralytics AGPL-3.0 inheritance; provides NMS-free transformer comparison on identical splits. |
| **Training Environment** | **Google Colab T4 (16 GB VRAM)** | Required for `RT-DETR-R18` and full 40k-image runs; RTX 3050 (4 GB VRAM) reserved for local sanity checks. |
| **Inference Runtime** | **ONNX Runtime (CPU)** inside FastAPI (`BaseFireDetector`) | Works across unknown teammate hardware without CUDA. |
| **Python Environment** | **Python 3.14.6 in isolated `.venv-cv`** (3.11/3.12 fallback only if secondary deps fail) | `opencv-python` (`cp37-abi3`), `onnx` (`cp312-abi3`), `torch`, `ultralytics`, and `onnxruntime` all support Python 3.14.6 `win_amd64`. |

---

## 2. Final Selection Policy

* **No final production model is locked yet.** The choice between `YOLO11n`, `YOLO11s`, and `RT-DETR-R18 (Apache-2.0)` remains **provisional** until all three are evaluated on the **same leak-free `D-Fire` + `FASDD_CV` splits**, **FIRESENSE video-level metrics**, and **CPU ONNX Runtime latency**.

---

## 3. Unresolved Questions & Prerequisites Before T2.0

1. Confirm whether **AGPL-3.0** (`YOLO11`) is acceptable for AMBER's academic/open-source scope, or if **Apache-2.0** (`RT-DETR-R18` upstream) should be prioritized.
2. Measure actual duplicate/overlap count between `D-Fire` and `FASDD_CV` once downloaded in T2.0.
3. Verify PyTorch CUDA support on the RTX 3050 Laptop GPU in an isolated Python 3.11/3.12 environment if local sanity-check training is desired.
4. Verify upstream `BoWFire` Bitbucket license terms if BoWFire is included in formal confounder reporting.

