"""T2.2 Step 1 & 4: Export YOLO11n/YOLO11s to ONNX (opset=17), verify consistency, and benchmark CPU."""

from __future__ import annotations

import hashlib
import json
import os
import platform
import shutil
import time
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import psutil
from PIL import Image
from ultralytics import YOLO

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
VAL_IMAGES_DIR = PHASE2_DIR / "yolo_dataset" / "val" / "images"
CKPT_BASE = ROOT / "amber" / "models" / "checkpoints" / "t21_runs" / "colab_outputs" / "outputs"
T22_DIR = PHASE2_DIR / "t22_validation"
T22_DIR.mkdir(parents=True, exist_ok=True)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def letterbox_pil(img: Image.Image, size: int = 640) -> tuple[np.ndarray, float, tuple[float, float]]:
    w, h = img.size
    scale = min(size / w, size / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = img.resize((nw, nh), Image.Resampling.BILINEAR)
    canvas = Image.new("RGB", (size, size), (114, 114, 114))
    pw, ph = (size - nw) / 2.0, (size - nh) / 2.0
    canvas.paste(resized, (int(round(pw)), int(round(ph))))
    arr = np.asarray(canvas, dtype=np.float32) / 255.0
    return np.transpose(arr, (2, 0, 1))[None, ...], scale, (pw, ph)


def nms_xyxy(boxes: np.ndarray, scores: np.ndarray, iou_thresh: float = 0.45) -> list[int]:
    if len(boxes) == 0:
        return []
    x1, y1, x2, y2 = boxes[:, 0], boxes[:, 1], boxes[:, 2], boxes[:, 3]
    areas = np.maximum(0.0, x2 - x1) * np.maximum(0.0, y2 - y1)
    order = scores.argsort()[::-1]
    keep: list[int] = []
    while order.size > 0:
        i = int(order[0])
        keep.append(i)
        if order.size == 1:
            break
        xx1 = np.maximum(x1[i], x1[order[1:]])
        yy1 = np.maximum(y1[i], y1[order[1:]])
        xx2 = np.minimum(x2[i], x2[order[1:]])
        yy2 = np.minimum(y2[i], y2[order[1:]])
        inter = np.maximum(0.0, xx2 - xx1) * np.maximum(0.0, yy2 - yy1)
        union = areas[i] + areas[order[1:]] - inter + 1e-9
        order = order[1:][inter / union <= iou_thresh]
    return keep


def decode_onnx_output(
    raw_out: np.ndarray,
    orig_w: int,
    orig_h: int,
    scale: float,
    pad: tuple[float, float],
    conf_thresh: float = 0.25,
) -> list[tuple[int, float, list[float]]]:
    preds = np.squeeze(raw_out, axis=0)
    if preds.ndim == 2 and preds.shape[0] < preds.shape[1]:
        preds = preds.T
    boxes_xywh = preds[:, :4]
    cls_scores = preds[:, 4:]
    cls_ids = np.argmax(cls_scores, axis=1)
    scores = cls_scores[np.arange(len(cls_scores)), cls_ids]
    mask = scores >= conf_thresh
    if not np.any(mask):
        return []
    boxes_xywh, scores, cls_ids = boxes_xywh[mask], scores[mask], cls_ids[mask]
    pw, ph = pad
    x1 = np.clip((boxes_xywh[:, 0] - boxes_xywh[:, 2] / 2.0 - pw) / scale, 0.0, float(orig_w))
    y1 = np.clip((boxes_xywh[:, 1] - boxes_xywh[:, 3] / 2.0 - ph) / scale, 0.0, float(orig_h))
    x2 = np.clip((boxes_xywh[:, 0] + boxes_xywh[:, 2] / 2.0 - pw) / scale, 0.0, float(orig_w))
    y2 = np.clip((boxes_xywh[:, 1] + boxes_xywh[:, 3] / 2.0 - ph) / scale, 0.0, float(orig_h))
    xyxy = np.stack([x1, y1, x2, y2], axis=1)
    keep = nms_xyxy(xyxy, scores, 0.45)
    return [(int(cls_ids[k]), float(scores[k]), xyxy[k].tolist()) for k in keep]


def box_iou(a: list[float], b: list[float]) -> float:
    ix1, iy1 = max(a[0], b[0]), max(a[1], b[1])
    ix2, iy2 = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
    area_a = max(0.0, a[2] - a[0]) * max(0.0, a[3] - a[1])
    area_b = max(0.0, b[2] - b[0]) * max(0.0, b[3] - b[1])
    return inter / max(1e-9, area_a + area_b - inter)


def export_and_verify(name: str, sample_images: list[Path]) -> dict[str, object]:
    pt_path = CKPT_BASE / name / "best.pt"
    assert pt_path.is_file(), f"Missing {pt_path}"
    model = YOLO(str(pt_path))
    exported = Path(model.export(format="onnx", opset=17, imgsz=640, simplify=True, device="cpu"))
    onnx_dst = T22_DIR / f"{name}.onnx"
    shutil.move(str(exported), str(onnx_dst))

    onnx_model = onnx.load(str(onnx_dst))
    onnx.checker.check_model(onnx_model)

    session = ort.InferenceSession(str(onnx_dst), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name

    # Consistency check on 20 val images (PyTorch CPU vs ONNX Runtime CPU)
    pt_cpu = YOLO(str(pt_path))
    exact_count_matches = 0
    matched_ious: list[float] = []
    score_diffs: list[float] = []

    for img_p in sample_images[:20]:
        with Image.open(img_p) as im:
            rgb = im.convert("RGB")
            w, h = rgb.size
            inp, sc, pad = letterbox_pil(rgb, 640)
            onnx_dets = decode_onnx_output(session.run(None, {input_name: inp})[0], w, h, sc, pad, 0.25)
            pt_res = pt_cpu.predict(source=rgb, conf=0.25, iou=0.45, imgsz=640, device="cpu", verbose=False)[0]
            pt_dets = [
                (int(b.cls.item()), float(b.conf.item()), [float(v) for v in b.xyxy[0].tolist()])
                for b in pt_res.boxes
            ]

        if len(onnx_dets) == len(pt_dets):
            exact_count_matches += 1
        for oc, os_, ob in onnx_dets:
            same_cls = [(pc, ps, pb) for pc, ps, pb in pt_dets if pc == oc]
            if same_cls:
                best = max(same_cls, key=lambda t: box_iou(ob, t[2]))
                iou = box_iou(ob, best[2])
                if iou >= 0.5:
                    matched_ious.append(iou)
                    score_diffs.append(abs(os_ - best[1]))

    # CPU Benchmark: 10 warmup + 100 timed iterations on real val images
    proc = psutil.Process(os.getpid())
    rss_before_mb = proc.memory_info().rss / (1024**2)

    bench_imgs = []
    for img_p in sample_images[:100]:
        with Image.open(img_p) as im:
            bench_imgs.append(im.convert("RGB"))

    for i in range(10):
        inp, sc, pad = letterbox_pil(bench_imgs[i % len(bench_imgs)], 640)
        _ = session.run(None, {input_name: inp})

    raw_lat_ms: list[float] = []
    e2e_lat_ms: list[float] = []
    peak_rss_mb = rss_before_mb

    for i in range(100):
        rgb = bench_imgs[i % len(bench_imgs)]
        w, h = rgb.size
        t_e2e_0 = time.perf_counter()
        inp, sc, pad = letterbox_pil(rgb, 640)
        t_ort_0 = time.perf_counter()
        raw_out = session.run(None, {input_name: inp})[0]
        raw_lat_ms.append((time.perf_counter() - t_ort_0) * 1000.0)
        _ = decode_onnx_output(raw_out, w, h, sc, pad, 0.25)
        e2e_lat_ms.append((time.perf_counter() - t_e2e_0) * 1000.0)
        if i % 20 == 0:
            peak_rss_mb = max(peak_rss_mb, proc.memory_info().rss / (1024**2))

    raw_arr = np.array(raw_lat_ms)
    e2e_arr = np.array(e2e_lat_ms)

    return {
        "model": name,
        "onnx_path": str(onnx_dst),
        "onnx_size_mb": round(onnx_dst.stat().st_size / (1024**2), 2),
        "onnx_sha256": sha256_file(onnx_dst),
        "export_config": {"opset": 17, "imgsz": 640, "simplify": True, "dynamic": False},
        "consistency_20_val_images": {
            "exact_detection_count_matches": exact_count_matches,
            "matched_boxes": len(matched_ious),
            "mean_box_iou": round(float(np.mean(matched_ious)), 4) if matched_ious else None,
            "max_score_diff": round(float(np.max(score_diffs)), 5) if score_diffs else None,
            "mean_score_diff": round(float(np.mean(score_diffs)), 5) if score_diffs else None,
        },
        "cpu_benchmark_100_images": {
            "warmup_runs": 10,
            "timed_runs": 100,
            "ort_only_ms": {
                "mean": round(float(np.mean(raw_arr)), 2),
                "p50": round(float(np.percentile(raw_arr, 50)), 2),
                "p95": round(float(np.percentile(raw_arr, 95)), 2),
                "p99": round(float(np.percentile(raw_arr, 99)), 2),
            },
            "e2e_ms": {
                "mean": round(float(np.mean(e2e_arr)), 2),
                "p50": round(float(np.percentile(e2e_arr, 50)), 2),
                "p95": round(float(np.percentile(e2e_arr, 95)), 2),
                "p99": round(float(np.percentile(e2e_arr, 99)), 2),
            },
            "e2e_throughput_fps": round(1000.0 / float(np.mean(e2e_arr)), 2),
            "rss_before_mb": round(rss_before_mb, 1),
            "peak_rss_mb": round(peak_rss_mb, 1),
        },
    }


def main() -> None:
    sample_images = sorted(VAL_IMAGES_DIR.iterdir())[:100]
    report = {
        "machine": {
            "platform": platform.platform(),
            "processor": platform.processor(),
            "cpu_count_logical": os.cpu_count(),
            "onnxruntime_version": ort.__version__,
            "providers": ["CPUExecutionProvider"],
        },
        "models": {},
    }
    for name in ("yolo11n", "yolo11s"):
        report["models"][name] = export_and_verify(name, sample_images)

    out_path = T22_DIR / "t22_export_and_cpu_benchmark.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
