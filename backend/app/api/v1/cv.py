"""Computer Vision inference, evidence persistence, and health endpoints (Task A1)."""

import asyncio
from datetime import datetime, timezone
import hashlib
import json
from typing import Any, Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AMBERException, ResourceNotFoundError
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
    LiveFrameInferResponse,
    LiveSessionRead,
    LiveSessionStartRequest,
    RTSPStartRequest,
    RTSPStatusResponse,
)
from app.services.computer_vision.live_sessions import (
    live_session_manager,
    rtsp_camera_adapter,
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


def _serialize_session(session) -> LiveSessionRead:
    return LiveSessionRead(
        session_id=session.session_id,
        camera_id=session.camera_id,
        camera_name=session.camera_name,
        camera_source_type=session.camera_source_type,
        latitude=session.latitude,
        longitude=session.longitude,
        sampling_fps=session.sampling_fps,
        persist_mode=session.persist_mode,
        status=session.status,
        started_at=session.started_at,
        stopped_at=session.stopped_at,
        frames_processed=session.frames_processed,
        detections_persisted=session.detections_persisted,
        errors_count=session.errors_count,
        avg_latency_ms=session.avg_latency_ms,
        last_frame_at=session.last_frame_at,
        last_predicted_class=session.last_predicted_class,
        last_error=session.last_error,
    )


@router.post("/live/sessions/start", response_model=LiveSessionRead, status_code=status.HTTP_201_CREATED)
def start_live_session(payload: LiveSessionStartRequest) -> LiveSessionRead:
    """Start a live camera monitoring session with explicit operator configuration."""
    session = live_session_manager.start_session(
        camera_id=payload.camera_id.strip(),
        camera_name=payload.camera_name.strip(),
        camera_source_type=payload.camera_source_type,
        latitude=payload.latitude,
        longitude=payload.longitude,
        sampling_fps=payload.sampling_fps,
        persist_mode=payload.persist_mode,
    )
    return _serialize_session(session)


@router.post("/live/sessions/{session_id}/stop", response_model=LiveSessionRead)
def stop_live_session(session_id: str) -> LiveSessionRead:
    """Stop an active live camera monitoring session and return summary metrics."""
    session = live_session_manager.stop_session(session_id)
    if session is None:
        raise ResourceNotFoundError("LiveCameraSession", session_id)
    return _serialize_session(session)


@router.get("/live/sessions", response_model=list[LiveSessionRead])
def list_live_sessions() -> list[LiveSessionRead]:
    """List active and recently stopped live camera monitoring sessions."""
    return [_serialize_session(s) for s in live_session_manager.list_sessions()]


@router.get("/live/sessions/{session_id}", response_model=LiveSessionRead)
def get_live_session(session_id: str) -> LiveSessionRead:
    """Retrieve status and metrics for a live camera monitoring session."""
    session = live_session_manager.get_session(session_id)
    if session is None:
        raise ResourceNotFoundError("LiveCameraSession", session_id)
    return _serialize_session(session)


@router.post("/live/frame", response_model=LiveFrameInferResponse)
async def infer_live_frame(
    file: UploadFile = File(...),
    session_id: Optional[str] = Form(default=None),
    camera_id: str = Form(default="webcam-01"),
    camera_name: Optional[str] = Form(default=None),
    camera_source_type: str = Form(default="webcam"),
    latitude: Optional[float] = Form(default=None, ge=-90.0, le=90.0),
    longitude: Optional[float] = Form(default=None, ge=-180.0, le=180.0),
    captured_at: Optional[str] = Form(default=None),
    persist_mode: str = Form(default="detections_only"),
    detector: ONNXFireDetector = Depends(get_cv_detector),
    db: Session = Depends(get_db),
) -> LiveFrameInferResponse:
    """Run YOLO11s ONNX inference on a sampled live camera frame with bounded size and persistence."""
    settings = get_settings()
    parsed_captured_at = _parse_iso_utc(captured_at) or datetime.now(timezone.utc)
    if persist_mode not in ("detections_only", "all_frames"):
        raise AMBERException(
            message="persist_mode must be 'detections_only' or 'all_frames'.",
            code="INVALID_PERSIST_MODE",
            status_code=422,
        )

    try:
        raw_bytes = await _read_bounded(file, settings.max_live_frame_bytes)
        img = validate_and_decode_image(raw_bytes, file.filename or "live_frame.jpg")
    except Exception as exc:
        live_session_manager.record_frame_error(session_id, str(exc))
        raise

    img_sha = hashlib.sha256(raw_bytes).hexdigest()[:16]
    image_ref = f"live/{camera_id}/{parsed_captured_at.strftime('%Y%m%dT%H%M%SZ')}#sha256:{img_sha}"

    try:
        output = await asyncio.wait_for(
            asyncio.to_thread(detector.detect_image, img),
            timeout=CV_INFERENCE_TIMEOUT_SEC,
        )
    except asyncio.TimeoutError as exc:
        live_session_manager.record_frame_error(session_id, "Inference timeout")
        raise AMBERException(
            message=f"CV inference exceeded {CV_INFERENCE_TIMEOUT_SEC}s timeout.",
            code="INFERENCE_TIMEOUT",
            status_code=504,
        ) from exc
    except Exception as exc:
        live_session_manager.record_frame_error(session_id, str(exc))
        raise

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
    predicted_class = top_box.label if top_box else "none"
    should_persist = persist_mode == "all_frames" or (
        persist_mode == "detections_only" and predicted_class != "none"
    )

    detection_id: Optional[str] = None
    event_id: Optional[str] = None
    processed_at = datetime.now(timezone.utc)
    metadata = {
        "session_id": session_id,
        "camera_name": camera_name or camera_id,
        "camera_source_type": camera_source_type,
        "live_monitoring": True,
    }

    if should_persist:
        if latitude is not None and longitude is not None:
            event_id = persist_cv_detection(
                db,
                latitude=latitude,
                longitude=longitude,
                camera_id=camera_id,
                model_name=output.model_name,
                model_version=output.model_version,
                inference_ms=output.inference_duration_ms,
                boxes=boxes,
                is_simulated=False,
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
            source_metadata=metadata,
            is_simulated=False,
            detection_event_id=event_id,
        )
        detection_id = cam_record.id
        processed_at = cam_record.processed_at

    live_session_manager.record_frame_result(
        session_id,
        predicted_class=predicted_class,
        latency_ms=output.inference_duration_ms,
        persisted=should_persist,
    )

    response = LiveFrameInferResponse(
        detection_id=detection_id,
        source_type="cv_camera",
        model_name=output.model_name,
        model_version=output.model_version,
        runtime_backend=output.runtime_backend,
        predicted_class=predicted_class,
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
        session_id=session_id,
        camera_name=camera_name or camera_id,
        camera_source_type=camera_source_type,
        persisted=should_persist,
    )

    live_session_manager.publish_event(response.model_dump(mode="json"))
    return response


@router.get("/live/events")
async def stream_live_detection_events() -> StreamingResponse:
    """Server-Sent Events stream pushing live camera frame inference results without page refresh."""

    async def event_generator():
        queue = live_session_manager.subscribe()
        try:
            yield "event: connected\ndata: {\"status\":\"listening\"}\n\n"
            while True:
                try:
                    payload = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"event: detection\ndata: {json.dumps(payload)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            live_session_manager.unsubscribe(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.get("/rtsp/status", response_model=RTSPStatusResponse)
def get_rtsp_status() -> RTSPStatusResponse:
    """Report optional RTSP/IP camera adapter availability and active streams."""
    avail = rtsp_camera_adapter.is_opencv_available()
    return RTSPStatusResponse(
        opencv_available=avail,
        active_streams=rtsp_camera_adapter.list_streams(),
        note=(
            "OpenCV (cv2) is available for RTSP decoding."
            if avail
            else "OpenCV (cv2) is not installed; browser webcam monitoring is active."
        ),
    )


@router.post("/rtsp/start")
def start_rtsp_stream(payload: RTSPStartRequest) -> dict[str, str]:
    """Attempt to connect an operator-configured RTSP/IP camera stream safely."""
    try:
        return rtsp_camera_adapter.start_stream(payload.stream_id.strip(), payload.rtsp_url.strip())
    except RuntimeError as exc:
        raise AMBERException(
            message=str(exc),
            code="RTSP_BACKEND_UNAVAILABLE",
            status_code=503,
        ) from exc
    except ConnectionError as exc:
        raise AMBERException(
            message=str(exc),
            code="RTSP_CONNECTION_FAILED",
            status_code=502,
        ) from exc


@router.post("/rtsp/{stream_id}/stop")
def stop_rtsp_stream(stream_id: str) -> dict[str, Any]:
    """Stop an active RTSP stream and release capture resources."""
    stopped = rtsp_camera_adapter.stop_stream(stream_id)
    if not stopped:
        raise ResourceNotFoundError("RTSPStream", stream_id)
    return {"stream_id": stream_id, "status": "stopped"}
