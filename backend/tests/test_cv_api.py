"""Task A1 tests for CV inference architecture, validation, and evidence persistence."""

import io
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.api.v1 import cv as cv_api
from app.main import app
from app.schemas.cv import CVModelInfo, UNCALIBRATED_CONFIDENCE_NOTE
from app.services.computer_vision import VisionDetectionResult
from app.services.computer_vision.base import CVBoundingBoxResult, CVInferenceOutput
from app.services.computer_vision.onnx_detector import LoadedModelConfig, MAX_IMAGE_BYTES


def _make_png_bytes(width: int = 128, height: int = 96) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (width, height), (180, 70, 20)).save(buf, format="PNG")
    return buf.getvalue()


class _FakeDetector:
    """Controlled test double implementing BaseFireDetector + detect_pil without fake weights."""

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

    @property
    def model_name(self) -> str:
        return "yolo11n-test"

    @property
    def model_version(self) -> str:
        return "1.0.0-test"

    def is_available(self) -> bool:
        return True

    def runtime_info(self) -> dict:
        return {"backend": "test_double", "input_size": 640}

    def detect_image(self, image: Image.Image) -> CVInferenceOutput:
        w, h = image.size
        return CVInferenceOutput(
            model_name=self.model_name,
            model_version=self.model_version,
            runtime_backend="test_double",
            detections=[
                CVBoundingBoxResult(
                    label="fire",
                    confidence=0.81,
                    bbox_xyxy=(12.0, 14.0, 64.0, 68.0),
                    bbox_norm=(
                        round(12.0 / w, 4),
                        round(14.0 / h, 4),
                        round(64.0 / w, 4),
                        round(68.0 / h, 4),
                    ),
                )
            ],
            inference_duration_ms=11.4,
            image_width=w,
            image_height=h,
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


def test_detector_interface_contract() -> None:
    det = _FakeDetector()
    assert det.is_available() is True
    assert det.runtime_info()["backend"] == "test_double"
    out = det.detect_image(Image.new("RGB", (100, 100)))
    assert out.model_name == "yolo11n-test"
    assert out.detections[0].bbox_norm == (0.12, 0.14, 0.64, 0.68)


def test_cv_health_and_models_without_checkpoints(client: TestClient, monkeypatch, tmp_path: Path) -> None:
    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, "model_checkpoints_dir", str(tmp_path))

    health = client.get("/api/v1/cv/health")
    assert health.status_code == 200
    body = health.json()
    assert body["status"] == "awaiting_model"
    assert body["loaded_models_count"] == 0
    assert body["max_upload_bytes"] == MAX_IMAGE_BYTES

    models = client.get("/api/v1/cv/models")
    assert models.status_code == 200
    assert isinstance(models.json(), list)


def test_cv_detect_returns_503_when_no_model_loaded(client: TestClient, monkeypatch, tmp_path: Path) -> None:
    from app.core.config import get_settings

    settings = get_settings()
    monkeypatch.setattr(settings, "model_checkpoints_dir", str(tmp_path))

    resp = client.post(
        "/api/v1/cv/detect",
        files={"file": ("frame.png", _make_png_bytes(), "image/png")},
    )
    assert resp.status_code == 503
    assert resp.json()["error"]["code"] == "MODEL_NOT_LOADED"


def test_cv_detect_rejects_invalid_and_oversized_media(client: TestClient) -> None:
    app.dependency_overrides[cv_api.get_cv_detector] = lambda: _FakeDetector()
    try:
        bad_ext = client.post(
            "/api/v1/cv/detect",
            files={"file": ("notes.txt", b"not-an-image", "text/plain")},
        )
        assert bad_ext.status_code == 400
        assert bad_ext.json()["error"]["code"] == "INVALID_MEDIA"

        corrupt = client.post(
            "/api/v1/cv/detect",
            files={"file": ("corrupt.jpg", b"not-a-jpeg", "image/jpeg")},
        )
        assert corrupt.status_code == 400
        assert corrupt.json()["error"]["code"] == "INVALID_MEDIA"

        oversized = client.post(
            "/api/v1/cv/detect",
            files={"file": ("huge.png", b"x" * (MAX_IMAGE_BYTES + 1), "image/png")},
        )
        assert oversized.status_code == 400
        assert oversized.json()["error"]["code"] == "INVALID_MEDIA"

        gif_buf = io.BytesIO()
        Image.new("RGB", (32, 32), (10, 20, 30)).save(gif_buf, format="GIF")
        spoofed_gif = client.post(
            "/api/v1/cv/detect",
            files={"file": ("spoofed.png", gif_buf.getvalue(), "image/png")},
        )
        assert spoofed_gif.status_code == 400
        assert spoofed_gif.json()["error"]["code"] == "INVALID_MEDIA"
    finally:
        app.dependency_overrides.pop(cv_api.get_cv_detector, None)


def test_cv_detect_rejects_invalid_coords_and_timestamp(client: TestClient) -> None:
    app.dependency_overrides[cv_api.get_cv_detector] = lambda: _FakeDetector()
    try:
        bad_lat = client.post(
            "/api/v1/cv/detect",
            files={"file": ("frame.png", _make_png_bytes(), "image/png")},
            data={"latitude": "99.5", "longitude": "88.0"},
        )
        assert bad_lat.status_code == 422

        bad_ts = client.post(
            "/api/v1/cv/detect",
            files={"file": ("frame.png", _make_png_bytes(), "image/png")},
            data={"captured_at": "not-a-timestamp"},
        )
        assert bad_ts.status_code == 422
        assert bad_ts.json()["error"]["code"] == "INVALID_TIMESTAMP"
    finally:
        app.dependency_overrides.pop(cv_api.get_cv_detector, None)


def test_cv_detect_persists_camera_detection_and_lists_without_auto_incident(
    client: TestClient,
) -> None:
    app.dependency_overrides[cv_api.get_cv_detector] = lambda: _FakeDetector()
    try:
        resp = client.post(
            "/api/v1/cv/detect",
            files={"file": ("tower.png", _make_png_bytes(200, 100), "image/png")},
            data={
                "camera_id": "cam-test-01",
                "latitude": "22.5726",
                "longitude": "88.3639",
                "captured_at": "2026-12-25T10:00:00Z",
                "source_metadata": '{"tower":"north"}',
                "persist": "true",
                "is_simulated": "true",
            },
        )
    finally:
        app.dependency_overrides.pop(cv_api.get_cv_detector, None)

    assert resp.status_code == 200
    payload = resp.json()
    assert payload["source_type"] == "cv_camera"
    assert payload["model_name"] == "yolo11n-test"
    assert payload["predicted_class"] == "fire"
    assert payload["raw_confidence"] == 0.81
    assert payload["image_width"] == 200
    assert payload["image_height"] == 100
    assert payload["confidence_note"] == UNCALIBRATED_CONFIDENCE_NOTE
    cam_det_id = payload["detection_id"]
    assert cam_det_id
    assert payload["persisted_detection_event_id"]

    # Retrieve from /api/v1/cv/detections and /api/v1/cv/detections/{id}
    listed = client.get("/api/v1/cv/detections?camera_id=cam-test-01")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["id"] == cam_det_id

    fetched = client.get(f"/api/v1/cv/detections/{cam_det_id}")
    assert fetched.status_code == 200
    assert fetched.json()["camera_id"] == "cam-test-01"
    assert fetched.json()["source_metadata"]["tower"] == "north"

    missing = client.get("/api/v1/cv/detections/nonexistent-id")
    assert missing.status_code == 404

    # Verify NO automatic Incident or Alert was created
    assert client.get("/api/v1/incidents").json() == []
    assert client.get("/api/v1/alerts").json() == []


def test_real_yolo11s_onnx_inference_and_persistence(client: TestClient) -> None:
    """Run real inference using the deployed yolo11s-fire-v1.onnx checkpoint."""
    health = client.get("/api/v1/cv/health").json()
    assert health["status"] == "ready"
    assert health["loaded_models_count"] >= 1

    models = client.get("/api/v1/cv/models").json()
    yolo11s_cfg = next((m for m in models if m["model_name"] == "yolo11s-fire-v1"), None)
    assert yolo11s_cfg is not None
    assert yolo11s_cfg["checkpoint_present"] is True
    assert yolo11s_cfg["calibrated_thresholds"] == {"smoke": 0.3, "fire": 0.3}
    assert yolo11s_cfg["sha256"] == "f0ed7a8b080704a5e5fa99f5c6569446a6ce9a195f83520bd9a242a43ac4b7fd"

    sample_img = Path(__file__).resolve().parents[3] / "Datasets" / "processed" / "phase2" / "yolo_dataset" / "test" / "images" / "WEB10770.jpg"
    assert sample_img.is_file(), f"Missing real test image: {sample_img}"

    resp = client.post(
        "/api/v1/cv/detect",
        files={"file": ("WEB10770.jpg", sample_img.read_bytes(), "image/jpeg")},
        data={
            "camera_id": "real-onnx-verify",
            "latitude": "21.1161",
            "longitude": "72.6331",
            "captured_at": "2026-12-26T16:30:00Z",
            "persist": "true",
            "is_simulated": "false",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["model_name"] == "yolo11s-fire-v1"
    assert body["model_version"] == "1.0.0"
    assert body["runtime_backend"] == "onnxruntime_cpu"
    assert body["predicted_class"] in ("fire", "smoke")
    assert len(body["detections"]) >= 1
    assert body["inference_duration_ms"] > 0.0
    assert body["confidence_note"] == UNCALIBRATED_CONFIDENCE_NOTE
    for det in body["detections"]:
        assert 0.30 <= det["confidence"] <= 1.0
        assert all(0.0 <= c <= 1.0 for c in det["bbox_norm"])

    # Verify CameraDetection persistence and no automatic Incident/Alert
    det_id = body["detection_id"]
    assert det_id is not None
    fetched = client.get(f"/api/v1/cv/detections/{det_id}")
    assert fetched.status_code == 200
    assert fetched.json()["model_name"] == "yolo11s-fire-v1"
    assert client.get("/api/v1/incidents").json() == []
    assert client.get("/api/v1/alerts").json() == []
