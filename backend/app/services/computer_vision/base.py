"""Model-independent Computer Vision detector abstraction."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol

from PIL import Image


@dataclass(frozen=True)
class CVBoundingBoxResult:
    """Standardized bounding-box output with normalized [0..1] and pixel xyxy."""

    label: str
    confidence: float
    bbox_xyxy: tuple[float, float, float, float]
    bbox_norm: tuple[float, float, float, float]


@dataclass(frozen=True)
class CVInferenceOutput:
    """Standardized inference output returned by any BaseFireDetector."""

    model_name: str
    model_version: str
    runtime_backend: str
    detections: list[CVBoundingBoxResult]
    inference_duration_ms: float
    image_width: int
    image_height: int


class BaseFireDetector(Protocol):
    """Model-independent interface for fire and smoke detection backends."""

    @property
    def model_name(self) -> str:
        """Return configured model identifier."""
        ...

    @property
    def model_version(self) -> str:
        """Return semantic or checkpoint version string."""
        ...

    def is_available(self) -> bool:
        """Return True only when a real checkpoint is loaded and ready."""
        ...

    def runtime_info(self) -> dict[str, Any]:
        """Return device, runtime backend, and input size metadata."""
        ...

    def detect_image(self, image: Image.Image) -> CVInferenceOutput:
        """Run fire/smoke inference on a decoded RGB PIL image."""
        ...
