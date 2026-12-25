"""Tests for Phase 2 CV endpoints, 503 missing-model guard, and DetectionEvent persistence."""

import io
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.api.v1 import cv as cv_api
from app.main import app
from app.schemas.cv import CVModelInfo, UNCALIBRATED_CONFIDENCE_NOTE
from app.services.computer_vision import VisionDetectionResult
from app.services.computer_vision.onnx_detector import LoadedModelConfig


def _make_png_bytes(width: int = 128, height: int = 96) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), (180, 70, 20)).save(buf, format="PNG")
    return buf.getvalue()


class _FakeDetector:
    """In-memory test double implementing detect_pil without fake production behavior."""

    def __init__(self) -> None:
        self.config = LoadedModelConfig(
            info=CVModelInfo(
                model_name="yolo11n-test",
                model_version="1.0.0-test",
                architecture="yolo11",
                input_size=640,
                class_names={0: "smoke", 1: "fire"},
                calibrated_thresholds={"smoke": 0.25, "fire": 0.25},
                checkpoint_present=True,
            ),
            onnx_path=Path("fake.onnx"),
        )

    def detect_pil(self, _img: Image.Image) -> tuple[list[VisionDetectionResult], float]:
        return (
            [
                VisionDetectionResult(
                    label="fire",
                    confidence=0.81,
                    bbox_xyxy=(12.0, 14.0, 64.0, 68.0),
                    model_name="yolo11n-test",
                )
            ],
            11.4,
        )


def test_cv_models_endpoint_returns_list(client: TestClient) -> None:
    resp = client.get("/api/v1/cv/models")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


def test_cv_detect_image_returns_503_when_no_model_loaded(client: TestClient) -> None:
    resp = client.post(
        "/api/v1/cv/detect/image",
        files={"file": ("frame.png", _make_png_bytes(), "image/png")},
    )
    assert resp.status_code == 503
    body = resp.json()
    assert body["error"]["code"] == "MODEL_NOT_LOADED"


def test_cv_detect_image_rejects_invalid_extension(client: TestClient) -> None:
    app.dependency_overrides[cv_api.get_cv_detector] = lambda: _FakeDetector()
    try:
        resp = client.post(
            "/api/v1/cv/detect/image",
            files={"file": ("notes.txt", b"not-an-image", "text/plain")},
        )
    finally:
        app.dependency_overrides.pop(cv_api.get_cv_detector, None)
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "INVALID_MEDIA"


def test_cv_detect_image_persists_cv_camera_event_without_auto_incident(client: TestClient) -> None:
    app.dependency_overrides[cv_api.get_cv_detector] = lambda: _FakeDetector()
    try:
        resp = client.post(
            "/api/v1/cv/detect/image",
            files={"file": ("tower.png", _make_png_bytes(), "image/png")},
            data={
                "latitude": "22.5726",
                "longitude": "88.3639",
                "camera_id": "cam-test-01",
                "persist": "true",
                "is_simulated": "true",
            },
        )
    finally:
        app.dependency_overrides.pop(cv_api.get_cv_detector, None)

    assert resp.status_code == 200
    payload = resp.json()
    assert payload["model_name"] == "yolo11n-test"
    assert payload["confidence_note"] == UNCALIBRATED_CONFIDENCE_NOTE
    assert len(payload["detections"]) == 1
    assert payload["detections"][0]["label"] == "fire"
    event_id = payload["persisted_detection_event_id"]
    assert event_id

    # Verify DetectionEvent was persisted with source_type='cv_camera'
    det_resp = client.get("/api/v1/detections?source_type=cv_camera")
    assert det_resp.status_code == 200
    events = det_resp.json()
    assert len(events) == 1
    assert events[0]["id"] == event_id
    assert events[0]["metadata"]["confidence_note"] == UNCALIBRATED_CONFIDENCE_NOTE

    # Verify NO automatic Incident or Alert was created
    assert client.get("/api/v1/incidents").json() == []
    assert client.get("/api/v1/alerts").json() == []
