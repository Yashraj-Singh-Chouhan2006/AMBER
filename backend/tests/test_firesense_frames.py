"""Unit tests for C2 reproducible FIRESENSE frame extraction."""

from __future__ import annotations

import csv
import importlib.util
import json
import struct
import sys
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import numpy as np
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = REPO_ROOT / "scripts" / "phase2" / "extract_firesense_frames.py"


def _load_extractor_module() -> Any:
    spec = importlib.util.spec_from_file_location("firesense_frame_extractor", SCRIPT_PATH)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules["firesense_frame_extractor"] = mod
    spec.loader.exec_module(mod)
    return mod


def _write_uncompressed_dib_avi(path: Path, frames_bgr: list[np.ndarray], fps: float = 10.0) -> None:
    """Write a minimal bottom-up 24-bit BI_RGB ('DIB ') AVI with 4-byte row padding."""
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
        usec_per_frame, stride * h * int(max(1, fps)), 0, 0x10, len(frames_bgr),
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
        padded = np.zeros((h, stride), dtype=np.uint8)
        padded[:, :row_bytes] = frame[::-1, :, :].reshape((h, row_bytes))
        movi_parts.append(_chunk(b"00db", padded.tobytes()))
    movi = _list(b"movi", b"".join(movi_parts))

    riff_body = b"AVI " + hdrl + movi
    path.write_bytes(b"RIFF" + struct.pack("<I", len(riff_body)) + riff_body)


def _write_manifest(path: Path, rows: list[dict[str, Any]]) -> None:
    fields = [
        "video_id",
        "filename",
        "relative_path",
        "video_path",
        "category",
        "video_label",
        "label_polarity",
        "is_positive",
        "fps",
        "frame_count",
        "processing_status",
        "readable",
    ]
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def _make_synth_frames(count: int, w: int = 32, h: int = 24) -> list[np.ndarray]:
    frames = []
    for i in range(count):
        val = (i * 11) % 256
        fr = np.full((h, w, 3), val, dtype=np.uint8)
        fr[0, 0] = [i % 256, (i * 3) % 256, 200]
        frames.append(fr)
    return frames


def test_schedule_fractional_fps_short_video_and_limits() -> None:
    mod = _load_extractor_module()

    # Exact integer FPS: 25 fps, 125 frames (5s), interval 2s -> 0, 50, 100
    assert mod.compute_sample_schedule(fps=25.0, frame_count=125, interval_s=2.0) == [
        (0, 0.0),
        (50, 2.0),
        (100, 4.0),
    ]

    # Fractional FPS: 29.97 fps, 180 frames (~6.006s), interval 2s -> round half up
    assert mod.compute_sample_schedule(fps=29.97, frame_count=180, interval_s=2.0) == [
        (0, 0.0),
        (60, 2.0),
        (120, 4.0),
    ]

    # Short video (< interval_s): always keeps frame 0
    assert mod.compute_sample_schedule(fps=24.055, frame_count=45, interval_s=2.0) == [
        (0, 0.0),
    ]

    # Per-video limit
    assert mod.compute_sample_schedule(
        fps=10.0, frame_count=100, interval_s=2.0, max_frames_per_video=2
    ) == [(0, 0.0), (20, 2.0)]

    # Deduplication when very small interval collapses onto same frame index
    sched = mod.compute_sample_schedule(fps=10.0, frame_count=5, interval_s=0.01)
    indices = [idx for idx, _ in sched]
    assert len(indices) == len(set(indices))
    assert indices == [0, 1, 2, 3, 4]


def test_dry_run_and_frame_limits_write_no_files(tmp_path: Path) -> None:
    mod = _load_extractor_module()
    manifest = tmp_path / "manifest.csv"
    out_dir = tmp_path / "out_frames"
    _write_manifest(
        manifest,
        [
            {
                "video_id": "fire_short",
                "filename": "short.avi",
                "relative_path": "fire/neg/short.avi",
                "video_path": "fire/neg/short.avi",
                "category": "fire",
                "video_label": "fire_negative",
                "label_polarity": "negative",
                "is_positive": "False",
                "fps": "24.055",
                "frame_count": "45",
                "processing_status": "ok",
                "readable": "True",
            },
            {
                "video_id": "smoke_long",
                "filename": "long.avi",
                "relative_path": "smoke/pos/long.avi",
                "video_path": "smoke/pos/long.avi",
                "category": "smoke",
                "video_label": "smoke_positive",
                "label_polarity": "positive",
                "is_positive": "True",
                "fps": "10.0",
                "frame_count": "100",
                "processing_status": "ok",
                "readable": "True",
            },
        ],
    )

    summary = mod.run_extraction(
        manifest_path=manifest,
        root_dir=tmp_path,
        output_dir=out_dir,
        interval_s=2.0,
        max_total_frames=3,
        dry_run=True,
    )
    assert summary["dry_run"] is True
    assert summary["estimated_total_frames"] == 3
    assert summary["estimated_frames_per_category"] == {"fire": 1, "smoke": 2}
    assert summary["short_videos_below_interval"] == ["fire_short"]
    assert not out_dir.exists()


def test_reproducibility_duplicate_prevention_stale_cleanup_and_timestamps(tmp_path: Path) -> None:
    cv2 = pytest.importorskip("cv2")
    mod = _load_extractor_module()

    raw_dir = tmp_path / "raw" / "firesense"
    pos_dir = raw_dir / "fire" / "pos"
    pos_dir.mkdir(parents=True)
    avi_path = pos_dir / "clip_pos.avi"
    frames = _make_synth_frames(50, w=64, h=48)
    _write_uncompressed_dib_avi(avi_path, frames, fps=10.0)

    manifest = tmp_path / "manifest.csv"
    out_dir = tmp_path / "frames"
    _write_manifest(
        manifest,
        [
            {
                "video_id": "fire_clip_pos",
                "filename": "clip_pos.avi",
                "relative_path": "fire/pos/clip_pos.avi",
                "video_path": "raw/firesense/fire/pos/clip_pos.avi",
                "category": "fire",
                "video_label": "fire_positive",
                "label_polarity": "positive",
                "is_positive": "True",
                "fps": "10.0",
                "frame_count": "50",
                "processing_status": "ok",
                "readable": "True",
            }
        ],
    )

    # Run 1: extract at 2s interval (frames 0, 20, 40)
    s1 = mod.run_extraction(
        manifest_path=manifest,
        root_dir=tmp_path,
        output_dir=out_dir,
        interval_s=2.0,
        jpeg_quality=95,
        cv2_mod=cv2,
    )
    assert s1["videos_succeeded"] == 1
    assert s1["videos_failed"] == 0
    assert s1["total_extracted_frames"] == 3
    assert s1["frames_written_new"] == 3
    assert s1["frames_reused_existing"] == 0
    assert s1["annotation_level"] == "video_level_only"
    assert s1["frame_label_available"] is False

    # Verify manifest rows preserve resolution & explicitly mark video_level_only
    rows = json.loads((out_dir / "firesense_frames_manifest.json").read_text(encoding="utf-8"))
    assert [r["source_frame_index"] for r in rows] == [0, 20, 40]
    assert all(r["resolution"] == "64x48" for r in rows)
    assert all(r["frame_label_available"] is False for r in rows)
    assert all(r["annotation_level"] == "video_level_only" for r in rows)
    assert all(r["timestamp_source"] in ("decoder_provided", "calculated_from_fps") for r in rows)
    assert all(r["video_label"] == "fire_positive" for r in rows)

    # Run 2 (identical settings): reuses existing files, identical frame_set_sha256, no duplicates
    s2 = mod.run_extraction(
        manifest_path=manifest,
        root_dir=tmp_path,
        output_dir=out_dir,
        interval_s=2.0,
        jpeg_quality=95,
        cv2_mod=cv2,
    )
    assert s2["total_extracted_frames"] == 3
    assert s2["frames_reused_existing"] == 3
    assert s2["frames_written_new"] == 0
    assert s2["frame_set_sha256"] == s1["frame_set_sha256"]

    # Run 3 (identical settings + force re-encode): byte-identical SHA-256
    s3 = mod.run_extraction(
        manifest_path=manifest,
        root_dir=tmp_path,
        output_dir=out_dir,
        interval_s=2.0,
        jpeg_quality=95,
        force=True,
        cv2_mod=cv2,
    )
    assert s3["frames_written_new"] == 3
    assert s3["frame_set_sha256"] == s1["frame_set_sha256"]

    # Run 4 (changed interval without --clean): refuses stale mixed output
    with pytest.raises(RuntimeError, match="different settings"):
        mod.run_extraction(
            manifest_path=manifest,
            root_dir=tmp_path,
            output_dir=out_dir,
            interval_s=1.0,
            jpeg_quality=95,
            cv2_mod=cv2,
        )

    # Run 5 (changed interval with --clean): removes stale JPEGs and extracts 5 frames cleanly
    s5 = mod.run_extraction(
        manifest_path=manifest,
        root_dir=tmp_path,
        output_dir=out_dir,
        interval_s=1.0,
        jpeg_quality=95,
        clean=True,
        cv2_mod=cv2,
    )
    assert s5["total_extracted_frames"] == 5
    on_disk_jpgs = list(out_dir.rglob("*.jpg"))
    assert len(on_disk_jpgs) == 5


def test_dib_fallback_extraction_and_calculated_timestamps(tmp_path: Path) -> None:
    cv2_real = pytest.importorskip("cv2")
    mod = _load_extractor_module()

    raw_dir = tmp_path / "raw" / "firesense"
    neg_dir = raw_dir / "smoke" / "neg"
    neg_dir.mkdir(parents=True)
    avi_path = neg_dir / "dib_fb.avi"
    frames = _make_synth_frames(30, w=20, h=16)
    _write_uncompressed_dib_avi(avi_path, frames, fps=10.0)

    manifest = tmp_path / "manifest.csv"
    out_dir = tmp_path / "frames_fb"
    _write_manifest(
        manifest,
        [
            {
                "video_id": "smoke_dib_fb",
                "filename": "dib_fb.avi",
                "relative_path": "smoke/neg/dib_fb.avi",
                "video_path": "raw/firesense/smoke/neg/dib_fb.avi",
                "category": "smoke",
                "video_label": "smoke_negative",
                "label_polarity": "negative",
                "is_positive": "False",
                "fps": "10.0",
                "frame_count": "30",
                "processing_status": "ok",
                "readable": "True",
            }
        ],
    )

    # Simulate OpenCV 5.1.0.95 failing to open VideoCapture while still providing imencode().
    class _BrokenCap:
        def isOpened(self) -> bool:
            return False

        def release(self) -> None:
            pass

    broken_cv2 = SimpleNamespace(
        __version__="broken-5.1.0",
        VideoCapture=lambda *_a, **_k: _BrokenCap(),
        IMWRITE_JPEG_QUALITY=cv2_real.IMWRITE_JPEG_QUALITY,
        imencode=cv2_real.imencode,
    )

    summary = mod.run_extraction(
        manifest_path=manifest,
        root_dir=tmp_path,
        output_dir=out_dir,
        interval_s=2.0,
        jpeg_quality=90,
        allow_dib_fallback=True,
        cv2_mod=broken_cv2,
    )
    assert summary["videos_succeeded"] == 1
    assert summary["total_extracted_frames"] == 2
    assert summary["decoder_backend_counts"] == {"avi_bi_rgb_fallback": 2}
    assert summary["timestamp_source_counts"] == {"calculated_from_fps": 2}

    rows = json.loads((out_dir / "firesense_frames_manifest.json").read_text(encoding="utf-8"))
    assert [r["source_frame_index"] for r in rows] == [0, 20]
    assert [r["timestamp_s"] for r in rows] == [0.0, 2.0]
    assert all(r["timestamp_source"] == "calculated_from_fps" for r in rows)
    assert all(r["decoder_backend"] == "avi_bi_rgb_fallback" for r in rows)


def test_max_total_frames_cap_across_videos(tmp_path: Path) -> None:
    cv2 = pytest.importorskip("cv2")
    mod = _load_extractor_module()

    raw_dir = tmp_path / "raw"
    (raw_dir / "fire/pos").mkdir(parents=True)
    (raw_dir / "smoke/neg").mkdir(parents=True)
    v1 = raw_dir / "fire/pos/v1.avi"
    v2 = raw_dir / "smoke/neg/v2.avi"
    _write_uncompressed_dib_avi(v1, _make_synth_frames(40, 16, 16), fps=10.0)
    _write_uncompressed_dib_avi(v2, _make_synth_frames(40, 16, 16), fps=10.0)

    manifest = tmp_path / "manifest.csv"
    _write_manifest(
        manifest,
        [
            {
                "video_id": "fire_v1",
                "filename": "v1.avi",
                "relative_path": "fire/pos/v1.avi",
                "video_path": "raw/fire/pos/v1.avi",
                "category": "fire",
                "video_label": "fire_positive",
                "label_polarity": "positive",
                "is_positive": "True",
                "fps": "10.0",
                "frame_count": "40",
                "processing_status": "ok",
                "readable": "True",
            },
            {
                "video_id": "smoke_v2",
                "filename": "v2.avi",
                "relative_path": "smoke/neg/v2.avi",
                "video_path": "raw/smoke/neg/v2.avi",
                "category": "smoke",
                "video_label": "smoke_negative",
                "label_polarity": "negative",
                "is_positive": "False",
                "fps": "10.0",
                "frame_count": "40",
                "processing_status": "ok",
                "readable": "True",
            },
        ],
    )

    out_dir = tmp_path / "out_cap"
    summary = mod.run_extraction(
        manifest_path=manifest,
        root_dir=tmp_path,
        output_dir=out_dir,
        interval_s=1.0,
        max_frames_per_video=3,
        max_total_frames=4,
        cv2_mod=cv2,
    )
    assert summary["total_extracted_frames"] == 4
    assert summary["frames_per_category"] == {"fire": 3, "smoke": 1}


def test_decoder_timestamps_beyond_duration_use_fps() -> None:
    mod = _load_extractor_module()
    last = None
    for idx, ms in [(0, 0), (60, 7800), (120, 16367), (180, 24733)]:
        reader = SimpleNamespace(get_position_msec=lambda ms=ms: ms)
        time_s, source, last = mod._resolve_frame_timestamp(
            reader, src_idx=idx, fps=30, duration_s=6.067, last_decoder_ms=last
        )
        assert time_s == idx / 30
        assert source == ("decoder_provided" if not idx else "calculated_from_fps")
        assert last == 0
