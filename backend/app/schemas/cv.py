"""Pydantic schemas for Computer Vision inference and model registry."""

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.common import UtcDateTime


UNCALIBRATED_CONFIDENCE_NOTE = (
    "Uncalibrated raw detector confidence score; not a calibrated fire probability."
)


class CVModelInfo(BaseModel):
    """Metadata for a configured CV detector checkpoint."""

    model_name: str
    model_version: str
    architecture: str
    input_size: int = 640
    class_names: dict[int, str]
    calibrated_thresholds: dict[str, float] = Field(default_factory=dict)
    checkpoint_present: bool
    sha256: Optional[str] = None
    notes: Optional[str] = None


class CVDetectionBox(BaseModel):
    """Single fire/smoke bounding-box prediction."""

    label: Literal["fire", "smoke"]
    confidence: float = Field(ge=0.0, le=1.0)
    bbox_xyxy: list[float] = Field(min_length=4, max_length=4)
    bbox_norm: list[float] = Field(min_length=4, max_length=4)


class CVImageInferenceResponse(BaseModel):
    """Response returned by POST /api/v1/cv/detect/image."""

    model_name: str
    model_version: str
    inference_latency_ms: float
    image_width: int
    image_height: int
    detections: list[CVDetectionBox]
    confidence_note: str = UNCALIBRATED_CONFIDENCE_NOTE
    persisted_detection_event_id: Optional[str] = None


class CVDetectResponse(BaseModel):
    """Structured Task A1 detection response for POST /api/v1/cv/detect."""

    detection_id: Optional[str] = None
    source_type: Literal["cv_camera"] = "cv_camera"
    model_name: str
    model_version: str
    runtime_backend: str
    predicted_class: Literal["fire", "smoke", "none"]
    raw_confidence: float = Field(ge=0.0, le=1.0)
    detections: list[CVDetectionBox]
    image_width: int
    image_height: int
    inference_duration_ms: float
    processed_at: UtcDateTime
    captured_at: Optional[UtcDateTime] = None
    camera_id: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    processing_status: str = "received"
    confidence_note: str = UNCALIBRATED_CONFIDENCE_NOTE
    persisted_detection_event_id: Optional[str] = None


class CameraDetectionRead(BaseModel):
    """Serialized CameraDetection record for GET /api/v1/cv/detections."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    detection_event_id: Optional[str] = None
    source_type: str
    camera_id: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    captured_at: Optional[UtcDateTime] = None
    processed_at: UtcDateTime
    model_name: str
    model_version: str
    runtime_backend: str
    predicted_class: str
    raw_confidence: float
    detections_json: list[dict[str, Any]]
    image_width: int
    image_height: int
    image_reference: str
    inference_duration_ms: float
    source_metadata: dict[str, Any]
    processing_status: str
    is_simulated: bool


class CVHealthResponse(BaseModel):
    """Readiness status for the CV subsystem."""

    status: Literal["ready", "awaiting_model"]
    onnxruntime_available: bool
    configured_models_count: int
    loaded_models_count: int
    inference_timeout_sec: float
    max_upload_bytes: int
    note: str


class CVVideoFrameDetections(BaseModel):
    """Detections for one sampled video frame."""

    frame_index: int
    timestamp_sec: float
    detections: list[CVDetectionBox]


class CVVideoInferenceResponse(BaseModel):
    """Response returned by POST /api/v1/cv/detect/video."""

    model_name: str
    model_version: str
    sample_fps: float
    frames_sampled: int
    total_inference_ms: float
    frames: list[CVVideoFrameDetections]
    confidence_note: str = UNCALIBRATED_CONFIDENCE_NOTE
    persisted_detection_event_id: Optional[str] = None


class CVDetectResponse(BaseModel):
    """Structured Task A1 detection response for POST /api/v1/cv/detect."""

    detection_id: Optional[str] = None
    source_type: Literal["cv_camera"] = "cv_camera"
    model_name: str
    model_version: str
    runtime_backend: str
    predicted_class: Literal["fire", "smoke", "none"]
    raw_confidence: float = Field(ge=0.0, le=1.0)
    detections: list[CVDetectionBox]
    image_width: int
    image_height: int
    inference_duration_ms: float
    processed_at: UtcDateTime
    captured_at: Optional[UtcDateTime] = None
    camera_id: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    processing_status: str = "received"
    confidence_note: str = UNCALIBRATED_CONFIDENCE_NOTE
    persisted_detection_event_id: Optional[str] = None


class CameraDetectionRead(BaseModel):
    """Serialized CameraDetection record for GET /api/v1/cv/detections."""

    model_config = ConfigDict(from_attributes=True)

    id: str
    detection_event_id: Optional[str] = None
    source_type: str
    camera_id: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    captured_at: Optional[UtcDateTime] = None
    processed_at: UtcDateTime
    model_name: str
    model_version: str
    runtime_backend: str
    predicted_class: str
    raw_confidence: float
    detections_json: list[dict[str, Any]]
    image_width: int
    image_height: int
    image_reference: str
    inference_duration_ms: float
    source_metadata: dict[str, Any]
    processing_status: str
    is_simulated: bool


class CVHealthResponse(BaseModel):
    """Readiness status for the CV subsystem."""

    status: Literal["ready", "awaiting_model"]
    onnxruntime_available: bool
    configured_models_count: int
    loaded_models_count: int
    inference_timeout_sec: float
    max_upload_bytes: int
    note: str
