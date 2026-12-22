"""Reproducible T2.1 baseline training and evaluation script for D-Fire (T2.0.1 splits)."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import torch
from ultralytics import YOLO

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
DATA_YAML = PHASE2_DIR / "yolo_dataset" / "data.yaml"
RUNS_DIR = ROOT / "amber" / "models" / "checkpoints" / "t21_runs"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train and evaluate YOLO11 baseline on curated D-Fire.")
    parser.add_argument("--model", default="yolo11n.pt", help="Model weights or YAML (e.g. yolo11n.pt, yolo11s.pt)")
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--batch", type=int, default=4)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--name", default="yolo11n_dfire_t201")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    device = 0 if torch.cuda.is_available() else "cpu"
    RUNS_DIR.mkdir(parents=True, exist_ok=True)

    model = YOLO(args.model)
    model.train(
        data=str(DATA_YAML),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=device,
        workers=args.workers,
        seed=args.seed,
        amp=True,
        project=str(RUNS_DIR),
        name=args.name,
        exist_ok=True,
    )

    best_weights = RUNS_DIR / args.name / "weights" / "best.pt"
    eval_model = YOLO(str(best_weights if best_weights.exists() else args.model))
    val_metrics = eval_model.val(data=str(DATA_YAML), split="val", imgsz=args.imgsz, batch=args.batch, device=device)
    test_metrics = eval_model.val(data=str(DATA_YAML), split="test", imgsz=args.imgsz, batch=args.batch, device=device)

    summary = {
        "model": args.model,
        "epochs": args.epochs,
        "batch": args.batch,
        "imgsz": args.imgsz,
        "device": str(device),
        "val": {
            "mAP50": float(val_metrics.box.map50),
            "mAP50_95": float(val_metrics.box.map),
            "mp": float(val_metrics.box.mp),
            "mr": float(val_metrics.box.mr),
        },
        "test": {
            "mAP50": float(test_metrics.box.map50),
            "mAP50_95": float(test_metrics.box.map),
            "mp": float(test_metrics.box.mp),
            "mr": float(test_metrics.box.mr),
        },
    }
    out_path = RUNS_DIR / args.name / "eval_summary.json"
    out_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
