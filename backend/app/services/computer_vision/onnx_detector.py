"""ONNX Runtime fire/smoke detector, video frame sampler, and model registry."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import io
import json
import logging
from pathlib import Path
import time
from typing import Any, Optional

import numpy as np
from PIL import Image, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.exceptions import AMBERException, ResourceNotFoundError
from app.models.domain import CameraDetection
from app.schemas.cv import (
    UNCALIBRATED_CONFIDENCE_NOTE,
    CVDetectionBox,
    CVHealthResponse,
    CVModelInfo,
)
from app.schemas.detection import DetectionEventCreate
from app.services.computer_vision import BaseFireDetector, VisionDetectionResult
from app.services.computer_vision.base import CVBoundingBoxResult, CVInferenceOutput
from app.services.intelligence import create_detection_event

logger = logging.getLogger("amber.cv")

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".avi", ".mov", ".mkv"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024
MAX_IMAGE_DIMENSION = 8192
MAX_VIDEO_BYTES = 50 * 1024 * 1024
CV_INFERENCE_TIMEOUT_SEC = 10.0


class ModelNotLoadedError(AMBERException):
    """Raised when no trained ONNX checkpoint is available on disk."""

    def __init__(self, message: str) -> None:
        super().__init__(
            message=message,
            code="MODEL_NOT_LOADED",
            status_code=503,
        )


class InvalidMediaError(AMBERException):
    """Raised when uploaded image/video media fails format or decode validation."""

    def __init__(self, message: str) -> None:
        super().__init__(
            message=message,
            code="INVALID_MEDIA",
            status_code=400,
        )


@dataclass(frozen=True)
class LoadedModelConfig:
    """Resolved model manifest plus checkpoint path."""

    info: CVModelInfo
    onnx_path: Path


def _configs_dir(settings: Settings) -> Path:
    return settings.amber_root / "models" / "configs"


def _checkpoints_dir(settings: Settings) -> Path:
    return settings.resolve_path(settings.model_checkpoints_dir)


def list_configured_models(settings: Optional[Settings] = None) -> list[CVModelInfo]:
    """Read model config JSON manifests from models/configs/ and check checkpoint presence."""
    cfg = settings or get_settings()
    cdir = _configs_dir(cfg)
    ckpt_dir = _checkpoints_dir(cfg)
    if not cdir.exists():
        return []

    models: list[CVModelInfo] = []
    for json_file in sorted(cdir.glob("*.json")):
        try:
            raw = json.loads(json_file.read_text(encoding="utf-8"))
            ckpt_rel = raw.get("checkpoint_file", f"{raw['model_name']}.onnx")
            ckpt_path = ckpt_dir / ckpt_rel
            class_names = {int(k): str(v) for k, v in raw.get("class_names", {0: "smoke", 1: "fire"}).items()}
            models.append(
                CVModelInfo(
                    model_name=str(raw["model_name"]),
                    model_version=str(raw.get("model_version", "0.1.0")),
                    architecture=str(raw.get("architecture", "yolo11")),
                    input_size=int(raw.get("input_size", 640)),
                    class_names=class_names,
                    calibrated_thresholds={
                        str(k): float(v) for k, v in raw.get("calibrated_thresholds", {}).items()
                    },
                    checkpoint_present=ckpt_path.is_file(),
                    sha256=raw.get("sha256"),
                    notes=raw.get("notes"),
                )
            )
        except Exception as exc:
            logger.warning("Skipping invalid CV model config %s: %s", json_file.name, exc)
    return models


def resolve_model_config(
    model_name: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> LoadedModelConfig:
    """Resolve an available ONNX checkpoint or raise 503 MODEL_NOT_LOADED."""
    cfg = settings or get_settings()
    ckpt_dir = _checkpoints_dir(cfg)
    cdir = _configs_dir(cfg)

    configs = list_configured_models(cfg)
    if model_name:
        configs = [m for m in configs if m.model_name == model_name]

    for info in configs:
        if info.checkpoint_present:
            raw = json.loads((cdir / f"{info.model_name}.json").read_text(encoding="utf-8"))
            ckpt_file = raw.get("checkpoint_file", f"{info.model_name}.onnx")
            return LoadedModelConfig(info=info, onnx_path=ckpt_dir / ckpt_file)

    # Fallback: check for any *.onnx directly in models/checkpoints/
    if ckpt_dir.exists() and not model_name:
        onnx_files = sorted(ckpt_dir.glob("*.onnx"))
        if onnx_files:
            chosen = onnx_files[0]
            info = CVModelInfo(
                model_name=chosen.stem,
                model_version="unversioned",
                architecture="yolo11-onnx",
                input_size=640,
                class_names={0: "smoke", 1: "fire"},
                calibrated_thresholds={"smoke": 0.25, "fire": 0.25},
                checkpoint_present=True,
                notes="Auto-discovered ONNX checkpoint without config manifest.",
            )
            return LoadedModelConfig(info=info, onnx_path=chosen)

    raise ModelNotLoadedError(
        "No trained ONNX fire/smoke model checkpoint is loaded in models/checkpoints/. "
        "Complete T2.1/T2.2 ONNX export and place the .onnx file + config manifest before running CV inference."
    )


_DETECTOR_CACHE: dict[tuple[str, str], "ONNXFireDetector"] = {}


def get_cached_detector(
    model_name: Optional[str] = None,
    settings: Optional[Settings] = None,
) -> "ONNXFireDetector":
    """Lazily load and cache ONNXFireDetector, verifying SHA-256 if configured."""
    config = resolve_model_config(model_name=model_name, settings=settings)
    cache_key = (config.info.model_name, str(config.onnx_path))
    cached = _DETECTOR_CACHE.get(cache_key)
    if cached is not None and cached.is_available():
        return cached

    if config.info.sha256:
        import hashlib

        h = hashlib.sha256(config.onnx_path.read_bytes()).hexdigest()
        if h != config.info.sha256:
            raise ModelNotLoadedError(
                f"Checkpoint SHA-256 mismatch for '{config.onnx_path.name}'."
            )

    detector = ONNXFireDetector(config)
    _DETECTOR_CACHE[cache_key] = detector
    return detector


def validate_and_decode_image(raw_bytes: bytes, filename: str) -> Image.Image:
    """Validate uploaded image size, extension, actual format, dimensions, and decode RGB."""
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise InvalidMediaError(
            f"Unsupported image extension '{ext}'. Allowed: {sorted(ALLOWED_IMAGE_EXTENSIONS)}"
        )
    if not raw_bytes or len(raw_bytes) > MAX_IMAGE_BYTES:
        raise InvalidMediaError(f"Image size must be between 1 byte and {MAX_IMAGE_BYTES} bytes.")
    try:
        with Image.open(io.BytesIO(raw_bytes)) as probe:
            actual_format = (probe.format or "").upper()
            if actual_format not in ALLOWED_PIL_FORMATS:
                raise InvalidMediaError(
                    f"Image content format '{actual_format or 'UNKNOWN'}' is not allowed. "
                    f"Allowed formats: {sorted(ALLOWED_PIL_FORMATS)}"
                )
            w, h = probe.size
            if w <= 0 or h <= 0 or max(w, h) > MAX_IMAGE_DIMENSION:
                raise InvalidMediaError(
                    f"Image dimensions {w}x{h} exceed allowed limit ({MAX_IMAGE_DIMENSION}px)."
                )
            probe.verify()
        with Image.open(io.BytesIO(raw_bytes)) as decoded:
            return decoded.convert("RGB")
    except InvalidMediaError:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise InvalidMediaError(f"Corrupt or unreadable image file: {exc}") from exc


def _letterbox_rgb(
    img: Image.Image, target_size: int = 640
) -> tuple[np.ndarray, float, tuple[float, float]]:
    """Resize RGB image with aspect-ratio padding to (1, 3, target_size, target_size)."""
    w, h = img.size
    scale = min(target_size / w, target_size / h)
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = img.resize((nw, nh), Image.Resampling.BILINEAR)

    canvas = Image.new("RGB", (target_size, target_size), (114, 114, 114))
    pad_w = (target_size - nw) / 2.0
    pad_h = (target_size - nh) / 2.0
    canvas.paste(resized, (int(round(pad_w)), int(round(pad_h))))

    arr = np.asarray(canvas, dtype=np.float32) / 255.0
    arr = np.transpose(arr, (2, 0, 1))[None, ...]
    return arr, scale, (pad_w, pad_h)


def _nms_xyxy(boxes: np.ndarray, scores: np.ndarray, iou_thresh: float = 0.45) -> list[int]:
    """Pure-NumPy greedy Non-Maximum Suppression."""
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
        ious = inter / union
        order = order[1:][ious <= iou_thresh]
    return keep


class ONNXFireDetector(BaseFireDetector):
    """CPU ONNX Runtime fire/smoke detector supporting exported Ultralytics YOLO11 models."""

    def __init__(self, config: LoadedModelConfig) -> None:
        try:
            import onnxruntime as ort
        except ImportError as exc:
            raise ModelNotLoadedError(
                "onnxruntime is not installed in the backend environment."
            ) from exc

        if not config.onnx_path.is_file():
            raise ModelNotLoadedError(f"Checkpoint not found: {config.onnx_path}")

        self.config = config
        self.session = ort.InferenceSession(
            str(config.onnx_path),
            providers=["CPUExecutionProvider"],
        )
        self.input_name = self.session.get_inputs()[0].name

    def detect_pil(self, img: Image.Image) -> tuple[list[VisionDetectionResult], float]:
        """Run inference on an RGB PIL image and return detections + latency ms."""
        orig_w, orig_h = img.size
        size = self.config.info.input_size
        inp, scale, (pad_w, pad_h) = _letterbox_rgb(img, target_size=size)

        t0 = time.perf_counter()
        raw_out = self.session.run(None, {self.input_name: inp})[0]
        latency_ms = (time.perf_counter() - t0) * 1000.0

        # Ultralytics YOLO ONNX output shape: (1, 4 + nc, num_preds) -> transpose to (num_preds, 4 + nc)
        preds = np.squeeze(raw_out, axis=0)
        if preds.ndim == 2 and preds.shape[0] < preds.shape[1]:
            preds = preds.T

        if preds.ndim != 2 or preds.shape[1] < 6:
            return [], round(latency_ms, 2)

        boxes_xywh = preds[:, :4]
        cls_scores = preds[:, 4:]
        cls_ids = np.argmax(cls_scores, axis=1)
        scores = cls_scores[np.arange(len(cls_scores)), cls_ids]

        thresholds = self.config.info.calibrated_thresholds
        class_names = self.config.info.class_names

        keep_mask = np.zeros(len(scores), dtype=bool)
        for i, (cid, sc) in enumerate(zip(cls_ids, scores)):
            label = class_names.get(int(cid), "smoke").lower()
            if label == "flame":
                label = "fire"
            thresh = thresholds.get(label, 0.25)
            if sc >= thresh:
                keep_mask[i] = True

        if not np.any(keep_mask):
            return [], round(latency_ms, 2)

        boxes_xywh = boxes_xywh[keep_mask]
        scores = scores[keep_mask]
        cls_ids = cls_ids[keep_mask]

        # Convert cx,cy,w,h in letterbox coords -> x1,y1,x2,y2 in original image pixels
        x1 = (boxes_xywh[:, 0] - boxes_xywh[:, 2] / 2.0 - pad_w) / scale
        y1 = (boxes_xywh[:, 1] - boxes_xywh[:, 3] / 2.0 - pad_h) / scale
        x2 = (boxes_xywh[:, 0] + boxes_xywh[:, 2] / 2.0 - pad_w) / scale
        y2 = (boxes_xywh[:, 1] + boxes_xywh[:, 3] / 2.0 - pad_h) / scale

        boxes_xyxy = np.stack(
            [
                np.clip(x1, 0.0, float(orig_w)),
                np.clip(y1, 0.0, float(orig_h)),
                np.clip(x2, 0.0, float(orig_w)),
                np.clip(y2, 0.0, float(orig_h)),
            ],
            axis=1,
        )

        keep_indices = _nms_xyxy(boxes_xyxy, scores, iou_thresh=0.45)
        results: list[VisionDetectionResult] = []
        for idx in keep_indices:
            bx1, by1, bx2, by2 = boxes_xyxy[idx]
            if bx2 <= bx1 or by2 <= by1:
                continue
            raw_label = class_names.get(int(cls_ids[idx]), "smoke").lower()
            norm_label = "fire" if raw_label == "flame" else raw_label
            if norm_label not in ("fire", "smoke"):
                continue
            results.append(
                VisionDetectionResult(
                    label=norm_label,
                    confidence=float(np.clip(scores[idx], 0.0, 1.0)),
                    bbox_xyxy=(float(bx1), float(by1), float(bx2), float(by2)),
                    model_name=self.config.info.model_name,
                )
            )

        return results, round(latency_ms, 2)

    def detect(self, image_path: str) -> list[VisionDetectionResult]:
        """Run fire/smoke inference on a single image file path."""
        with Image.open(image_path) as im:
            results, _ = self.detect_pil(im.convert("RGB"))
            return results

    @property
    def model_name(self) -> str:
        return self.config.info.model_name

    @property
    def model_version(self) -> str:
        return self.config.info.model_version

    def is_available(self) -> bool:
        return self.config.onnx_path.is_file()

    def runtime_info(self) -> dict[str, Any]:
        return {
            "backend": "onnxruntime_cpu",
            "input_size": self.config.info.input_size,
            "checkpoint": self.config.onnx_path.name,
        }

    def detect_image(self, image: Image.Image) -> CVInferenceOutput:
        """Model-independent BaseFireDetector inference entrypoint."""
        results, latency_ms = self.detect_pil(image)
        w, h = image.size
        boxes = [
            CVBoundingBoxResult(
                label=r.label,
                confidence=round(r.confidence, 4),
                bbox_xyxy=tuple(round(v, 2) for v in r.bbox_xyxy),  # type: ignore[arg-type]
                bbox_norm=(
                    round(r.bbox_xyxy[0] / max(1, w), 4),
                    round(r.bbox_xyxy[1] / max(1, h), 4),
                    round(r.bbox_xyxy[2] / max(1, w), 4),
                    round(r.bbox_xyxy[3] / max(1, h), 4),
                ),
            )
            for r in results
        ]
        return CVInferenceOutput(
            model_name=self.config.info.model_name,
            model_version=self.config.info.model_version,
            runtime_backend="onnxruntime_cpu",
            detections=boxes,
            inference_duration_ms=latency_ms,
            image_width=w,
            image_height=h,
        )


def results_to_boxes(
    results: list[VisionDetectionResult],
    width: int,
    height: int,
) -> list[CVDetectionBox]:
    """Convert VisionDetectionResult objects into API CVDetectionBox schemas."""
    boxes: list[CVDetectionBox] = []
    w_f = float(max(1, width))
    h_f = float(max(1, height))
    for r in results:
        x1, y1, x2, y2 = r.bbox_xyxy
        label = "fire" if r.label == "fire" else "smoke"
        boxes.append(
            CVDetectionBox(
                label=label,
                confidence=round(r.confidence, 4),
                bbox_xyxy=[round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)],
                bbox_norm=[
                    round(x1 / w_f, 4),
                    round(y1 / h_f, 4),
                    round(x2 / w_f, 4),
                    round(y2 / h_f, 4),
                ],
            )
        )
    return boxes


def persist_cv_detection(
    db: Session,
    *,
    latitude: float,
    longitude: float,
    camera_id: str,
    model_name: str,
    model_version: str,
    inference_ms: float,
    boxes: list[CVDetectionBox],
    is_simulated: bool,
    extra_evidence: Optional[dict[str, Any]] = None,
) -> str:
    """Persist a CV detection as DetectionEvent(source_type='cv_camera') without auto-Incidents."""
    max_conf = max((b.confidence for b in boxes), default=0.0)
    evidence: dict[str, Any] = {
        "detections": [b.model_dump() for b in boxes],
        "detection_count": len(boxes),
        **(extra_evidence or {}),
    }
    payload = DetectionEventCreate(
        source_type="cv_camera",
        latitude=latitude,
        longitude=longitude,
        detected_at=datetime.now(timezone.utc),
        confidence=max_conf,
        evidence=evidence,
        metadata={
            "camera_id": camera_id,
            "model_name": model_name,
            "model_version": model_version,
            "inference_ms": inference_ms,
            "confidence_note": UNCALIBRATED_CONFIDENCE_NOTE,
        },
        is_simulated=is_simulated,
    )
    created = create_detection_event(db=db, payload=payload)
    return created.id


def sample_video_frames(
    raw_bytes: bytes,
    filename: str,
    sample_fps: float = 1.0,
    max_frames: int = 10,
) -> list[tuple[int, float, Image.Image]]:
    """Decode up to max_frames RGB frames from an uploaded video clip at sample_fps."""
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise InvalidMediaError(
            f"Unsupported video extension '{ext}'. Allowed: {sorted(ALLOWED_VIDEO_EXTENSIONS)}"
        )
    if not raw_bytes or len(raw_bytes) > MAX_VIDEO_BYTES:
        raise InvalidMediaError(f"Video size must be between 1 byte and {MAX_VIDEO_BYTES} bytes.")

    try:
        import cv2
    except ImportError as exc:
        raise AMBERException(
            message="OpenCV (cv2) is not installed in the backend environment for video decoding.",
            code="VIDEO_DECODER_UNAVAILABLE",
            status_code=503,
        ) from exc

    import tempfile

    with tempfile.NamedTemporaryFile(suffix=ext, delete=True) as tmp:
        tmp.write(raw_bytes)
        tmp.flush()
        cap = cv2.VideoCapture(tmp.name)
        if not cap.isOpened():
            raise InvalidMediaError("Could not open uploaded video clip.")
        try:
            native_fps = float(cap.get(cv2.CAP_PROP_FPS) or 25.0)
            if native_fps <= 0:
                native_fps = 25.0
            step = max(1, int(round(native_fps / max(0.1, sample_fps))))
            sampled: list[tuple[int, float, Image.Image]] = []
            idx = 0
            while len(sampled) < max_frames:
                ok, frame_bgr = cap.read()
                if not ok:
                    break
                if idx % step == 0:
                    frame_rgb = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB)
                    sampled.append((idx, round(idx / native_fps, 2), Image.fromarray(frame_rgb)))
                idx += 1
            return sampled
        finally:
            cap.release()


def persist_camera_detection(
    db: Session,
    *,
    camera_id: Optional[str],
    latitude: Optional[float],
    longitude: Optional[float],
    captured_at: Optional[datetime],
    model_name: str,
    model_version: str,
    runtime_backend: str,
    boxes: list[CVDetectionBox],
    image_width: int,
    image_height: int,
    image_reference: str,
    inference_duration_ms: float,
    source_metadata: dict[str, Any],
    is_simulated: bool,
    detection_event_id: Optional[str] = None,
) -> CameraDetection:
    """Persist a camera-based detection in camera_detections (separate from FIRMS)."""
    top_box = max(boxes, key=lambda b: b.confidence, default=None)
    record = CameraDetection(
        detection_event_id=detection_event_id,
        source_type="cv_camera",
        camera_id=camera_id,
        latitude=latitude,
        longitude=longitude,
        captured_at=captured_at,
        processed_at=datetime.now(timezone.utc),
        model_name=model_name,
        model_version=model_version,
        runtime_backend=runtime_backend,
        predicted_class=top_box.label if top_box else "none",
        raw_confidence=top_box.confidence if top_box else 0.0,
        detections_json=[b.model_dump() for b in boxes],
        image_width=image_width,
        image_height=image_height,
        image_reference=image_reference[:255],
        inference_duration_ms=inference_duration_ms,
        source_metadata={
            **source_metadata,
            "confidence_note": UNCALIBRATED_CONFIDENCE_NOTE,
        },
        processing_status="received",
        is_simulated=is_simulated,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def list_camera_detections(
    db: Session,
    *,
    camera_id: Optional[str] = None,
    predicted_class: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> list[CameraDetection]:
    """List persisted camera detections ordered by processed_at descending."""
    q = db.query(CameraDetection)
    if camera_id:
        q = q.filter(CameraDetection.camera_id == camera_id)
    if predicted_class:
        q = q.filter(CameraDetection.predicted_class == predicted_class)
    return (
        q.order_by(CameraDetection.processed_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


def get_camera_detection(db: Session, detection_id: str) -> CameraDetection:
    """Retrieve a single CameraDetection by ID or raise 404."""
    record = db.get(CameraDetection, detection_id)
    if record is None:
        raise ResourceNotFoundError("CameraDetection", detection_id)
    return record


def get_cv_health(settings: Optional[Settings] = None) -> CVHealthResponse:
    """Return CV subsystem readiness without loading weights into memory."""
    import importlib.util

    ort_available = importlib.util.find_spec("onnxruntime") is not None
    models = list_configured_models(settings)
    loaded = sum(1 for m in models if m.checkpoint_present)
    ready = ort_available and loaded > 0
    return CVHealthResponse(
        status="ready" if ready else "awaiting_model",
        onnxruntime_available=ort_available,
        configured_models_count=len(models),
        loaded_models_count=loaded,
        inference_timeout_sec=CV_INFERENCE_TIMEOUT_SEC,
        max_upload_bytes=MAX_IMAGE_BYTES,
        note=(
            "ONNX model checkpoint ready for inference."
            if ready
            else "No trained ONNX checkpoint loaded yet; inference endpoints return 503 MODEL_NOT_LOADED."
        ),
    )
