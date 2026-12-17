# AMBER Phase 2 — Computer Vision Model Research & Licensing (Second-Pass Audit)

**Verification Date:** 2026-12-17  
**Note:** Published COCO val2017 metrics below are from official papers/repositories, not AMBER experiments.

---

## 1. Architecture, Efficiency & License Comparison

| Model | Official Source | Params (M) | FLOPs (G @ 640) | Published COCO $AP_{50:95}$ | NMS? | Code & Checkpoint License | Fine-Tuned Weights & ONNX Redistribution |
|---|---|---:|---:|---:|:---:|---|---|
| **YOLO11n** | `ultralytics/ultralytics` | 2.6 | 6.5 | ~38.6% | Yes | **AGPL-3.0** | Fine-tuned `.pt` and exported `.onnx` created via `ultralytics` inherit **AGPL-3.0** copyleft (requires full source disclosure for network/SaaS deployment unless an Ultralytics Enterprise license is purchased). |
| **YOLO11s** | `ultralytics/ultralytics` | ~9.4 | ~21.5 | ~47.0% | Yes | **AGPL-3.0** | Same **AGPL-3.0** terms as YOLO11n. |
| **RT-DETR-R18 (Ultralytics)** | `ultralytics/ultralytics` | 20.0 | 60.7 | ~46.5%–49.7% | No | **AGPL-3.0** | **Warning:** Using `ultralytics` RT-DETR triggers **AGPL-3.0**, negating the Apache-2.0 benefit. |
| **RT-DETR-R18 (Upstream)** | `lyuwenyu/RT-DETR` / HF `PekingU/rtdetr_r18vd` | 20.0 | 60.7 | ~46.5%–49.7% | No | **Apache-2.0** | Fine-tuned weights and exported `.onnx` remain **Apache-2.0** (commercial closed-source use & redistribution permitted with attribution/notice). |
| **RT-DETR-R50 (Upstream)** | `lyuwenyu/RT-DETR` | 42.0 | 136.0 | ~53.1% | No | **Apache-2.0** | **Apache-2.0**, but 136 GFLOPs is too heavy for 4 GB VRAM local checks and CPU-only inference. |
| **Faster R-CNN R50-FPN** | `torchvision` | 41.8 | ~180–250+ | ~37.0% | Yes | **BSD 3-Clause** | Permissive, but inferior speed/accuracy-per-FLOP vs YOLO11s and RT-DETR-R18. |

---

## 2. Reassessment of `YOLO11n`, `YOLO11s`, and `RT-DETR-R18`

* **Compute & Inference Feasibility:**
  * `YOLO11n` (6.5 GFLOPs) is ~3.3× lighter than `YOLO11s` (21.5 GFLOPs) and ~9.3× lighter than `RT-DETR-R18` (60.7 GFLOPs).
  * `YOLO11s` offers higher capacity for small distant smoke/fire plumes than `YOLO11n`, while remaining ~2.8× lighter than `RT-DETR-R18`.
  * `RT-DETR-R18` (upstream `lyuwenyu/RT-DETR` / `PekingU/rtdetr_r18vd`) eliminates NMS and provides true **Apache-2.0** commercial safety, at ~2.8×–9.3× higher FLOPs and heavier transformer decoder memory bandwidth.
* **Export Compatibility:**
  * Both `YOLO11` and `RT-DETR-R18` export to ONNX (`opset=17`); however, `YOLO11` ONNX requires lightweight NMS post-processing in NumPy/OpenCV, whereas `RT-DETR-R18` outputs fixed-count queries without NMS.
* **Provisional Selection Rule:**
  * **Final model selection remains provisional** until `YOLO11n`, `YOLO11s`, and `RT-DETR-R18` (Apache-2.0) are benchmarked on **identical leak-free `D-Fire` + `FASDD_CV` splits** and measured on CPU ONNX Runtime latency.

---

## 3. Segmentation & MUSE (Confirmed Excluded)

* **Segmentation:** Rejected (no pixel masks in D-Fire/FASDD; unnecessary for bounding-box `DetectionEvent` correlation).
* **MUSE (Google Research, 2023):** Text-to-image Masked Generative Transformer (VQGAN + T5-XXL). Cannot perform object detection or fire/smoke classification; excluded.

