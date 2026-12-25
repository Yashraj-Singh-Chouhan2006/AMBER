"""Ultralytics YOLO detector adapter (lazy optional import; never required by core)."""

from __future__ import annotations

from pathlib import Path
import time
from typing import Any

from PIL import Image

from app.services.computer_vision.base import (
    BaseFireDetector,
    CVBoundingBoxResult,
    CVInferenceOutput,
)
from app.services.computer_vision.onnx_detector import ModelNotLoadedError


class YOLOFireDetector(BaseFireDetector):
    """Optional PyTorch/Ultralytics adapter implementing BaseFireDetector."""

    def __init__(
        self,
        checkpoint_path: Path,
        model_name: str = "yolo11-pt",
        model_version: str = "0.1.0",
        conf_threshold: float = 0.25,
    ) -> None:
        self._checkpoint_path = checkpoint_path
        self._model_name = model_name
        self._model_version = model_version
        self._conf_threshold = conf_threshold
        self._model: Any = None

        if not self._checkpoint_path.is_file():
            raise ModelNotLoadedError(
                f"YOLO PyTorch checkpoint not found at '{self._checkpoint_path}'."
            )

        try:
            from ultralytics import YOLO
        except ImportError as exc:
            raise ModelNotLoadedError(
                "ultralytics is not installed in this backend environment; use ONNXFireDetector."
            ) from exc

        self._model = YOLO(str(self._checkpoint_path))

    @property
    def model_name(self) -> str:
        return self._model_name

    @property
    def model_version(self) -> str:
        return self._model_version

    def is_available(self) -> bool:
        return self._model is not None and self._checkpoint_path.is_file()

    def runtime_info(self) -> dict[str, Any]:
        return {
            "backend": "ultralytics_pytorch",
            "checkpoint_path": str(self._checkpoint_path),
            "conf_threshold": self._conf_threshold,
        }

    def detect_image(self, image: Image.Image) -> CVInferenceOutput:
        if not self.is_available():
            raise ModelNotLoadedError("YOLO model is not loaded.")
        w, h = image.size
        t0 = time.perf_counter()
        preds = self._model.predict(source=image, conf=self._conf_threshold, verbose=False)
        duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        boxes_out: list[CVBoundingBoxResult] = []
        if preds:
            r0 = preds[0]
            names = getattr(r0, "names", {0: "smoke", 1: "fire"})
            for b in getattr(r0, "boxes", []):
                cid = int(b.cls.item())
                raw_label = str(names.get(cid, "smoke")).lower()
                label = "fire" if raw_label == "flame" else raw_label
                if label not in ("fire", "smoke"):
                    continue
                x1, y1, x2, y2 = [float(v) for v in b.xyxy[0].tolist()]
                boxes_out.append(
                    CVBoundingBoxResult(
                        label=label,
                        confidence=float(b.conf.item()),
                        bbox_xyxy=(round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)),
                        bbox_norm=(
                            round(x1 / max(1, w), 4),
                            round(y1 / max(1, h), 4),
                            round(x2 / max(1, w), 4),
                            round(y2 / max(1, h), 4),
                        ),
                    )
                )

        return CVInferenceOutput(
            model_name=self._model_name,
            model_version=self._model_version,
            runtime_backend="ultralytics_pytorch",
            detections=boxes_out,
            inference_duration_ms=duration_ms,
            image_width=w,
            image_height=h,
        )
