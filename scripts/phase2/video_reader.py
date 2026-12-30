"""Reusable video reader supporting FIRESENSE inventory (C1) and frame extraction (C2).

Primary backend: OpenCV ``cv2.VideoCapture`` (tested with ``opencv-python-headless==4.14.0.94``
which decodes all 49 FIRESENSE videos including uncompressed ``DIB`` / ``BI_RGB`` AVIs).

Fallback backend: Pure-Python stdlib + NumPy ``UncompressedAviReader`` for 24-bit
uncompressed ``BI_RGB`` (``vidsDIB``) AVI files, used strictly if OpenCV is unavailable
or fails to open/decode (e.g., OpenCV 5.1.0.95 FFmpeg regression on ``DIB`` AVIs).

Does NOT modify original videos and does NOT fabricate metadata.
"""

from __future__ import annotations

import logging
import math
import struct
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

logger = logging.getLogger("amber.video_reader")

SUPPORTED_VIDEO_EXTENSIONS = {
    ".avi",
    ".mp4",
    ".mov",
    ".mkv",
    ".mpg",
    ".mpeg",
    ".wmv",
    ".flv",
    ".webm",
}


@dataclass(frozen=True)
class AviRiffInfo:
    """Read-only header metadata parsed from a standard RIFF AVI container."""

    handler: str | None
    fps: float | None
    frame_count: int | None
    width: int | None
    height_signed: int | None
    bit_count: int | None
    compression: int | None
    image_size_bytes: int | None
    video_stream_index: int | None

    @property
    def is_uncompressed_bgr24(self) -> bool:
        """True when stream is uncompressed 24-bit BGR (BI_RGB / DIB)."""
        handler_norm = (self.handler or "").strip().upper()
        return (
            self.compression == 0
            and self.bit_count == 24
            and self.width is not None
            and self.width > 0
            and self.height_signed is not None
            and self.height_signed != 0
            and handler_norm in ("", "DIB", "RGB")
        )


def decode_fourcc(fourcc_value: float | int | None) -> str | None:
    """Convert an OpenCV CAP_PROP_FOURCC integer value into a printable 4-char tag."""
    if fourcc_value is None:
        return None
    try:
        code = int(fourcc_value)
    except (TypeError, ValueError):
        return None
    if code <= 0:
        return None
    chars = [chr((code >> (8 * i)) & 0xFF) for i in range(4)]
    codec = "".join(chars).strip("\x00 ").strip()
    if not codec or not all(32 <= ord(c) <= 126 for c in codec):
        return None
    return codec


def _safe_positive_float(value: Any) -> float | None:
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num) or num <= 0.0:
        return None
    return num


def _safe_positive_int(value: Any) -> int | None:
    try:
        num = int(round(float(value)))
    except (TypeError, ValueError):
        return None
    return num if num > 0 else None


def resolve_opencv_backend(cv2_mod: Any, backend_name: str) -> int | None:
    """Map a user-friendly backend name to an OpenCV VideoCapture API flag."""
    name = backend_name.lower()
    if name in ("auto", "default"):
        return None
    mapping = {
        "ffmpeg": getattr(cv2_mod, "CAP_FFMPEG", None),
        "msmf": getattr(cv2_mod, "CAP_MSMF", None),
        "dshow": getattr(cv2_mod, "CAP_DSHOW", None),
    }
    if name not in mapping:
        raise ValueError(
            f"Unsupported OpenCV backend '{backend_name}'. "
            "Choose from: auto, default, ffmpeg, msmf, dshow."
        )
    return mapping[name]


def _iter_riff_chunks(buf: bytes, start: int, end: int) -> Iterator[tuple[bytes, int, int]]:
    pos = start
    while pos + 8 <= end:
        chunk_id = buf[pos : pos + 4]
        chunk_size = struct.unpack_from("<I", buf, pos + 4)[0]
        data_start = pos + 8
        data_end = min(end, data_start + chunk_size)
        yield chunk_id, data_start, data_end
        pos = data_start + chunk_size + (chunk_size & 1)


def inspect_avi_riff_info(vpath: Path) -> AviRiffInfo | None:
    """Parse video stream header metadata from a RIFF AVI file (read-only)."""
    try:
        with vpath.open("rb") as f:
            head = f.read(65536)
    except OSError:
        return None

    if len(head) < 12 or head[:4] != b"RIFF" or head[8:12] != b"AVI ":
        return None

    stream_idx = -1
    for cid, ds, de in _iter_riff_chunks(head, 12, len(head)):
        if cid != b"LIST" or ds + 4 > de:
            continue
        list_type = head[ds : ds + 4]
        if list_type != b"hdrl":
            continue
        for sub_id, sds, sde in _iter_riff_chunks(head, ds + 4, de):
            if sub_id != b"LIST" or sds + 4 > sde:
                continue
            if head[sds : sds + 4] != b"strl":
                continue
            stream_idx += 1
            strh_data: bytes | None = None
            strf_data: bytes | None = None
            for leaf_id, lds, lde in _iter_riff_chunks(head, sds + 4, sde):
                if leaf_id == b"strh":
                    strh_data = head[lds:lde]
                elif leaf_id == b"strf":
                    strf_data = head[lds:lde]
            if not strh_data or len(strh_data) < 40 or strh_data[:4] != b"vids":
                continue
            handler = strh_data[4:8].decode("ascii", errors="replace").strip("\x00 ").strip() or None
            scale, rate, _start, length = struct.unpack_from("<IIII", strh_data, 20)
            fps = (rate / scale) if scale > 0 and rate > 0 else None
            width = height_signed = bit_count = compression = image_size = None
            if strf_data and len(strf_data) >= 24:
                _bi_size, bi_w, bi_h, _planes, bi_bpp, bi_comp, bi_img = struct.unpack_from(
                    "<IiiHHII", strf_data, 0
                )
                width = bi_w if bi_w > 0 else None
                height_signed = bi_h if bi_h != 0 else None
                bit_count = int(bi_bpp)
                compression = int(bi_comp)
                image_size = int(bi_img)
            return AviRiffInfo(
                handler=handler,
                fps=fps,
                frame_count=int(length) if length > 0 else None,
                width=width,
                height_signed=height_signed,
                bit_count=bit_count,
                compression=compression,
                image_size_bytes=image_size,
                video_stream_index=stream_idx,
            )
    return None


def inspect_avi_riff_handler(vpath: Path) -> str | None:
    """Return just the RIFF AVI video handler FourCC hint (e.g., 'DIB')."""
    info = inspect_avi_riff_info(vpath)
    return info.handler if info else None


class UncompressedAviReader:
    """Minimal read-only reader for uncompressed 24-bit BGR (BI_RGB / DIB) AVI streams.

    Reads chunks sequentially inside ``LIST/movi`` without modifying the file
    or requiring external codecs/binaries. Respects 4-byte row stride padding
    and bottom-up vs top-down ``BITMAPINFOHEADER.biHeight`` orientation.
    """

    def __init__(self, path: Path, info: AviRiffInfo | None = None) -> None:
        self.path = Path(path)
        self.info = info if info is not None else inspect_avi_riff_info(self.path)
        self._fp: Any = None
        self._movi_end = 0
        self._video_chunk_ids: set[bytes] = set()
        self._opened = False
        self._width = 0
        self._height = 0
        self._bottom_up = True
        self._stride = 0
        self._expected_bytes = 0
        self._open()

    def _open(self) -> None:
        if self.info is None or not self.info.is_uncompressed_bgr24:
            return
        if self.info.width is None or self.info.height_signed is None:
            return

        w = int(self.info.width)
        h_signed = int(self.info.height_signed)
        h = abs(h_signed)
        row_bytes = w * 3
        stride = (row_bytes + 3) & ~3
        expected = stride * h

        stream_idx = self.info.video_stream_index if self.info.video_stream_index is not None else 0
        prefix = f"{stream_idx:02d}".encode("ascii")
        chunk_ids = {prefix + b"db", prefix + b"dc", prefix + b"iv"}

        fp = self.path.open("rb")
        try:
            header = fp.read(12)
            if len(header) < 12 or header[:4] != b"RIFF" or header[8:12] != b"AVI ":
                fp.close()
                return
            riff_size = struct.unpack_from("<I", header, 4)[0]
            file_end = min(self.path.stat().st_size, riff_size + 8)

            pos = 12
            found_movi = False
            while pos + 8 <= file_end:
                fp.seek(pos)
                ch = fp.read(8)
                if len(ch) < 8:
                    break
                cid = ch[:4]
                csize = struct.unpack_from("<I", ch, 4)[0]
                if cid == b"LIST" and csize >= 4:
                    ltype = fp.read(4)
                    if ltype == b"movi":
                        self._movi_end = min(file_end, pos + 8 + csize)
                        found_movi = True
                        break
                pos = pos + 8 + csize + (csize & 1)

            if not found_movi:
                fp.close()
                return

            self._fp = fp
            self._width = w
            self._height = h
            self._bottom_up = h_signed > 0
            self._stride = stride
            self._expected_bytes = expected
            self._video_chunk_ids = chunk_ids
            self._opened = True
        except OSError:
            fp.close()

    @property
    def backend_name(self) -> str:
        return "avi_bi_rgb_fallback"

    @property
    def codec(self) -> str | None:
        return self.info.handler if self.info else None

    @property
    def fps(self) -> float | None:
        return _safe_positive_float(self.info.fps) if self.info else None

    @property
    def frame_count(self) -> int | None:
        return _safe_positive_int(self.info.frame_count) if self.info else None

    @property
    def width(self) -> int | None:
        return self._width if self._width > 0 else None

    @property
    def height(self) -> int | None:
        return self._height if self._height > 0 else None

    def isOpened(self) -> bool:
        return self._opened

    def get_position_msec(self) -> float | None:
        """Uncompressed raw AVI fallback has no per-frame decoder PTS metadata."""
        return None

    def read(self) -> tuple[bool, np.ndarray | None]:
        if not self._opened or self._fp is None:
            return False, None

        while True:
            pos = self._fp.tell()
            if pos + 8 > self._movi_end:
                return False, None
            ch = self._fp.read(8)
            if len(ch) < 8:
                return False, None
            cid = ch[:4]
            csize = struct.unpack_from("<I", ch, 4)[0]
            data_start = pos + 8
            next_pos = data_start + csize + (csize & 1)

            if cid == b"LIST" and csize >= 4:
                ltype = self._fp.read(4)
                if ltype == b"rec ":
                    # Step inside rec list; chunk headers follow immediately.
                    continue
                self._fp.seek(next_pos)
                continue

            if cid not in self._video_chunk_ids:
                self._fp.seek(next_pos)
                continue

            if csize < self._expected_bytes:
                self._fp.seek(next_pos)
                return False, None

            raw = self._fp.read(self._expected_bytes)
            self._fp.seek(next_pos)
            if len(raw) < self._expected_bytes:
                return False, None

            arr = np.frombuffer(raw, dtype=np.uint8).reshape((self._height, self._stride))
            frame = arr[:, : self._width * 3].reshape((self._height, self._width, 3))
            if self._bottom_up:
                frame = np.ascontiguousarray(frame[::-1, :, :])
            else:
                frame = frame.copy()
            return True, frame

    def iter_frames(self) -> Iterator[tuple[int, np.ndarray]]:
        idx = 0
        while True:
            ok, frame = self.read()
            if not ok or frame is None:
                break
            yield idx, frame
            idx += 1

    def release(self) -> None:
        self._opened = False
        if self._fp is not None:
            try:
                self._fp.close()
            finally:
                self._fp = None

    def __enter__(self) -> UncompressedAviReader:
        return self

    def __exit__(self, *_exc: object) -> None:
        self.release()


class OpenCVVideoReader:
    """Thin wrapper around ``cv2.VideoCapture`` matching the shared reader interface."""

    def __init__(
        self,
        path: Path,
        *,
        cv2_mod: Any,
        backend_name: str = "auto",
    ) -> None:
        self.path = Path(path)
        self._cv2 = cv2_mod
        backend_flag = resolve_opencv_backend(cv2_mod, backend_name)
        self._cap = (
            cv2_mod.VideoCapture(str(self.path), backend_flag)
            if backend_flag is not None
            else cv2_mod.VideoCapture(str(self.path))
        )
        self._opened = bool(self._cap.isOpened())
        raw_backend = None
        if self._opened and hasattr(self._cap, "getBackendName"):
            try:
                raw_backend = str(self._cap.getBackendName())
            except Exception:  # noqa: BLE001
                raw_backend = None
        self.backend_name = raw_backend or backend_name
        self.fps = _safe_positive_float(self._cap.get(cv2_mod.CAP_PROP_FPS)) if self._opened else None
        self.frame_count = (
            _safe_positive_int(self._cap.get(cv2_mod.CAP_PROP_FRAME_COUNT)) if self._opened else None
        )
        self.width = (
            _safe_positive_int(self._cap.get(cv2_mod.CAP_PROP_FRAME_WIDTH)) if self._opened else None
        )
        self.height = (
            _safe_positive_int(self._cap.get(cv2_mod.CAP_PROP_FRAME_HEIGHT)) if self._opened else None
        )
        self.codec = (
            decode_fourcc(self._cap.get(cv2_mod.CAP_PROP_FOURCC)) if self._opened else None
        )

    def isOpened(self) -> bool:
        return self._opened

    def get_position_msec(self) -> float | None:
        """Return decoder-reported timestamp in milliseconds for the last read frame, if valid."""
        if not self._opened or self._cap is None:
            return None
        prop = getattr(self._cv2, "CAP_PROP_POS_MSEC", None)
        if prop is None:
            return None
        try:
            value = float(self._cap.get(prop))
        except Exception:  # noqa: BLE001
            return None
        if not math.isfinite(value) or value < 0.0:
            return None
        return value

    def read(self) -> tuple[bool, np.ndarray | None]:
        return self._cap.read()

    def iter_frames(self) -> Iterator[tuple[int, np.ndarray]]:
        idx = 0
        while True:
            ok, frame = self.read()
            if not ok or frame is None:
                break
            yield idx, frame
            idx += 1

    def release(self) -> None:
        self._opened = False
        if self._cap is not None:
            self._cap.release()

    def __enter__(self) -> OpenCVVideoReader:
        return self

    def __exit__(self, *_exc: object) -> None:
        self.release()


def open_video_reader(
    path: Path,
    *,
    cv2_mod: Any | None = None,
    backend_name: str = "auto",
    allow_dib_fallback: bool = True,
) -> OpenCVVideoReader | UncompressedAviReader:
    """Open a video using OpenCV first, falling back to UncompressedAviReader for DIB AVIs."""
    vpath = Path(path)
    cv2_err: str | None = None

    if cv2_mod is not None:
        try:
            reader = OpenCVVideoReader(vpath, cv2_mod=cv2_mod, backend_name=backend_name)
            if reader.isOpened():
                return reader
            reader.release()
            cv2_err = "OpenCV failed to open video stream."
        except Exception as exc:  # noqa: BLE001
            cv2_err = str(exc)

    if allow_dib_fallback and vpath.suffix.lower() == ".avi":
        riff = inspect_avi_riff_info(vpath)
        if riff is not None and riff.is_uncompressed_bgr24:
            fb = UncompressedAviReader(vpath, info=riff)
            if fb.isOpened():
                logger.info(
                    "Opened %s via %s (OpenCV reason: %s)",
                    vpath.name,
                    fb.backend_name,
                    cv2_err or "not used",
                )
                return fb
            fb.release()

    if cv2_mod is not None:
        return OpenCVVideoReader(vpath, cv2_mod=cv2_mod, backend_name=backend_name)

    raise RuntimeError(
        f"Cannot open video '{vpath}': OpenCV unavailable and not a supported uncompressed BI_RGB AVI."
    )
