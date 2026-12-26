"""Computer Vision service interfaces."""

from dataclasses import dataclass

from app.services.computer_vision.base import (
    BaseFireDetector,
    CVBoundingBoxResult,
    CVInferenceOutput,
)


@dataclass(frozen=True)
class VisionDetectionResult:
    """Legacy per-detection result retained for backward compatibility."""

    label: str
    confidence: float
    bbox_xyxy: tuple[float, float, float, float]
    model_name: str


__all__ = [
    "BaseFireDetector",
    "CVBoundingBoxResult",
    "CVInferenceOutput",
    "VisionDetectionResult",
]
