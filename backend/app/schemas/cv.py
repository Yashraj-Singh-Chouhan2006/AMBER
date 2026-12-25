"""Pydantic schemas for Computer Vision inference and model registry."""

from typing import Literal, Optional

from pydantic import BaseModel, Field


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
