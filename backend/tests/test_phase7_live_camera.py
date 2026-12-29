"""Phase 7 backend tests: live camera sessions, ONNX frame inference, RTSP adapter, and safety."""

from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from PIL import Image
from sqlalchemy import select

from app.database.session import get_db
from app.main import app
from app.models.domain import Alert, CameraDetection, Incident
from app.services.computer_vision.live_sessions import redact_rtsp_url


def _make_jpeg_bytes(width: int = 320, height: int = 240) -> bytes:
    img = Image.new("RGB", (width, height), color=(220, 90, 20))
    buf = BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_live_session_lifecycle_and_real_onnx_frame_inference(client) -> None:
    ckpt = Path(__file__).resolve().parents[2] / "models" / "checkpoints" / "yolo11s-fire-v1.onnx"
    if not ckpt.is_file():
        return

    # 1. Start session
    start_resp = client.post(
        "/api/v1/cv/live/sessions/start",
        json={
            "camera_id": "webcam-test-01",
            "camera_name": "Lab Webcam",
            "camera_source_type": "webcam",
            "latitude": 22.7196,
            "longitude": 75.8577,
            "sampling_fps": 1.0,
            "persist_mode": "all_frames",
        },
    )
    assert start_resp.status_code == 201
    session_id = start_resp.json()["session_id"]
    assert start_resp.json()["status"] == "active"

    # 2. Submit valid JPEG frame to real YOLO11s ONNX detector
    frame_resp = client.post(
        "/api/v1/cv/live/frame",
        data={
            "session_id": session_id,
            "camera_id": "webcam-test-01",
            "camera_name": "Lab Webcam",
            "camera_source_type": "webcam",
            "latitude": "22.7196",
            "longitude": "75.8577",
            "persist_mode": "all_frames",
        },
        files={"file": ("frame.jpg", _make_jpeg_bytes(), "image/jpeg")},
    )
    assert frame_resp.status_code == 200
    body = frame_resp.json()
    assert body["session_id"] == session_id
    assert body["persisted"] is True
    assert body["detection_id"] is not None
    assert body["inference_duration_ms"] > 0.0
    assert "candidate observations" in body["candidate_disclaimer"].lower()

    # 3. Verify invalid frame rejected cleanly and session stays stoppable
    bad_resp = client.post(
        "/api/v1/cv/live/frame",
        data={"session_id": session_id, "camera_id": "webcam-test-01"},
        files={"file": ("bad.txt", b"not-an-image", "text/plain")},
    )
    assert bad_resp.status_code in (400, 415, 422)

    # 4. Stop session and verify metrics + no auto Incident/Alert
    stop_resp = client.post(f"/api/v1/cv/live/sessions/{session_id}/stop")
    assert stop_resp.status_code == 200
    stopped = stop_resp.json()
    assert stopped["status"] == "stopped"
    assert stopped["frames_processed"] == 1
    assert stopped["detections_persisted"] == 1
    assert stopped["errors_count"] == 1

    db = next(app.dependency_overrides[get_db]())
    try:
        assert len(list(db.scalars(select(CameraDetection)).all())) == 1
        assert len(list(db.scalars(select(Incident)).all())) == 0
        assert len(list(db.scalars(select(Alert)).all())) == 0
    finally:
        db.close()


def test_rtsp_credential_redaction_and_unavailable_status(client) -> None:
    redacted = redact_rtsp_url("rtsp://admin:supersecret@192.168.1.50:554/stream1")
    assert "supersecret" not in redacted
    assert "admin" not in redacted
    assert "[REDACTED]@192.168.1.50:554/stream1" in redacted

    status_resp = client.get("/api/v1/cv/rtsp/status")
    assert status_resp.status_code == 200

    with patch(
        "app.services.computer_vision.live_sessions.RTSPCameraAdapter.is_opencv_available",
        return_value=False,
    ):
        start_resp = client.post(
            "/api/v1/cv/rtsp/start",
            json={
                "stream_id": "cam-rtsp-1",
                "rtsp_url": "rtsp://admin:secret123@10.0.0.5:554/h264",
            },
        )
    assert start_resp.status_code == 503
    assert "secret123" not in start_resp.text
