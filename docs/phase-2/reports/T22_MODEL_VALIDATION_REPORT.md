# AMBER Phase 2 (T2.2) — Model Validation & Selection Report

**Date:** 2026-12-26  
**Candidate Models:** `yolo11n` vs `yolo11s` (trained on frozen `t21_frozen_v1`, `50` epochs, `imgsz=640`, `seed=42`)  
**Deployment Machine:** Windows 11, `AMD Ryzen 7 170` (`16` logical CPUs), `onnxruntime 1.32.0` (`CPUExecutionProvider`)  
**Recommended Production Model:** **`yolo11s.onnx`** (`smoke=0.30`, `fire=0.30`)

---

## 1. ONNX Export & Numerical Consistency (`opset=17`)

Both checkpoints were exported with `opset=17`, `imgsz=640`, `simplify=True`, `dynamic=False` (`t22_export_and_cpu_benchmark.json`):

| Model | `.onnx` Size | `SHA-256` | `onnx.checker` | 20-Pos-Image Mean IoU (vs `.pt`) | Mean Score Diff |
|---|---:|---|---|---:|---:|
| **`yolo11n.onnx`** | 10.17 MB | `ca66ccbda391f3061afc7c8079b6eae78b21cd11fe00fdc00bd92bab9f92a104` | Passed | 0.9297 (`46` boxes) | 0.0270 |
| **`yolo11s.onnx`** | 36.17 MB | `f0ed7a8b080704a5e5fa99f5c6569446a6ce9a195f83520bd9a242a43ac4b7fd` | Passed | 0.9134 (`45` boxes) | 0.0360 |

*Note:* The small `0.027–0.036` score delta reflects `PIL.Image.BILINEAR` vs Ultralytics `cv2.INTER_LINEAR` letterbox resampling, not ONNX numerical drift.

---

## 2. Threshold Calibration on D-Fire `val` Only (`3,023` Images, `1,440` Negatives)

**Criterion:** Maximize per-class `F1` on D-Fire `val` (`IoU >= 0.50`), tie-breaking on higher `Recall` (`test` split was **never** used for tuning).

### `yolo11n.onnx` Selected Thresholds: `smoke = 0.30`, `fire = 0.25`
* **`smoke` (`τ* = 0.30`):** `P = 0.7911`, `R = 0.7480`, `F1 = 0.7689`, `neg_image_fpr = 5.00%` (`72 / 1,440`)
* **`fire` (`τ* = 0.25`):** `P = 0.6534`, `R = 0.6208`, `F1 = 0.6367`, `neg_image_fpr = 1.53%` (`22 / 1,440`)

### `yolo11s.onnx` Selected Thresholds: `smoke = 0.30`, `fire = 0.30`
* **`smoke` (`τ* = 0.30`):** `P = 0.7812`, `R = 0.7722`, `F1 = 0.7767`, `neg_image_fpr = 5.69%` (`82 / 1,440`)
* **`fire` (`τ* = 0.30`):** `P = 0.7111`, `R = 0.6208`, `F1 = 0.6629`, `neg_image_fpr = 0.90%` (`13 / 1,440`)

*(At `fire τ=0.25`, `yolo11s` achieves nearly identical `F1=0.6628` with higher `fire` Recall `0.6570` and `neg_image_fpr=1.32%`.)*

---

## 3. FIRESENSE External Video Evaluation (`49` Videos, Video-Level Only)

* **Sampling & Aggregation:** Uniform `1 fps` (`cv2.CAP_MSMF`); clip predicted positive if `>= 1` sampled frame has `target_class` score `>= τ*`. Object-detection `mAP` is **not** computed on FIRESENSE.

| Model | Thresholds (`S / F`) | `TP / FP / TN / FN` | Clip Recall | Clip Specificity | False-Positive Rate | Missed Clips | ORT Latency (Mean / P95) |
|---|---|---|---:|---:|---:|---|---:|
| **`yolo11n.onnx`** | `0.30 / 0.25` | `22 / 9 / 16 / 2` | 0.9167 | 0.6400 | 0.3600 | `fire_posVideo7.876`, `smoke_testpos03.819` | 80.40 / 135.00 ms |
| **`yolo11s.onnx`** | `0.30 / 0.30` | `23 / 9 / 16 / 1` | **0.9583** | 0.6400 | 0.3600 | `fire_posVideo7.876` | 180.97 / 237.83 ms |

*Both models show `36%` clip-level FPR under single-frame triggering on FIRESENSE negatives, reinforcing AMBER's requirement that CV detections remain unverified evidence until Phase 3 temporal/multi-source correlation and human operator approval.*

---

## 4. CPU Benchmark (`10` Warm-up + `100` Real `val` Images, Identical Conditions)

| Model | Size | ORT-Only (Mean / P50 / P95 / P99 ms) | E2E (Mean / P50 / P95 / P99 ms) | Throughput | Peak RSS |
|---|---:|---|---|---:|---:|
| **`yolo11n.onnx`** | 10.17 MB | `81.40 / 71.82 / 111.23 / 224.17` | `99.30 / 89.34 / 134.54 / 258.97` | **10.07 FPS** | 916.7 MB |
| **`yolo11s.onnx`** | 36.17 MB | `155.77 / 154.84 / 165.94 / 179.75` | `170.68 / 169.86 / 182.79 / 201.84` | **5.86 FPS** | 1,298.3 MB |

---

## 5. Recommendation: **`yolo11s.onnx`** (`YOLO11s`, `opset=17`)

**Selected Production Candidate:** `yolo11s.onnx` with calibrated thresholds **`smoke = 0.30`**, **`fire = 0.30`**:
1. **Higher Detection Accuracy & Fire Recall:** `+2.28%` `test` `mAP@50` (`0.7332` vs `0.7104`), `+4.43%` `fire` `test` Recall (`0.6092` vs `0.5649`), and **`95.83%` FIRESENSE clip Recall** (`23/24` vs `22/24`).
2. **Better Fire False-Positive Control:** Cuts `val` negative-image `fire` false-positive rate from `1.53%` (`22/1440`) down to **`0.90%` (`13/1440`)**.
3. **Sufficient CPU Headroom:** `170.68 ms` end-to-end (`5.86 FPS`, `P95 = 182.79 ms`) easily handles `1 fps` video sampling and interactive image uploads on CPU-only hardware (`36.17 MB` model, `1.30 GB` RSS).

**Stopped prior to live backend integration — awaiting approval to deploy `yolo11s.onnx` + config manifest into `amber/models/`.**
