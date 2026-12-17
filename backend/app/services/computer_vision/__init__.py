"""Computer Vision service interface (Phase 2 implementation target)."""

from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class VisionDetectionResult:
    """Standardized fire/smoke inference output independent of model architecture."""

    label: str
    confidence: float
    bbox_xyxy: tuple[float, float, float, float]
    model_name: str


class BaseFireDetector(Protocol):
    """Abstraction allowing Ultralytics YOLO or PyTorch models to be swapped."""

    def detect(self, image_path: str) -> list[VisionDetectionResult]:
        """Run fire/smoke inference on a single image or frame."""
        ...
