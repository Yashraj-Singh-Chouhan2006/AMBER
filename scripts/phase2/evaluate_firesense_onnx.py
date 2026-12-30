"""T2.2 External Video-Level Evaluation Script for FIRESENSE (49 videos, 1 fps)."""

from __future__ import annotations

import argparse
import csv
import json
import logging
import os
import time
from pathlib import Path

import cv2
import numpy as np

logger = logging.getLogger("amber.evaluate_firesense_onnx")

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MANIFEST = REPO_ROOT / "data" / "processed" / "firesense" / "inventory" / "firesense_eval_manifest.csv"
DEFAULT_OUT = REPO_ROOT / "data" / "processed" / "firesense" / "reports" / "firesense_eval_results.json"


def letterbox_bgr(frame_bgr: np.ndarray, size: int = 640) -> np.ndarray:
    h, w = frame_bgr.shape[:2]
    scale = min(size / w, size / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = cv2.resize(frame_bgr, (nw, nh), interpolation=cv2.INTER_LINEAR)
    canvas = np.full((size, size, 3), 114, dtype=np.uint8)
    top = (size - nh) // 2
    left = (size - nw) // 2
    canvas[top : top + nh, left : left + nw] = resized[:, :, ::-1]  # BGR->RGB
    arr = canvas.astype(np.float32) / 255.0
    return np.transpose(arr, (2, 0, 1))[None, ...]


def max_class_scores(raw_out: np.ndarray) -> tuple[float, float]:
    preds = np.squeeze(raw_out, axis=0)
    if preds.ndim == 2 and preds.shape[0] < preds.shape[1]:
        preds = preds.T
    if preds.ndim != 2 or preds.shape[1] < 6:
        return 0.0, 0.0
    smoke_max = float(np.max(preds[:, 4]))
    fire_max = float(np.max(preds[:, 5]))
    return smoke_max, fire_max


def resolve_manifest_row(row: dict[str, str], root_dir: Path) -> tuple[Path, bool, str]:
    """Resolve (video_path, is_positive, target_class) from canonical or legacy manifest rows."""
    raw_path = row.get("video_path") or row.get("relative_path") or ""
    vpath = Path(raw_path)
    if not vpath.is_absolute():
        vpath = root_dir / vpath

    if "is_positive" in row and row["is_positive"] not in (None, ""):
        is_positive = str(row["is_positive"]).strip().lower() == "true"
    else:
        is_positive = str(row.get("label_polarity", "")).strip().lower() == "positive"

    target_cls = (row.get("target_class") or row.get("category") or "").strip().lower()
    return vpath, is_positive, target_cls


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)sZ | level=%(levelname)s | msg=%(message)s")
    parser = argparse.ArgumentParser(description="Evaluate ONNX model at video level on FIRESENSE.")
    parser.add_argument("--onnx", required=True, help="Path to exported YOLO11 .onnx model")
    parser.add_argument(
        "--manifest",
        type=Path,
        default=Path(os.environ.get("FIRESENSE_MANIFEST_PATH", str(DEFAULT_MANIFEST))),
        help="Path to canonical FIRESENSE CSV manifest.",
    )
    parser.add_argument(
        "--root-dir",
        type=Path,
        default=REPO_ROOT,
        help="Base directory for resolving relative video paths (default: repo root).",
    )
    parser.add_argument("--sample-fps", type=float, default=1.0)
    parser.add_argument("--threshold", type=float, default=0.25)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = parser.parse_args()

    import onnxruntime as ort

    session = ort.InferenceSession(args.onnx, providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name

    with args.manifest.open("r", encoding="utf-8", newline="") as f:
        videos = list(csv.DictReader(f))

    latencies_ms: list[float] = []
    tp = fp = tn = fn = 0
    per_video = []
    skipped = 0

    for row in videos:
        status = (row.get("processing_status") or "ok").strip().lower()
        readable = (row.get("readable") or "true").strip().lower()
        if status != "ok" or readable == "false":
            logger.warning("Skipping non-readable manifest entry %s (status=%s)", row.get("video_id"), status)
            skipped += 1
            continue

        vpath, is_positive, target_cls = resolve_manifest_row(row, args.root_dir)
        if not vpath.exists():
            logger.warning("Skipping missing video file: %s", vpath)
            skipped += 1
            continue

        cap = cv2.VideoCapture(str(vpath))
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 25.0)
        step = max(1, int(round((fps if fps > 0 else 25.0) / args.sample_fps)))

        max_smoke = 0.0
        max_fire = 0.0
        idx = 0
        sampled = 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if idx % step == 0:
                inp = letterbox_bgr(frame, 640)
                t0 = time.perf_counter()
                out = session.run(None, {input_name: inp})[0]
                latencies_ms.append((time.perf_counter() - t0) * 1000.0)
                s_sc, f_sc = max_class_scores(out)
                max_smoke = max(max_smoke, s_sc)
                max_fire = max(max_fire, f_sc)
                sampled += 1
            idx += 1
        cap.release()

        score = max_fire if target_cls == "fire" else max_smoke
        pred_pos = score >= args.threshold
        if is_positive and pred_pos:
            tp += 1
        elif not is_positive and pred_pos:
            fp += 1
        elif not is_positive and not pred_pos:
            tn += 1
        else:
            fn += 1

        per_video.append(
            {
                "video_id": row["video_id"],
                "target_class": target_cls,
                "ground_truth_positive": is_positive,
                "predicted_positive": pred_pos,
                "max_score": round(score, 4),
                "frames_sampled": sampled,
            }
        )

    recall = tp / max(1, tp + fn)
    specificity = tn / max(1, tn + fp)
    fpr = fp / max(1, tn + fp)
    summary = {
        "onnx_model": args.onnx,
        "manifest": str(args.manifest),
        "threshold": args.threshold,
        "sample_fps": args.sample_fps,
        "videos_evaluated": len(per_video),
        "videos_skipped": skipped,
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "clip_recall": round(recall, 4),
        "clip_specificity": round(specificity, 4),
        "false_positive_rate": round(fpr, 4),
        "cpu_latency_ms_mean": round(float(np.mean(latencies_ms)), 2) if latencies_ms else 0.0,
        "cpu_latency_ms_p95": round(float(np.percentile(latencies_ms, 95)), 2) if latencies_ms else 0.0,
        "videos": per_video,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps({k: v for k, v in summary.items() if k != "videos"}, indent=2))


if __name__ == "__main__":
    main()
