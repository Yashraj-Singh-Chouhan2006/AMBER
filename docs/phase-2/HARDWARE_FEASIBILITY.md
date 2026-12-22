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

| Package | Latest PyPI Version | Verified Windows Wheel (`win_amd64` / `any`) | Python 3.14.6 Compatibility |
|---|---:|---|---|
| `opencv-python` | `5.1.0.95` | `opencv_python-5.1.0.95-cp37-abi3-win_amd64.whl` | **Compatible:** Uses CPython Stable ABI (`cp37-abi3`), which is forward-compatible with CPython 3.14.6 (`win_amd64`). |
| `torch` | `2.16.0` | `torch-2.16.0-cp314-cp314-win_amd64.whl` (and `cp314t`) | **Compatible** (verify CUDA wheel availability for RTX 3050 before training). |
| `ultralytics` | `8.4.244` | `ultralytics-8.4.244-py3-none-any.whl` | **Compatible** (pure Python). |
| `onnx` | `1.23.2` | `onnx-1.23.2-cp312-abi3-win_amd64.whl` (and `cp314t`) | **Compatible** (`cp312-abi3` Stable ABI supports 3.12+). |
| `onnxruntime` | `1.32.0` | `onnxruntime-1.32.0-cp314-cp314-win_amd64.whl` | **Compatible** for CPU inference. |

* **Reassessed Recommendation:** All 5 core CV packages support Python `3.14.6` on Windows (`win_amd64`). **Python 3.14.6 can remain the CV environment** (kept in a separate virtual environment `.venv-cv` so Phase 1's `.venv` is untouched). Fall back to an isolated Python 3.11/3.12 environment **only if** a secondary helper library (e.g., `torchvision` CUDA or `albumentations`) lacks a `cp314`/Stable-ABI wheel during T2.0 setup.

---

## 3. Compute Feasibility: Local GPU vs. CPU vs. Google Colab T4

1. **Local GPU Experimentation (RTX 3050 Laptop, 4 GB VRAM):**
   * **Do not assume any specific batch size fits.** Before running any local sanity-check training on `YOLO11n`, `YOLO11s`, or `RT-DETR-R18`, execute a **progressive VRAM benchmark** starting at `batch=1`:
     * Step through `batch ∈ {1, 2, 4, 8, ...}` at fixed `640×640` resolution under both `AMP fp16` and `fp32`.
     * Record peak VRAM (`torch.cuda.max_memory_allocated()` / `nvidia-smi`), step time, and catch `torch.OutOfMemoryError` (falling back to the largest passing batch size + gradient accumulation).
   * **Estimate:** `RT-DETR-R18` (20M params, 60.7 GFLOPs) is expected to hit 4 GB VRAM limits quickly, whereas `YOLO11n`/`YOLO11s` may fit small batches under `fp16`.
   * *Note:* CUDA availability in PyTorch on this machine has not been tested yet (since `torch` is not installed).
2. **Google Colab T4 (16 GB VRAM):**
   * **Recommended for all full training runs and comparable model benchmarks** (`YOLO11n`, `YOLO11s`, and `RT-DETR-R18`). 16 GB VRAM comfortably fits `RT-DETR-R18` at `batch=16` and runs 40k-image training cleanly without thermal throttling a laptop.
3. **CPU Inference (ONNX Runtime):**
   * **Recommended for AMBER backend integration.** Running `YOLO11n`/`YOLO11s` via `onnxruntime` on CPU avoids CUDA driver requirements on teammate machines and keeps RAM usage low (~50–150 MB).

