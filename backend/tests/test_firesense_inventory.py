"""Unit tests for the canonical FIRESENSE video inventory utility (C1)."""

from __future__ import annotations

import csv
import importlib.util
import json
import sys
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import numpy as np
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "phase2" / "inspect_and_prepare_firesense.py"


def _load_inventory_module() -> Any:
    spec = importlib.util.spec_from_file_location("firesense_inventory", SCRIPT_PATH)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules["firesense_inventory"] = mod
    spec.loader.exec_module(mod)
    return mod


class _FakeCapture:
    """Minimal fake cv2.VideoCapture for deterministic unit tests."""

    def __init__(
        self,
        path: str,
        *,
        opened: bool = True,
        fps: float = 25.0,
        frame_count: int = 50,
        width: int = 320,
        height: int = 240,
        fourcc: int = 0x44495658,  # 'XVID' in little-endian
        frames_to_return: int = 5,
        fail_on_first: bool = False,
        empty_frame: bool = False,
        raise_on_read: bool = False,
        backend_name: str = "FAKE_BACKEND",
    ) -> None:
        self.path = path
        self._opened = opened
        self._props = {
            1: frame_count,  # unused placeholder
            5: fps,          # CAP_PROP_FPS
            7: frame_count,  # CAP_PROP_FRAME_COUNT
            3: width,        # CAP_PROP_FRAME_WIDTH
            4: height,       # CAP_PROP_FRAME_HEIGHT
            6: fourcc,       # CAP_PROP_FOURCC
        }
        self._frames_to_return = frames_to_return
        self._fail_on_first = fail_on_first
        self._empty_frame = empty_frame
        self._raise_on_read = raise_on_read
        self._backend_name = backend_name
        self._idx = 0
        self.released = False

    def isOpened(self) -> bool:
        return self._opened

    def get(self, prop_id: int) -> float:
        return float(self._props.get(prop_id, 0.0))

    def getBackendName(self) -> str:
        return self._backend_name

    def read(self) -> tuple[bool, Any]:
        if self._raise_on_read:
            raise RuntimeError("Simulated OpenCV decode failure")
        if self._fail_on_first or self._idx >= self._frames_to_return:
            return False, None
        self._idx += 1
        if self._empty_frame:
            return True, np.array([], dtype=np.uint8)
        frame = np.zeros((int(self._props[4] or 240), int(self._props[3] or 320), 3), dtype=np.uint8)
        return True, frame

    def release(self) -> None:
        self.released = True


def _make_fake_cv2(overrides: dict[str, dict[str, Any]] | None = None) -> Any:
    overrides = overrides or {}

    def _capture(path: str, _backend: int | None = None) -> _FakeCapture:
        name = Path(path).name
        return _FakeCapture(path, **overrides.get(name, {}))

    return SimpleNamespace(
        __version__="fake-1.0",
        CAP_PROP_FRAME_WIDTH=3,
        CAP_PROP_FRAME_HEIGHT=4,
        CAP_PROP_FPS=5,
        CAP_PROP_FOURCC=6,
        CAP_PROP_FRAME_COUNT=7,
        CAP_FFMPEG=1900,
        CAP_MSMF=1400,
        CAP_DSHOW=700,
        VideoCapture=_capture,
    )


def test_infer_category_and_label_supports_both_layouts() -> None:
    mod = _load_inventory_module()

    assert mod.infer_category_and_label(("fire", "pos", "posVideo1.868.avi")) == ("fire", "positive", True)
    assert mod.infer_category_and_label(("fire", "neg", "negsVideo1.858.avi")) == ("fire", "negative", False)
    assert mod.infer_category_and_label(("smoke", "pos", "testpos01.817.avi")) == ("smoke", "positive", True)
    assert mod.infer_category_and_label(("smoke", "neg", "testneg01.807.avi")) == ("smoke", "negative", False)
    # Legacy extracted/ layout
    assert mod.infer_category_and_label(("extracted", "fire", "pos_videos", "clip.avi")) == (
        "fire",
        "positive",
        True,
    )
    # Directory takes precedence over filename
    assert mod.infer_category_and_label(("smoke", "neg", "pos_looking_cloud.avi")) == (
        "smoke",
        "negative",
        False,
    )
    assert mod.infer_category_and_label(("misc", "clip.avi")) == ("unknown", "unknown", None)


def test_decode_fourcc() -> None:
    mod = _load_inventory_module()
    xvid_int = int.from_bytes(b"XVID", byteorder="little")
    mjpg_int = int.from_bytes(b"MJPG", byteorder="little")
    assert mod.decode_fourcc(xvid_int) == "XVID"
    assert mod.decode_fourcc(mjpg_int) == "MJPG"
    assert mod.decode_fourcc(0) is None
    assert mod.decode_fourcc(None) is None


def test_scan_handles_valid_corrupted_zero_byte_unsupported_and_collisions(tmp_path: Path) -> None:
    mod = _load_inventory_module()
    raw_dir = tmp_path / "raw" / "firesense"
    for sub in ("fire/pos", "fire/neg", "smoke/pos", "smoke/neg"):
        (raw_dir / sub).mkdir(parents=True)

    (raw_dir / "fire/pos/clip1.avi").write_bytes(b"valid-fire-pos")
    # Stem collision across pos and neg in same category
    (raw_dir / "fire/neg/clip1.avi").write_bytes(b"valid-fire-neg")
    (raw_dir / "fire/neg/empty.avi").write_bytes(b"")
    (raw_dir / "smoke/pos/corrupt_open.avi").write_bytes(b"not-a-real-video")
    (raw_dir / "smoke/pos/corrupt_decode.avi").write_bytes(b"header-only")
    (raw_dir / "smoke/neg/readme.txt").write_text("unexpected note", encoding="utf-8")
    (raw_dir / "smoke/neg/no_fps.avi").write_bytes(b"no-fps-header")
    (raw_dir / "smoke/neg/.DS_Store").write_bytes(b"ignored")

    fake_cv2 = _make_fake_cv2(
        {
            "corrupt_open.avi": {"opened": False},
            "corrupt_decode.avi": {"fail_on_first": True},
            "no_fps.avi": {"fps": 0.0, "frame_count": 30},
        }
    )

    records = mod.scan_firesense_directory(
        raw_dir,
        repo_root=tmp_path,
        cv2_mod=fake_cv2,
        compute_sha256=True,
        full_decode_check=False,
    )
    by_rel = {r["relative_path"]: r for r in records}

    # Ignored file should not appear
    assert "smoke/neg/.DS_Store" not in by_rel
    assert len(records) == 7

    # Unique video_ids despite duplicate stem "clip1" (fire/neg sorts before fire/pos)
    ids = [r["video_id"] for r in records]
    assert len(ids) == len(set(ids))
    assert by_rel["fire/neg/clip1.avi"]["video_id"] == "fire_clip1"
    assert by_rel["fire/pos/clip1.avi"]["video_id"] == "fire_positive_clip1"

    # Valid video metadata
    valid = by_rel["fire/pos/clip1.avi"]
    assert valid["processing_status"] == "ok"
    assert valid["readable"] is True
    assert valid["category"] == "fire"
    assert valid["label_polarity"] == "positive"
    assert valid["is_positive"] is True
    assert valid["codec"] == "XVID"
    assert valid["fps"] == 25.0
    assert valid["fps_source"] == "native"
    assert valid["frame_count"] == 50
    assert valid["duration_s"] == 2.0
    assert valid["resolution"] == "320x240"
    assert valid["decoded_frames_checked"] == 2
    assert valid["sha256"] and len(valid["sha256"]) == 64

    # Zero-byte file
    assert by_rel["fire/neg/empty.avi"]["processing_status"] == "corrupted"
    assert by_rel["fire/neg/empty.avi"]["readable"] is False
    assert "empty" in by_rel["fire/neg/empty.avi"]["error_message"].lower()

    # Unopenable video
    assert by_rel["smoke/pos/corrupt_open.avi"]["processing_status"] == "corrupted"
    assert by_rel["smoke/pos/corrupt_open.avi"]["readable"] is False

    # First-frame decode failure
    assert by_rel["smoke/pos/corrupt_decode.avi"]["processing_status"] == "corrupted"
    assert by_rel["smoke/pos/corrupt_decode.avi"]["readable"] is False

    # Unsupported extension
    assert by_rel["smoke/neg/readme.txt"]["processing_status"] == "unsupported"
    assert by_rel["smoke/neg/readme.txt"]["readable"] is False

    # Missing FPS metadata flagged without fabricating 25.0
    no_fps = by_rel["smoke/neg/no_fps.avi"]
    assert no_fps["processing_status"] == "ok"
    assert no_fps["fps"] is None
    assert no_fps["fps_source"] == "unavailable"
    assert no_fps["duration_s"] is None

    # Write CSV, JSON, and summary reports (verifying auto mkdir)
    out_dir = tmp_path / "nested" / "processed" / "inventory"
    summary = mod.build_summary(
        records,
        input_dir=raw_dir,
        output_dir=out_dir,
        manifest_name="firesense_eval_manifest",
        full_decode_check=False,
        backend_name="auto",
        cv2_version="fake-1.0",
    )
    csv_path, json_path, summary_path = mod.write_inventory_reports(records, summary, out_dir)
    assert csv_path.exists()
    assert json_path.exists()
    assert summary_path.exists()

    # Verify CSV compatibility with both run_t22_calibrate_and_firesense.py & evaluate_firesense_onnx.py
    with csv_path.open("r", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 7
    required_for_t22 = {"video_id", "relative_path", "category", "is_positive"}
    required_for_eval = {"video_id", "video_path", "target_class", "label_polarity", "processing_status", "readable"}
    assert required_for_t22.issubset(rows[0].keys())
    assert required_for_eval.issubset(rows[0].keys())

    # Verify JSON manifest is a list of records and summary captures counts accurately
    manifest_json_data = json.loads(json_path.read_text(encoding="utf-8"))
    assert isinstance(manifest_json_data, list)
    assert len(manifest_json_data) == 7

    summary_data = json.loads(summary_path.read_text(encoding="utf-8"))
    assert summary_data["total_files"] == 7
    assert summary_data["readable_videos"] == 3
    assert len(summary_data["corrupted_files"]) == 3
    assert len(summary_data["unsupported_files"]) == 1
    assert summary_data["fps_unavailable_files"] == ["smoke/neg/no_fps.avi"]


def test_scan_raises_for_missing_input_dir(tmp_path: Path) -> None:
    mod = _load_inventory_module()
    with pytest.raises(FileNotFoundError):
        mod.scan_firesense_directory(tmp_path / "does_not_exist", cv2_mod=_make_fake_cv2())


def test_real_opencv_decode_synthetic_video(tmp_path: Path) -> None:
    cv2 = pytest.importorskip("cv2")
    mod = _load_inventory_module()

    raw_dir = tmp_path / "firesense"
    pos_dir = raw_dir / "fire" / "pos"
    pos_dir.mkdir(parents=True)
    video_path = pos_dir / "synth.avi"

    fourcc = cv2.VideoWriter_fourcc(*"MJPG")
    writer = cv2.VideoWriter(str(video_path), fourcc, 10.0, (64, 48))
    assert writer.isOpened()
    for i in range(6):
        frame = np.full((48, 64, 3), i * 30, dtype=np.uint8)
        writer.write(frame)
    writer.release()

    records = mod.scan_firesense_directory(
        raw_dir,
        repo_root=tmp_path,
        cv2_mod=cv2,
        full_decode_check=True,
    )
    assert len(records) == 1
    rec = records[0]
    assert rec["processing_status"] == "ok"
    assert rec["readable"] is True
    assert rec["codec"] == "MJPG"
    assert rec["width"] == 64
    assert rec["height"] == 48
    assert rec["decoded_frames_checked"] == 6
    assert rec["frame_count"] == 6
    assert rec["fps"] == pytest.approx(10.0, rel=0.05)
    assert rec["duration_s"] == pytest.approx(0.6, rel=0.05)


def _write_uncompressed_dib_avi(path: Path, frames_bgr: list[np.ndarray], fps: float = 10.0) -> None:
    """Write a minimal bottom-up 24-bit BI_RGB ('DIB ') AVI with 4-byte row padding."""
    import struct

    h, w, c = frames_bgr[0].shape
    assert c == 3
    row_bytes = w * 3
    stride = (row_bytes + 3) & ~3
    img_size = stride * h

    def _chunk(cid: bytes, payload: bytes) -> bytes:
        pad = b"\x00" if (len(payload) & 1) else b""
        return cid + struct.pack("<I", len(payload)) + payload + pad

    def _list(ltype: bytes, payload: bytes) -> bytes:
        return _chunk(b"LIST", ltype + payload)

    scale = 1000
    rate = int(round(fps * scale))
    usec_per_frame = int(round(1_000_000 / fps))

    avih = struct.pack(
        "<14I",
        usec_per_frame, stride * h * int(fps), 0, 0x10, len(frames_bgr),
        0, 1, img_size, w, h, 0, 0, 0, 0,
    )
    strh = (
        b"vids" + b"DIB "
        + struct.pack("<III", 0, 0, 0)
        + struct.pack("<IIII", scale, rate, 0, len(frames_bgr))
        + struct.pack("<III", img_size, 0, 0)
        + struct.pack("<hhhh", 0, 0, w, h)
    )
    strf = struct.pack("<IiiHHIIiiII", 40, w, h, 1, 24, 0, img_size, 0, 0, 0, 0)
    hdrl = _list(b"hdrl", _chunk(b"avih", avih) + _list(b"strl", _chunk(b"strh", strh) + _chunk(b"strf", strf)))

    movi_parts = []
    for frame in frames_bgr:
        # Store bottom-up with 4-byte padded stride.
        padded = np.zeros((h, stride), dtype=np.uint8)
        padded[:, :row_bytes] = frame[::-1, :, :].reshape((h, row_bytes))
        movi_parts.append(_chunk(b"00db", padded.tobytes()))
    movi = _list(b"movi", b"".join(movi_parts))

    riff_body = b"AVI " + hdrl + movi
    path.write_bytes(b"RIFF" + struct.pack("<I", len(riff_body)) + riff_body)


def test_uncompressed_dib_avi_fallback_reader_and_stride_padding(tmp_path: Path) -> None:
    mod = _load_inventory_module()
    from video_reader import UncompressedAviReader, inspect_avi_riff_info, open_video_reader

    # Odd width (5 px -> 15 bytes -> padded stride 16 bytes) checks row padding & bottom-up flip.
    f0 = np.zeros((4, 5, 3), dtype=np.uint8)
    f0[0, 0] = [10, 20, 30]   # top-left pixel
    f0[3, 4] = [200, 100, 50] # bottom-right pixel
    f1 = np.full((4, 5, 3), 77, dtype=np.uint8)

    raw_dir = tmp_path / "firesense"
    neg_dir = raw_dir / "fire" / "neg"
    neg_dir.mkdir(parents=True)
    avi_path = neg_dir / "dib_clip.avi"
    _write_uncompressed_dib_avi(avi_path, [f0, f1], fps=12.5)

    info = inspect_avi_riff_info(avi_path)
    assert info is not None
    assert info.is_uncompressed_bgr24 is True
    assert info.handler == "DIB"
    assert info.frame_count == 2
    assert info.width == 5 and info.height_signed == 4
    assert info.fps == pytest.approx(12.5)

    # Direct fallback reader decodes exact pixel values.
    with UncompressedAviReader(avi_path, info=info) as reader:
        assert reader.isOpened()
        decoded = [fr for _, fr in reader.iter_frames()]
    assert len(decoded) == 2
    assert np.array_equal(decoded[0], f0)
    assert np.array_equal(decoded[1], f1)

    # OpenCV 5.1.0.95 regression: VideoCapture opens DIB AVI then raises RuntimeError/cv2.error on read().
    crashing_cv2 = _make_fake_cv2({"dib_clip.avi": {"raise_on_read": True, "fourcc": 0}})
    rec = mod.probe_video_file(
        avi_path,
        raw_dir,
        repo_root=tmp_path,
        cv2_mod=crashing_cv2,
        full_decode_check=True,
        allow_dib_fallback=True,
        video_id="fire_dib_clip",
        category="fire",
        polarity="negative",
        is_positive=False,
    )
    assert rec["processing_status"] == "ok"
    assert rec["readable"] is True
    assert rec["capture_backend"] == "avi_bi_rgb_fallback"
    assert rec["codec"] == "DIB"
    assert rec["decoded_frames_checked"] == 2
    assert rec["frame_count"] == 2
    assert rec["fps"] == pytest.approx(12.5)

    # When fallback is explicitly disabled, failure must NOT fabricate readable=True.
    rec_no_fb = mod.probe_video_file(
        avi_path,
        raw_dir,
        repo_root=tmp_path,
        cv2_mod=crashing_cv2,
        full_decode_check=True,
        allow_dib_fallback=False,
        video_id="fire_dib_clip",
        category="fire",
        polarity="negative",
        is_positive=False,
    )
    assert rec_no_fb["readable"] is False
    assert rec_no_fb["processing_status"] == "unsupported"

    # When OpenCV fails to open, open_video_reader selects the fallback automatically.
    unopenable_cv2 = _make_fake_cv2({"dib_clip.avi": {"opened": False}})
    with open_video_reader(avi_path, cv2_mod=unopenable_cv2, allow_dib_fallback=True) as auto_reader:
        assert auto_reader.backend_name == "avi_bi_rgb_fallback"
        ok, frame0 = auto_reader.read()
        assert ok and frame0 is not None and np.array_equal(frame0, f0)


def test_subprocess_probe_falls_back_on_dib_crash_and_respects_disable(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import subprocess

    mod = _load_inventory_module()
    raw_dir = tmp_path / "firesense"
    pos_dir = raw_dir / "smoke" / "pos"
    pos_dir.mkdir(parents=True)
    avi_path = pos_dir / "dib_crash.avi"
    f0 = np.full((8, 8, 3), 42, dtype=np.uint8)
    _write_uncompressed_dib_avi(avi_path, [f0, f0, f0], fps=15.0)

    def _fake_crash(*_args: Any, **_kwargs: Any) -> Any:
        return subprocess.CompletedProcess(
            args=[], returncode=3221225477, stdout="", stderr="cv2.error: Unknown C++ exception"
        )

    monkeypatch.setattr(subprocess, "run", _fake_crash)

    rec = mod._probe_video_in_subprocess(
        avi_path,
        raw_dir,
        repo_root=tmp_path,
        backend_name="auto",
        compute_sha256=False,
        full_decode_check=True,
        allow_dib_fallback=True,
        video_id="smoke_dib_crash",
        category="smoke",
        polarity="positive",
        is_positive=True,
        timeout_s=5.0,
    )
    assert rec["readable"] is True
    assert rec["processing_status"] == "ok"
    assert rec["capture_backend"] == "avi_bi_rgb_fallback"
    assert rec["codec"] == "DIB"
    assert rec["decoded_frames_checked"] == 3

    rec_disabled = mod._probe_video_in_subprocess(
        avi_path,
        raw_dir,
        repo_root=tmp_path,
        backend_name="auto",
        compute_sha256=False,
        full_decode_check=True,
        allow_dib_fallback=False,
        video_id="smoke_dib_crash",
        category="smoke",
        polarity="positive",
        is_positive=True,
        timeout_s=5.0,
    )
    assert rec_disabled["readable"] is False
    assert rec_disabled["processing_status"] == "unsupported"
