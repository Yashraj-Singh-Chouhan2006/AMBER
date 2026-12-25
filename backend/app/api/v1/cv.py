"""Computer Vision inference and model registry endpoints (Phase 2)."""

from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.cv import (
    CVImageInferenceResponse,
    CVModelInfo,
    CVVideoFrameDetections,
    CVVideoInferenceResponse,
)
from app.services.computer_vision.onnx_detector import (
    InvalidMediaError,
    ONNXFireDetector,
    list_configured_models,
    persist_cv_detection,
    resolve_model_config,
    results_to_boxes,
    sample_video_frames,
    validate_and_decode_image,
)

router = APIRouter(prefix="/cv", tags=["Computer Vision"])


def get_cv_detector(model_name: Optional[str] = Query(default=None)) -> ONNXFireDetector:
    """Dependency resolving an active ONNXFireDetector (or raising 503 if none loaded)."""
    config = resolve_model_config(model_name=model_name)
    return ONNXFireDetector(config)


@router.get("/models", response_model=list[CVModelInfo])
def get_cv_models() -> list[CVModelInfo]:
    """List configured CV detector models and whether ONNX weights are present."""
    return list_configured_models()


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
    raw_bytes = await file.read()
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
    raw_bytes = await file.read()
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
