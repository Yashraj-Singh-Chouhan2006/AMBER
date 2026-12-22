# AMBER T2.0 — Environment Compatibility Report

**Verification Date:** 2026-12-17  
**Isolated Environment:** `amber/.venv-cv` (Phase 1 `amber/backend/.venv` untouched)

---

## 1. Host Hardware & OS

* **OS:** Windows 11 (`Windows-11-10.0.26300-SP0`)
* **CPU:** AMD Ryzen 7 170 with Radeon Graphics (8 cores / 16 logical processors)
* **RAM:** 15.32 GB
* **GPU:** NVIDIA GeForce RTX 3050 Laptop GPU (4,096 MiB VRAM, Driver `621.24`)
* **Python:** `3.14.6`

---

## 2. Installed & Verified Packages (`.venv-cv`)

| Package | Installed Version | Wheel / Compatibility Note |
|---|---|---|
| `opencv-python` | `5.1.0.95` | `cp37-abi3-win_amd64` (Stable ABI compatible with Python 3.14.6) |
| `Pillow` | `13.0.0` | `cp314-win_amd64` |
| `imagehash` | `5.0.3` | Pure Python |
| `numpy` | `2.5.5` | `cp314-win_amd64` |
| `pandas` | `3.1.2` | `cp314-win_amd64` |
| `scikit-learn` | `1.10.0` | `cp314-win_amd64` |
| `torch` | `2.16.0+cpu` | `cp314-win_amd64` (**CPU-only PyPI default**; `torch.cuda.is_available() == False`) |
| `torchvision` | `0.29.2` | `py3-none-win_amd64` |
| `onnxruntime` | `1.32.0` | `cp314-win_amd64` |

---

## 3. Findings & Recommendations

* **Python 3.14.6 works cleanly** for all T2.0 dataset inspection, perceptual hashing, embedding extraction, and ONNX Runtime CPU inference.
* **CUDA Note:** Default PyPI `torch` on Windows installed the `+cpu` build. Full model training remains scheduled on **Google Colab T4 (16 GB VRAM)**; if local RTX 3050 sanity-check training is desired later, install the PyTorch CUDA wheel index into `.venv-cv` (after verifying `cp314` CUDA wheel availability).
* **Phase 1 Isolation:** `amber/backend/.venv` was not modified.
