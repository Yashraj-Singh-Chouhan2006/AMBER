"""In-memory live camera monitoring session registry, SSE broadcaster, and RTSP adapter."""

import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timezone
import logging
import re
from typing import Any, Optional
from uuid import uuid4

logger = logging.getLogger("amber.services.cv.live")

_CREDENTIAL_URL_RE = re.compile(r"(rtsp://)([^:@/\s]+):([^@/\s]+)@", re.IGNORECASE)


def redact_rtsp_url(url: str) -> str:
    """Redact embedded username:password credentials from RTSP URLs."""
    return _CREDENTIAL_URL_RE.sub(r"\1[REDACTED]@", url)


@dataclass
class LiveCameraSession:
    """State for an active or stopped live camera monitoring session."""

    session_id: str
    camera_id: str
    camera_name: str
    camera_source_type: str
    latitude: Optional[float]
    longitude: Optional[float]
    sampling_fps: float
    persist_mode: str
    status: str = "active"
    started_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    stopped_at: Optional[datetime] = None
    frames_processed: int = 0
    detections_persisted: int = 0
    errors_count: int = 0
    total_latency_ms: float = 0.0
    last_frame_at: Optional[datetime] = None
    last_predicted_class: str = "none"
    last_error: Optional[str] = None

    @property
    def avg_latency_ms(self) -> float:
        if self.frames_processed == 0:
            return 0.0
        return round(self.total_latency_ms / self.frames_processed, 2)


class LiveSessionManager:
    """Thread-safe/async-safe in-memory manager for live monitoring sessions and SSE subscribers."""

    def __init__(self) -> None:
        self._sessions: dict[str, LiveCameraSession] = {}
        self._subscribers: set[asyncio.Queue[dict[str, Any]]] = set()

    def start_session(
        self,
        *,
        camera_id: str,
        camera_name: str,
        camera_source_type: str = "webcam",
        latitude: Optional[float] = None,
        longitude: Optional[float] = None,
        sampling_fps: float = 1.0,
        persist_mode: str = "detections_only",
    ) -> LiveCameraSession:
        session = LiveCameraSession(
            session_id=str(uuid4()),
            camera_id=camera_id,
            camera_name=camera_name,
            camera_source_type=camera_source_type,
            latitude=latitude,
            longitude=longitude,
            sampling_fps=sampling_fps,
            persist_mode=persist_mode,
        )
        self._sessions[session.session_id] = session
        logger.info(
            "Started live camera session id=%s camera=%s source=%s fps=%.2f",
            session.session_id,
            camera_id,
            camera_source_type,
            sampling_fps,
        )
        return session

    def get_session(self, session_id: str) -> Optional[LiveCameraSession]:
        return self._sessions.get(session_id)

    def list_sessions(self) -> list[LiveCameraSession]:
        return sorted(
            self._sessions.values(),
            key=lambda s: s.started_at,
            reverse=True,
        )

    def stop_session(self, session_id: str) -> Optional[LiveCameraSession]:
        session = self._sessions.get(session_id)
        if session is None:
            return None
        if session.status != "stopped":
            session.status = "stopped"
            session.stopped_at = datetime.now(timezone.utc)
            logger.info(
                "Stopped live camera session id=%s frames=%d persisted=%d errors=%d",
                session.session_id,
                session.frames_processed,
                session.detections_persisted,
                session.errors_count,
            )
        return session

    def record_frame_result(
        self,
        session_id: Optional[str],
        *,
        predicted_class: str,
        latency_ms: float,
        persisted: bool,
    ) -> None:
        if not session_id:
            return
        session = self._sessions.get(session_id)
        if session is None:
            return
        session.frames_processed += 1
        session.total_latency_ms += latency_ms
        session.last_frame_at = datetime.now(timezone.utc)
        session.last_predicted_class = predicted_class
        if persisted:
            session.detections_persisted += 1

    def record_frame_error(self, session_id: Optional[str], error_message: str) -> None:
        if not session_id:
            return
        session = self._sessions.get(session_id)
        if session is None:
            return
        session.errors_count += 1
        session.last_error = error_message[:240]

    def subscribe(self) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[dict[str, Any]]) -> None:
        self._subscribers.discard(queue)

    def publish_event(self, payload: dict[str, Any]) -> None:
        for queue in list(self._subscribers):
            if queue.full():
                try:
                    queue.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                queue.put_nowait(payload)
            except asyncio.QueueFull:
                pass


class RTSPCameraAdapter:
    """Optional RTSP/IP camera adapter using OpenCV when installed.

    Credentials embedded in RTSP URLs are redacted before logging or returning status.
    """

    def __init__(self) -> None:
        self._active_streams: dict[str, dict[str, Any]] = {}

    @staticmethod
    def is_opencv_available() -> bool:
        try:
            import cv2  # noqa: F401
            return True
        except ImportError:
            return False

    def start_stream(self, stream_id: str, rtsp_url: str) -> dict[str, Any]:
        safe_url = redact_rtsp_url(rtsp_url)
        if not self.is_opencv_available():
            raise RuntimeError(
                "OpenCV (cv2) is not installed in the backend environment; "
                "RTSP stream decoding is unavailable. Use browser webcam monitoring instead."
            )
        import cv2

        cap = cv2.VideoCapture(rtsp_url)
        if not cap.isOpened():
            cap.release()
            raise ConnectionError(f"Unable to open RTSP stream: {safe_url}")
        self._active_streams[stream_id] = {
            "stream_id": stream_id,
            "redacted_url": safe_url,
            "capture": cap,
            "status": "connected",
        }
        return {"stream_id": stream_id, "redacted_url": safe_url, "status": "connected"}

    def stop_stream(self, stream_id: str) -> bool:
        entry = self._active_streams.pop(stream_id, None)
        if entry is None:
            return False
        cap = entry.get("capture")
        if cap is not None:
            cap.release()
        return True

    def list_streams(self) -> list[dict[str, str]]:
        return [
            {
                "stream_id": sid,
                "redacted_url": item["redacted_url"],
                "status": item["status"],
            }
            for sid, item in self._active_streams.items()
        ]


live_session_manager = LiveSessionManager()
rtsp_camera_adapter = RTSPCameraAdapter()
