# AMBER Phase 2 — Hardware & Python Compatibility Feasibility (Second-Pass Audit)

**Verification Date:** 2026-12-17

---

## 1. Verified Primary Development Machine

Inspected via Windows `Win32_Processor`, `Win32_ComputerSystem`, `Win32_VideoController`, and `nvidia-smi`:

* **CPU:** AMD Ryzen 7 170 with Radeon Graphics (8 cores / 16 logical processors)
* **System RAM:** **15.32 GB**
* **Dedicated GPU:** **NVIDIA GeForce RTX 3050 Laptop GPU** (**4,096 MiB = 4 GB VRAM**, Driver `621.24`)
* **OS:** Windows 11 (`Windows-11-10.0.26300-SP0`)
* **Current Backend Python:** **Python 3.14.6** (`amber/backend/.venv`)
* **Teammate Hardware:** **Unknown / unverified** (must assume teammates may lack a dedicated NVIDIA GPU).

---

## 2. Python 3.14.6 Compatibility Audit

Checked PyPI package metadata (`https://pypi.org/pypi/<pkg>/json`) on 2026-12-17:

| Package | Latest PyPI Version | Native `cp314` Windows Wheel? | Audit Finding |
|---|---:|---:|---|
| `torch` | `2.16.0` | Yes (`cp314-cp314t-win_amd64` / `cp314`) | Native wheel exists, but CUDA variant availability and ecosystem stability on 3.14 must be verified. |
| `onnx` | `1.23.2` | Yes (`cp314-win_amd64`) | Compatible. |
| `onnxruntime` | `1.32.0` | Yes (`cp314-win_amd64`) | Compatible for CPU inference. |
| `ultralytics` | `8.4.244` | Pure Python (`py3-none-any`) | Depends on `opencv-python` and `torch`. |
| `opencv-python` | `5.1.0.95` | **No `cp314` wheel listed** (`other_win=1`, `abi3`/earlier) | **Risk:** May fail to install or require source compilation on Python 3.14.6 Windows. |

* **Recommendation:** Keep Phase 1's `amber/backend/.venv` (Python 3.14.6) **untouched**. Create an **isolated Python 3.11 or 3.12 virtual environment** (e.g., `.venv-cv`) for Phase 2 CV experimentation, ONNX export, and `opencv-python`/`ultralytics`/`torch` dependencies until `opencv-python` `cp314` compatibility is confirmed.

---

## 3. Compute Feasibility: Local GPU vs. CPU vs. Google Colab T4

1. **Local GPU Experimentation (RTX 3050 Laptop, 4 GB VRAM):**
   * **Feasible for small-scale smoke tests & debugging** (`YOLO11n` / `YOLO11s` at `640×640`, `batch=8`, AMP `fp16`), **not** ideal for full 40k-image multi-model sweeps.
   * **RT-DETR-R18 on 4 GB VRAM:** **Tight / high OOM risk** during training at `640×640` due to transformer encoder-decoder attention activations (would require small `batch=2..4` + gradient accumulation, making epochs slow).
   * *Note:* CUDA availability in PyTorch on this machine has not been tested yet (since `torch` is not installed).
2. **Google Colab T4 (16 GB VRAM):**
   * **Recommended for all full training runs and comparable model benchmarks** (`YOLO11n`, `YOLO11s`, and `RT-DETR-R18`). 16 GB VRAM comfortably fits `RT-DETR-R18` at `batch=16` and runs 40k-image training cleanly without thermal throttling a laptop.
3. **CPU Inference (ONNX Runtime):**
   * **Recommended for AMBER backend integration.** Running `YOLO11n`/`YOLO11s` via `onnxruntime` on CPU avoids CUDA driver requirements on teammate machines and keeps RAM usage low (~50–150 MB).

