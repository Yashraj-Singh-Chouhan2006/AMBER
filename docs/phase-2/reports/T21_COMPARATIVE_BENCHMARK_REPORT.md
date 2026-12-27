# AMBER Phase 2 (T2.1) — Comparative Benchmark Report (`YOLO11n` vs `YOLO11s`)

**Date:** 2026-12-26  
**Frozen Dataset Snapshot:** `t21_frozen_v1` (`train=14,128`, `val=3,023`, `test=3,023`)  
**Snapshot Verification:** `archive_sha256 = e037ad407ad44f2092f1afc72edd8afb08eb6d458f0c5bceb571d8f679e8d5ca`, `manifest_sha256 = 6f11988332930694e629223f267723bad3cb490d7b8d17743212ca184dfcbdb3`, `dataset_aggregate_sha256 = 8fd9c14f02e22c90b910cb91ebb1ef2bcddf24b5cbdae01840f2425303534ddd`  
**Hardware / Runtime:** Google Colab `Tesla T4` (`14,912.7 MB` VRAM), `Python 3.13.18`, `torch 2.14.1+cu130`, `CUDA 13.0`, `ultralytics 8.4.259`/`8.4.260`, `epochs=50`, `imgsz=640`, `batch=16`, `seed=42`, `amp=True`

---

## 1. Overall Comparison (`Val` & Held-Out `Test`)

| Model | `best.pt` Size | Train Time (50 ep) | Split | Precision | Recall | F1 | `mAP@50` | `mAP@50-95` | T4 Inference |
|---|---:|---:|---|---:|---:|---:|---:|---:|---:|
| **`yolo11n`** | 5.23 MB | 1,698.28 s (28.3 min) | `val` | 0.7257 | 0.6620 | 0.6924 | **0.7117** | **0.4080** | 3.17 ms |
| **`yolo11n`** | 5.23 MB | 1,698.28 s (28.3 min) | `test` | 0.7443 | 0.6514 | 0.6948 | **0.7104** | **0.4050** | 2.40 ms |
| **`yolo11s`** | 18.27 MB | 4,071.46 s (67.9 min) | `val` | 0.7258 | 0.6940 | 0.7096 | **0.7292** | **0.4231** | 5.41 ms |
| **`yolo11s`** | 18.27 MB | 4,071.46 s (67.9 min) | `test` | 0.7491 | 0.6863 | 0.7163 | **0.7332** | **0.4249** | 5.37 ms |

---

## 2. Per-Class Held-Out Test Comparison (`3,023` Images)

| Model | Class | Precision | Recall | F1 | `mAP@50` | `mAP@50-95` |
|---|---|---:|---:|---:|---:|---:|
| **`yolo11n`** | `smoke` | 0.7966 | 0.7379 | 0.7661 | 0.7773 | 0.4945 |
| **`yolo11s`** | `smoke` | 0.7914 | **0.7633** (+0.0254) | **0.7771** | **0.7964** (+0.0191) | **0.5111** |
| **`yolo11n`** | `fire` | 0.6921 | 0.5649 | 0.6220 | 0.6434 | 0.3154 |
| **`yolo11s`** | `fire` | **0.7067** | **0.6092** (+0.0443) | **0.6544** | **0.6699** (+0.0265) | **0.3387** |

---

## 3. Checkpoint Provenance (`SHA-256` Verified)

* **`yolo11n`:**
  * `best.pt`: `d12386f71182822bdb7065c008ae0776165944e22909f20ab6ae629157cf8998` (`5.23 MB`)
  * `last.pt`: `6b205c48cb2249c8c461c7f270a57da7487c049f32f0928c04b2bed11d1609fa` (`5.23 MB`)
* **`yolo11s`:**
  * `best.pt`: `5344d9f699281096ae31b684ae44f3a41464187f635715db15d3a2e10d8b293e` (`18.27 MB`)
  * `last.pt`: `6243f7ccad32b1917bb303f914f9d9db130d1daddf33c2e91a09f66d54282f18` (`18.27 MB`)

---

## 4. Key Takeaways & Next Step (`T2.2`)

1. **Zero Leakage / Clean Generalization:** Both models show near-identical `val` and `test` scores (`yolo11n`: `0.7117` vs `0.7104`; `yolo11s`: `0.7292` vs `0.7332`), confirming the `t21_frozen_v1` group-aware split prevented leakage.
2. **Accuracy vs Size/Latency Trade-off:** `yolo11s` improves held-out `test` `mAP@50` by **`+2.28%`** (`0.7332` vs `0.7104`) and **`fire` Recall by `+4.43%`** (`0.6092` vs `0.5649`), at `3.49x` checkpoint size (`18.27 MB` vs `5.23 MB`) and `2.24x` GPU latency.
3. **Recommended Next Step (T2.2):** Export **both** `yolo11n` and `yolo11s` to ONNX (`opset=17`), calibrate confidence thresholds `τ*` on `val`, benchmark **CPU ONNX Runtime latency**, and evaluate clip-level Recall / Specificity / FPR on all **`49` FIRESENSE videos** before locking the provisional winner.
