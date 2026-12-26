"""T2.2 Step 2 & 3: Threshold calibration on D-Fire val (ONLY) and FIRESENSE 49-video eval."""

from __future__ import annotations

import csv
import json
import time
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image

from run_t22_export_and_cpu_bench import box_iou, decode_onnx_output, letterbox_pil

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
VAL_IMG_DIR = PHASE2_DIR / "yolo_dataset" / "val" / "images"
VAL_LBL_DIR = PHASE2_DIR / "yolo_dataset" / "val" / "labels"
FIRESENSE_MANIFEST = PHASE2_DIR / "manifests" / "firesense_eval_manifest.csv"
FIRESENSE_ROOT = ROOT / "Datasets" / "raw" / "phase2" / "firesense"
T22_DIR = PHASE2_DIR / "t22_validation"

THRESHOLDS = [0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60]
CLASS_NAMES = {0: "smoke", 1: "fire"}


def load_val_ground_truth() -> dict[str, tuple[int, int, dict[int, list[list[float]]]]]:
    gt: dict[str, tuple[int, int, dict[int, list[list[float]]]]] = {}
    for img_p in sorted(VAL_IMG_DIR.iterdir()):
        with Image.open(img_p) as im:
            w, h = im.size
        lbl_p = VAL_LBL_DIR / f"{img_p.stem}.txt"
        per_cls: dict[int, list[list[float]]] = {0: [], 1: []}
        txt = lbl_p.read_text(encoding="utf-8").strip()
        if txt:
            for ln in txt.splitlines():
                parts = ln.split()
                cid = int(parts[0])
                xc, yc, bw, bh = map(float, parts[1:5])
                x1 = max(0.0, (xc - bw / 2.0) * w)
                y1 = max(0.0, (yc - bh / 2.0) * h)
                x2 = min(float(w), (xc + bw / 2.0) * w)
                y2 = min(float(h), (yc + bh / 2.0) * h)
                if x2 > x1 and y2 > y1:
                    per_cls[cid].append([x1, y1, x2, y2])
        gt[img_p.name] = (w, h, per_cls)
    return gt


def calibrate_on_val(
    name: str,
    gt: dict[str, tuple[int, int, dict[int, list[list[float]]]]],
) -> dict[str, object]:
    onnx_path = T22_DIR / f"{name}.onnx"
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name

    # Run ONNX CPU inference once across all 3,023 val images with low floor 0.10
    cached_preds: dict[str, list[tuple[int, float, list[float]]]] = {}
    t0 = time.perf_counter()
    for fname, (w, h, _) in gt.items():
        with Image.open(VAL_IMG_DIR / fname) as im:
            rgb = im.convert("RGB")
            inp, sc, pad = letterbox_pil(rgb, 640)
            raw_out = session.run(None, {input_name: inp})[0]
            cached_preds[fname] = decode_onnx_output(raw_out, w, h, sc, pad, conf_thresh=0.10)
    sweep_sec = round(time.perf_counter() - t0, 2)

    neg_images = [fn for fn, (_, _, cdict) in gt.items() if not cdict[0] and not cdict[1]]
    per_class_sweep: dict[str, list[dict[str, float]]] = {"smoke": [], "fire": []}
    selected_thresholds: dict[str, float] = {}

    for cid, cname in CLASS_NAMES.items():
        for th in THRESHOLDS:
            tp = fp = fn = 0
            for fname, (_, _, cdict) in gt.items():
                gt_boxes = cdict[cid]
                preds = [p for p in cached_preds[fname] if p[0] == cid and p[1] >= th]
                preds.sort(key=lambda x: -x[1])
                matched_gt: set[int] = set()
                for _, _, pb in preds:
                    best_i, best_iou = -1, 0.0
                    for gi, gb in enumerate(gt_boxes):
                        if gi in matched_gt:
                            continue
                        iou = box_iou(pb, gb)
                        if iou > best_iou:
                            best_iou = iou
                            best_i = gi
                    if best_iou >= 0.50 and best_i >= 0:
                        matched_gt.add(best_i)
                        tp += 1
                    else:
                        fp += 1
                fn += len(gt_boxes) - len(matched_gt)

            neg_fp_imgs = sum(
                1 for fn_neg in neg_images if any(p[0] == cid and p[1] >= th for p in cached_preds[fn_neg])
            )
            prec = tp / max(1, tp + fp)
            rec = tp / max(1, tp + fn)
            f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
            per_class_sweep[cname].append(
                {
                    "threshold": th,
                    "tp": tp,
                    "fp": fp,
                    "fn": fn,
                    "precision": round(prec, 4),
                    "recall": round(rec, 4),
                    "f1": round(f1, 4),
                    "neg_image_fp_count": neg_fp_imgs,
                    "neg_image_fpr": round(neg_fp_imgs / max(1, len(neg_images)), 4),
                }
            )

        # Criterion: maximize F1 on val (tie-break: higher recall for early-warning safety)
        best_row = max(per_class_sweep[cname], key=lambda r: (r["f1"], r["recall"]))
        selected_thresholds[cname] = best_row["threshold"]

    return {
        "val_images": len(gt),
        "val_negative_images": len(neg_images),
        "val_sweep_duration_sec": sweep_sec,
        "selection_criterion": "Maximize per-class F1 on D-Fire val (IoU>=0.50), tie-breaking on higher Recall.",
        "selected_thresholds": selected_thresholds,
        "per_class_sweep": per_class_sweep,
    }


def eval_firesense(name: str, thresholds: dict[str, float]) -> dict[str, object]:
    onnx_path = T22_DIR / f"{name}.onnx"
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name

    with FIRESENSE_MANIFEST.open("r", encoding="utf-8", newline="") as f:
        videos = list(csv.DictReader(f))

    latencies_ms: list[float] = []
    tp = fp = tn = fn = 0
    false_alarm_videos: list[dict[str, object]] = []
    missed_positive_videos: list[dict[str, object]] = []
    per_video: list[dict[str, object]] = []

    for row in videos:
        vpath = FIRESENSE_ROOT / row["relative_path"]
        is_positive = row["is_positive"] == "True"
        target_cls = row["category"]  # smoke or fire
        target_cid = 0 if target_cls == "smoke" else 1
        th = thresholds[target_cls]

        cap = cv2.VideoCapture(str(vpath), cv2.CAP_MSMF)
        if not cap.isOpened():
            cap = cv2.VideoCapture(str(vpath))
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 25.0)
        step = max(1, int(round((fps if fps > 0 else 25.0) / 1.0)))

        idx = 0
        sampled = 0
        pos_frames = 0
        max_score = 0.0
        first_det_sec: float | None = None

        while True:
            try:
                ok, frame_bgr = cap.read()
            except cv2.error:
                break
            if not ok or frame_bgr is None:
                break
            if idx % step == 0:
                rgb = Image.fromarray(frame_bgr[:, :, ::-1])
                w, h = rgb.size
                inp, sc, pad = letterbox_pil(rgb, 640)
                t0 = time.perf_counter()
                raw_out = session.run(None, {input_name: inp})[0]
                latencies_ms.append((time.perf_counter() - t0) * 1000.0)
                dets = decode_onnx_output(raw_out, w, h, sc, pad, conf_thresh=0.05)
                cls_scores = [d[1] for d in dets if d[0] == target_cid]
                frame_max = max(cls_scores, default=0.0)
                max_score = max(max_score, frame_max)
                if frame_max >= th:
                    pos_frames += 1
                    if first_det_sec is None:
                        first_det_sec = round(idx / (fps if fps > 0 else 25.0), 2)
                sampled += 1
            idx += 1
        cap.release()

        pred_pos = pos_frames >= 1
        if is_positive and pred_pos:
            tp += 1
        elif not is_positive and pred_pos:
            fp += 1
            false_alarm_videos.append(
                {
                    "video_id": row["video_id"],
                    "target_class": target_cls,
                    "max_score": round(max_score, 4),
                    "positive_frames": pos_frames,
                    "frames_sampled": sampled,
                }
            )
        elif not is_positive and not pred_pos:
            tn += 1
        else:
            fn += 1
            missed_positive_videos.append(
                {
                    "video_id": row["video_id"],
                    "target_class": target_cls,
                    "max_score": round(max_score, 4),
                    "frames_sampled": sampled,
                }
            )

        per_video.append(
            {
                "video_id": row["video_id"],
                "target_class": target_cls,
                "ground_truth_positive": is_positive,
                "predicted_positive": pred_pos,
                "positive_frames": pos_frames,
                "frames_sampled": sampled,
                "max_score": round(max_score, 4),
                "first_detection_sec": first_det_sec,
            }
        )

    recall = tp / max(1, tp + fn)
    specificity = tn / max(1, tn + fp)
    fpr = fp / max(1, tn + fp)
    return {
        "sampling_strategy": "uniform_1fps_clip_level",
        "aggregation_rule": "clip_positive if >= 1 sampled frame has target_class score >= calibrated_threshold",
        "thresholds_used": thresholds,
        "videos_evaluated": len(videos),
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "clip_recall": round(recall, 4),
        "clip_specificity": round(specificity, 4),
        "false_positive_rate": round(fpr, 4),
        "ort_latency_ms_mean": round(float(np.mean(latencies_ms)), 2) if latencies_ms else 0.0,
        "ort_latency_ms_p95": round(float(np.percentile(latencies_ms, 95)), 2) if latencies_ms else 0.0,
        "false_alarm_videos": false_alarm_videos,
        "missed_positive_videos": missed_positive_videos,
        "videos": per_video,
    }


def main() -> None:
    gt = load_val_ground_truth()
    out: dict[str, object] = {"models": {}}
    for name in ("yolo11n", "yolo11s"):
        cal_cache = T22_DIR / f"t22_cal_{name}.json"
        if cal_cache.exists():
            cal = json.loads(cal_cache.read_text(encoding="utf-8"))
        else:
            cal = calibrate_on_val(name, gt)
            cal_cache.write_text(json.dumps(cal, indent=2), encoding="utf-8")
        fs = eval_firesense(name, cal["selected_thresholds"])  # type: ignore[arg-type]
        out["models"][name] = {"calibration_val": cal, "firesense_eval": fs}
        print(f"=== {name} ===")
        print("Selected thresholds:", cal["selected_thresholds"])
        print(
            "FIRESENSE:",
            {k: v for k, v in fs.items() if k != "videos"},
        )

    out_path = T22_DIR / "t22_calibration_and_firesense.json"
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print("Saved", out_path)


if __name__ == "__main__":
    main()
