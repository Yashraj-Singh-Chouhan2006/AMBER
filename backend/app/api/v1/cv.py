"""Computer Vision inference, evidence persistence, and health endpoints (Task A1)."""

import asyncio
from datetime import datetime, timezone
import hashlib
import json
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.exceptions import AMBERException
from app.database.session import get_db
from app.schemas.cv import (
    CameraDetectionRead,
    CVDetectionBox,
    CVDetectResponse,
    CVHealthResponse,
    CVImageInferenceResponse,
    CVModelInfo,
    CVVideoFrameDetections,
    CVVideoInferenceResponse,
)
from app.services.computer_vision.onnx_detector import (
    CV_INFERENCE_TIMEOUT_SEC,
    InvalidMediaError,
    MAX_IMAGE_BYTES,
    MAX_VIDEO_BYTES,
    ONNXFireDetector,
    get_cached_detector,
    get_camera_detection,
    get_cv_health,
    list_camera_detections,
    list_configured_models,
    persist_camera_detection,
    persist_cv_detection,
    results_to_boxes,
    sample_video_frames,
    validate_and_decode_image,
)

router = APIRouter(prefix="/cv", tags=["Computer Vision"])


async def _read_bounded(upload: UploadFile, max_bytes: int) -> bytes:
    """Read an UploadFile in chunks, aborting immediately if max_bytes is exceeded."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(65536)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise InvalidMediaError(
                f"Upload exceeds maximum allowed size of {max_bytes} bytes."
            )
        chunks.append(chunk)
    return b"".join(chunks)


def get_cv_detector(model_name: Optional[str] = Query(default=None)) -> ONNXFireDetector:
    """Dependency resolving a lazily loaded ONNXFireDetector (or raising 503 if none loaded)."""
    return get_cached_detector(model_name=model_name)


def _parse_iso_utc(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:
        raise AMBERException(
            message=f"Invalid ISO 8601 timestamp '{value}'.",
            code="INVALID_TIMESTAMP",
            status_code=422,
        ) from exc
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _parse_json_metadata(value: Optional[str]) -> dict[str, Any]:
    if not value:
        return {}
    try:
        parsed = json.loads(value)
    except json.JSONDecodeError as exc:
        raise AMBERException(
            message="source_metadata must be a valid JSON object string.",
            code="INVALID_METADATA",
            status_code=422,
        ) from exc
    if not isinstance(parsed, dict):
        raise AMBERException(
            message="source_metadata must decode to a JSON object.",
            code="INVALID_METADATA",
            status_code=422,
        )
    return parsed


@router.get("/health", response_model=CVHealthResponse)
def cv_health() -> CVHealthResponse:
    """Report CV runtime and checkpoint readiness."""
    return get_cv_health()


@router.get("/models", response_model=list[CVModelInfo])
def get_cv_models() -> list[CVModelInfo]:
    """List configured CV detector models and whether ONNX weights are present."""
    return list_configured_models()


@router.get("/detections", response_model=list[CameraDetectionRead])
def get_cv_detections(
    camera_id: Optional[str] = Query(default=None),
    predicted_class: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> list[CameraDetectionRead]:
    """List persisted camera-based CV detections (separate from FIRMS)."""
    rows = list_camera_detections(
        db,
        camera_id=camera_id,
        predicted_class=predicted_class,
        limit=limit,
        offset=offset,
    )
    return [CameraDetectionRead.model_validate(r) for r in rows]


@router.get("/detections/{detection_id}", response_model=CameraDetectionRead)
def get_cv_detection_by_id(
    detection_id: str,
    db: Session = Depends(get_db),
) -> CameraDetectionRead:
    """Retrieve a single persisted CameraDetection by ID."""
    return CameraDetectionRead.model_validate(get_camera_detection(db, detection_id))


@router.post("/detect", response_model=CVDetectResponse)
async def detect_unified(
    file: UploadFile = File(...),
    camera_id: Optional[str] = Form(default=None),
    latitude: Optional[float] = Form(default=None, ge=-90.0, le=90.0),
    longitude: Optional[float] = Form(default=None, ge=-180.0, le=180.0),
    captured_at: Optional[str] = Form(default=None),
    source_metadata: Optional[str] = Form(default=None),
    persist: bool = Form(default=True),
    is_simulated: bool = Form(default=False),
    detector: ONNXFireDetector = Depends(get_cv_detector),
    db: Session = Depends(get_db),
) -> CVDetectResponse:
    """Primary Task A1 image inference endpoint with CameraDetection persistence."""
    parsed_captured_at = _parse_iso_utc(captured_at)
    parsed_metadata = _parse_json_metadata(source_metadata)

    raw_bytes = await _read_bounded(file, MAX_IMAGE_BYTES)
    img = validate_and_decode_image(raw_bytes, file.filename or "upload.jpg")
    img_sha = hashlib.sha256(raw_bytes).hexdigest()[:16]
    image_ref = f"{file.filename or 'upload.jpg'}#sha256:{img_sha}"

    try:
        output = await asyncio.wait_for(
            asyncio.to_thread(detector.detect_image, img),
            timeout=CV_INFERENCE_TIMEOUT_SEC,
        )
    except asyncio.TimeoutError as exc:
        raise AMBERException(
            message=f"CV inference exceeded {CV_INFERENCE_TIMEOUT_SEC}s timeout.",
            code="INFERENCE_TIMEOUT",
            status_code=504,
        ) from exc

    boxes = [
        CVDetectionBox(
            label="fire" if d.label == "fire" else "smoke",
            confidence=round(d.confidence, 4),
            bbox_xyxy=list(d.bbox_xyxy),
            bbox_norm=list(d.bbox_norm),
        )
        for d in output.detections
    ]
    top_box = max(boxes, key=lambda b: b.confidence, default=None)

    detection_id: Optional[str] = None
    event_id: Optional[str] = None
    processed_at = datetime.now(timezone.utc)

    if persist:
        if latitude is not None and longitude is not None:
            event_id = persist_cv_detection(
                db,
                latitude=latitude,
                longitude=longitude,
                camera_id=camera_id or "unspecified-camera",
                model_name=output.model_name,
                model_version=output.model_version,
                inference_ms=output.inference_duration_ms,
                boxes=boxes,
                is_simulated=is_simulated,
            )
        cam_record = persist_camera_detection(
            db,
            camera_id=camera_id,
            latitude=latitude,
            longitude=longitude,
            captured_at=parsed_captured_at,
            model_name=output.model_name,
            model_version=output.model_version,
            runtime_backend=output.runtime_backend,
            boxes=boxes,
            image_width=output.image_width,
            image_height=output.image_height,
            image_reference=image_ref,
            inference_duration_ms=output.inference_duration_ms,
            source_metadata=parsed_metadata,
            is_simulated=is_simulated,
            detection_event_id=event_id,
        )
        detection_id = cam_record.id
        processed_at = cam_record.processed_at

    return CVDetectResponse(
        detection_id=detection_id,
        source_type="cv_camera",
        model_name=output.model_name,
        model_version=output.model_version,
        runtime_backend=output.runtime_backend,
        predicted_class=top_box.label if top_box else "none",
        raw_confidence=top_box.confidence if top_box else 0.0,
        detections=boxes,
        image_width=output.image_width,
        image_height=output.image_height,
        inference_duration_ms=output.inference_duration_ms,
        processed_at=processed_at,
        captured_at=parsed_captured_at,
        camera_id=camera_id,
        latitude=latitude,
        longitude=longitude,
        processing_status="received",
        persisted_detection_event_id=event_id,
    )


@router.post("/detect/image", response_model=CVImageInferenceResponse)
async def detect_image(
    file: UploadFile = File(...),
    latitude: Optional[float] = Form(default=None, ge=-90.0, le=90.0),
    longitude: Optional[float] = Form(default=None, ge=-180.0, le=180.0),
    camera_id: str = Form(default="upload-camera"),
    persist: bool = Form(default=False),
    is_simulated: bool = Form(default=False),
    detector: ONNXFireDetector = Depends(get_cv_detector),
    db: Session = Depends(get_db),
) -> CVImageInferenceResponse:
    """Run fire/smoke ONNX inference on an uploaded image (503 if model weights missing)."""
    raw_bytes = await _read_bounded(file, MAX_IMAGE_BYTES)
    img = validate_and_decode_image(raw_bytes, file.filename or "upload.jpg")

    results, latency_ms = detector.detect_pil(img)
    w, h = img.size
    boxes = results_to_boxes(results, width=w, height=h)

    event_id: Optional[str] = None
    if persist:
        if latitude is None or longitude is None:
            raise InvalidMediaError(
                "latitude and longitude are required when persist=true."
            )
        event_id = persist_cv_detection(
            db,
            latitude=latitude,
            longitude=longitude,
            camera_id=camera_id,
            model_name=detector.config.info.model_name,
            model_version=detector.config.info.model_version,
            inference_ms=latency_ms,
            boxes=boxes,
            is_simulated=is_simulated,
        )

    return CVImageInferenceResponse(
        model_name=detector.config.info.model_name,
        model_version=detector.config.info.model_version,
        inference_latency_ms=latency_ms,
        image_width=w,
        image_height=h,
        detections=boxes,
        persisted_detection_event_id=event_id,
    )


@router.post("/detect/video", response_model=CVVideoInferenceResponse)
async def detect_video(
    file: UploadFile = File(...),
    sample_fps: float = Form(default=1.0, ge=0.2, le=5.0),
    max_frames: int = Form(default=10, ge=1, le=30),
    latitude: Optional[float] = Form(default=None, ge=-90.0, le=90.0),
    longitude: Optional[float] = Form(default=None, ge=-180.0, le=180.0),
    camera_id: str = Form(default="upload-video-camera"),
    persist: bool = Form(default=False),
    is_simulated: bool = Form(default=False),
    detector: ONNXFireDetector = Depends(get_cv_detector),
    db: Session = Depends(get_db),
) -> CVVideoInferenceResponse:
    """Sample frames from an uploaded video clip and run fire/smoke ONNX inference."""
    raw_bytes = await _read_bounded(file, MAX_VIDEO_BYTES)
    sampled = sample_video_frames(
        raw_bytes,
        file.filename or "clip.mp4",
        sample_fps=sample_fps,
        max_frames=max_frames,
    )

    frame_outputs: list[CVVideoFrameDetections] = []
    total_ms = 0.0
    all_boxes = []
    for frame_idx, ts_sec, frame_img in sampled:
        results, ms = detector.detect_pil(frame_img)
        total_ms += ms
        w, h = frame_img.size
        boxes = results_to_boxes(results, width=w, height=h)
        all_boxes.extend(boxes)
        frame_outputs.append(
            CVVideoFrameDetections(
                frame_index=frame_idx,
                timestamp_sec=ts_sec,
                detections=boxes,
            )
        )

    event_id: Optional[str] = None
    if persist:
        if latitude is None or longitude is None:
            raise InvalidMediaError(
                "latitude and longitude are required when persist=true."
            )
        event_id = persist_cv_detection(
            db,
            latitude=latitude,
            longitude=longitude,
            camera_id=camera_id,
            model_name=detector.config.info.model_name,
            model_version=detector.config.info.model_version,
            inference_ms=round(total_ms, 2),
            boxes=all_boxes,
            is_simulated=is_simulated,
            extra_evidence={"frames_sampled": len(frame_outputs), "sample_fps": sample_fps},
        )

    return CVVideoInferenceResponse(
        model_name=detector.config.info.model_name,
        model_version=detector.config.info.model_version,
        sample_fps=sample_fps,
        frames_sampled=len(frame_outputs),
        total_inference_ms=round(total_ms, 2),
        frames=frame_outputs,
        persisted_detection_event_id=event_id,
    )
