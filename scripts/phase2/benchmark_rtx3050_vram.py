"""Progressive RTX 3050 (4 GB VRAM) training memory benchmark starting at batch=1."""

from __future__ import annotations

import gc
import json
from pathlib import Path

import torch
from ultralytics import YOLO

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
OUT_JSON = ROOT / "Datasets" / "processed" / "phase2" / "reports" / "rtx3050_vram_benchmark.json"


def sum_tensors(obj: object) -> torch.Tensor | None:
    if isinstance(obj, torch.Tensor):
        return obj.float().mean()
    if isinstance(obj, (list, tuple)):
        parts = [p for p in (sum_tensors(x) for x in obj) if p is not None]
        return sum(parts) if parts else None
    if isinstance(obj, dict):
        parts = [p for p in (sum_tensors(x) for x in obj.values()) if p is not None]
        return sum(parts) if parts else None
    return None


def bench_model_step(model_name: str, batch_size: int, imgsz: int = 640) -> dict[str, object]:
    gc.collect()
    torch.cuda.empty_cache()
    torch.cuda.reset_peak_memory_stats()

    result: dict[str, object] = {
        "model": model_name,
        "batch_size": batch_size,
        "imgsz": imgsz,
        "precision": "fp16_amp",
    }
    try:
        yolo = YOLO(model_name)
        model = yolo.model.float().to("cuda").train()
        for p in model.parameters():
            p.requires_grad_(True)
        optimizer = torch.optim.SGD(model.parameters(), lr=1e-3)
        scaler = torch.amp.GradScaler("cuda")
        x = torch.randn((batch_size, 3, imgsz, imgsz), device="cuda", dtype=torch.float32)

        with torch.amp.autocast("cuda"):
            out = model(x)
            loss = sum_tensors(out)
            if loss is None:
                raise RuntimeError("Model output contained no tensors.")
        scaler.scale(loss).backward()
        scaler.step(optimizer)
        scaler.update()
        torch.cuda.synchronize()

        result["status"] = "ok"
        result["peak_allocated_mb"] = round(torch.cuda.max_memory_allocated() / (1024**2), 1)
        result["peak_reserved_mb"] = round(torch.cuda.max_memory_reserved() / (1024**2), 1)
    except torch.OutOfMemoryError as exc:
        result["status"] = "oom"
        result["error"] = str(exc)[:160]
    except Exception as exc:
        result["status"] = "error"
        result["error"] = str(exc)[:160]
    finally:
        gc.collect()
        torch.cuda.empty_cache()

    return result


def main() -> None:
    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is not available in this environment.")

    info = {
        "device_name": torch.cuda.get_device_name(0),
        "total_vram_mb": round(torch.cuda.get_device_properties(0).total_memory / (1024**2), 1),
        "torch_version": torch.__version__,
        "cuda_version": torch.version.cuda,
        "benchmarks": [],
    }

    for model_name in ("yolo11n.pt", "yolo11s.pt"):
        for bs in (1, 2, 4, 8):
            res = bench_model_step(model_name, bs, imgsz=640)
            info["benchmarks"].append(res)
            print(res)
            if res["status"] == "oom":
                break

    OUT_JSON.write_text(json.dumps(info, indent=2), encoding="utf-8")
    print("Saved VRAM benchmark to", OUT_JSON)


if __name__ == "__main__":
    main()
