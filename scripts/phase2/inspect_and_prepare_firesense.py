"""Canonical FIRESENSE video inventory and external evaluation manifest generator.

Recursively scans an extracted FIRESENSE directory (such as
``data/raw/firesense/{fire,smoke}/{pos,neg}/`` or an ``extracted/`` layout),
verifies video readability and frame decoding with OpenCV, flags corrupted or
unsupported files, and writes canonical CSV/JSON manifests plus a summary JSON.

Does NOT modify original videos and does NOT invent frame-level labels or
bounding boxes (``annotation_level="video_level_only"``).

Usage (from repository root):
    python scripts/phase2/inspect_and_prepare_firesense.py
    python scripts/phase2/inspect_and_prepare_firesense.py \\
        --input-dir data/raw/firesense \\
        --output-dir data/processed/firesense/inventory
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import os
import subprocess
import sys
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

logger = logging.getLogger("amber.firesense_inventory")

_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from video_reader import (  # noqa: E402
    SUPPORTED_VIDEO_EXTENSIONS,
    UncompressedAviReader,
    decode_fourcc,
    inspect_avi_riff_handler,
    inspect_avi_riff_info,
    open_video_reader,
    resolve_opencv_backend,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_INPUT_DIR = REPO_ROOT / "data" / "raw" / "firesense"
DEFAULT_OUTPUT_DIR = REPO_ROOT / "data" / "processed" / "firesense" / "inventory"
DEFAULT_MANIFEST_NAME = "firesense_eval_manifest"

SCHEMA_VERSION = "1.0"
DATASET_NAME = "FIRESENSE"
SOURCE_DOI = "10.5281/zenodo.836749"
DATASET_LICENSE = "CC BY 4.0"

EXPECTED_MD5: dict[str, str] = {
    "smoke_videos.1407.zip": "5ee6bc867c4a9332b4e75f308c26fc23",
    "fire_videos.1406.zip": "7cfe8286cc4b45193149186bf67ea00d",
}

IGNORED_FILENAMES = {".gitkeep", ".ds_store", "thumbs.db", "desktop.ini"}

MANIFEST_FIELDS = [
    "schema_version",
    "video_id",
    "filename",
    "relative_path",
    "video_path",
    "dataset",
    "source_doi",
    "license",
    "category",
    "target_class",
    "label_polarity",
    "video_label",
    "is_positive",
    "size_bytes",
    "sha256",
    "readable",
    "fps",
    "fps_source",
    "width",
    "height",
    "resolution",
    "frame_count",
    "decoded_frames_checked",
    "duration_s",
    "codec",
    "capture_backend",
    "processing_status",
    "error_message",
    "sampling_strategy",
    "annotation_level",
]


def _import_cv2() -> Any:
    try:
        import cv2  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "OpenCV (cv2) is required to inspect FIRESENSE videos. "
            "Install it with: pip install opencv-python-headless"
        ) from exc
    return cv2


def _resolve_backend(cv2_mod: Any, backend_name: str) -> int | None:
    return resolve_opencv_backend(cv2_mod, backend_name)


def file_hash(path: Path, algo: str = "sha256") -> str:
    """Compute a streaming hex digest for a file without loading it fully into RAM."""
    h = hashlib.new(algo)
    with path.open("rb") as f:
        while chunk := f.read(4 * 1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def extract_if_needed(zip_path: Path, target_dir: Path) -> bool:
    """Extract a FIRESENSE archive into target_dir if not already populated."""
    if target_dir.exists() and any(target_dir.rglob("*")):
        logger.info("Archive target already populated, skipping extract: %s", target_dir)
        return False
    target_dir.mkdir(parents=True, exist_ok=True)
    logger.info("Extracting %s -> %s", zip_path, target_dir)
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(target_dir)
    return True


def verify_and_extract_archives(raw_dir: Path, *, verify_md5: bool, extract_zips: bool) -> None:
    """Optionally verify expected archive MD5 checksums and extract FIRESENSE zips."""
    extracted_root = raw_dir / "extracted"
    for zname, expected_md5 in EXPECTED_MD5.items():
        zpath = raw_dir / zname
        if not zpath.exists():
            if verify_md5 or extract_zips:
                raise FileNotFoundError(f"Expected FIRESENSE archive not found: {zpath}")
            continue
        if verify_md5:
            actual_md5 = file_hash(zpath, "md5")
            if actual_md5 != expected_md5:
                raise ValueError(
                    f"MD5 mismatch for {zname}: actual={actual_md5} expected={expected_md5}"
                )
            logger.info("MD5 verified for %s (%s)", zname, actual_md5)
        if extract_zips:
            sub = "fire" if "fire" in zname.lower() else "smoke"
            extract_if_needed(zpath, extracted_root / sub)


def infer_category_and_label(rel_parts: tuple[str, ...]) -> tuple[str, str, bool | None]:
    """Infer (category, label_polarity, is_positive) from relative directory/file parts.

    Supports both:
      - ``fire/pos/posVideo1.868.avi``, ``smoke/neg/testneg01.807.avi``
      - ``extracted/fire/...pos.../posVideo1.868.avi``
    """
    lowered_parts = [p.lower() for p in rel_parts]
    dir_parts = lowered_parts[:-1]
    filename_lower = lowered_parts[-1] if lowered_parts else ""

    category = "unknown"
    for part in dir_parts:
        if part in ("fire", "flame") or "fire" in part or "flame" in part:
            category = "fire"
            break
        if part == "smoke" or "smoke" in part:
            category = "smoke"
            break

    polarity = "unknown"
    is_positive: bool | None = None
    # Check directory segments first so directory names take precedence over filenames.
    for part in reversed(dir_parts):
        if part in ("neg", "negative") or "neg" in part:
            polarity, is_positive = "negative", False
            break
        if part in ("pos", "positive") or "pos" in part:
            polarity, is_positive = "positive", True
            break

    if polarity == "unknown":
        if "neg" in filename_lower:
            polarity, is_positive = "negative", False
        elif "pos" in filename_lower:
            polarity, is_positive = "positive", True

    return category, polarity, is_positive


def infer_label(rel_parts: tuple[str, ...], category: str) -> tuple[str, bool]:
    """Backward-compatible wrapper returning (video_label, is_positive)."""
    _, polarity, is_positive = infer_category_and_label(rel_parts)
    if polarity == "unknown":
        return f"{category}_unknown", False
    return f"{category}_{polarity}", bool(is_positive)


def _make_unique_video_id(
    category: str,
    polarity: str,
    stem: str,
    seen_ids: set[str],
) -> str:
    """Generate T2.2-compatible unique video IDs, disambiguating collisions if needed."""
    base = f"{category}_{stem}"
    if base not in seen_ids:
        seen_ids.add(base)
        return base
    alt = f"{category}_{polarity}_{stem}"
    if alt not in seen_ids:
        seen_ids.add(alt)
        return alt
    idx = 2
    while f"{alt}_{idx}" in seen_ids:
        idx += 1
    unique = f"{alt}_{idx}"
    seen_ids.add(unique)
    return unique


def _format_video_path(vpath: Path, repo_root: Path) -> str:
    resolved = vpath.resolve()
    try:
        return resolved.relative_to(repo_root.resolve()).as_posix()
    except ValueError:
        return resolved.as_posix()


def _inspect_avi_riff_header(vpath: Path) -> str | None:
    """Best-effort read-only AVI RIFF FourCC hint."""
    return inspect_avi_riff_handler(vpath)


def _decode_frames_from_reader(
    reader: Any,
    *,
    full_decode_check: bool,
) -> tuple[int, str | None, tuple[int, ...] | None]:
    decoded_count = 0
    decode_error: str | None = None
    first_shape: tuple[int, ...] | None = None
    limit = None if full_decode_check else 2

    while limit is None or decoded_count < limit:
        ok, frame = reader.read()
        if not ok:
            if decoded_count == 0:
                decode_error = "Decoder failed to decode the first frame."
            break
        if frame is None or getattr(frame, "size", 0) == 0:
            decode_error = f"Empty frame payload at index {decoded_count}."
            break
        if first_shape is None:
            first_shape = tuple(frame.shape)
        decoded_count += 1

    return decoded_count, decode_error, first_shape


def probe_video_file(
    vpath: Path,
    input_dir: Path,
    *,
    repo_root: Path = REPO_ROOT,
    cv2_mod: Any | None = None,
    backend_name: str = "auto",
    compute_sha256: bool = True,
    full_decode_check: bool = False,
    allow_dib_fallback: bool = True,
    video_id: str,
    category: str,
    polarity: str,
    is_positive: bool | None,
) -> dict[str, Any]:
    """Inspect one video file and verify readability and frame decoding."""
    rel_path = vpath.relative_to(input_dir).as_posix()
    size_bytes = vpath.stat().st_size
    ext = vpath.suffix.lower()

    record: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "video_id": video_id,
        "filename": vpath.name,
        "relative_path": rel_path,
        "video_path": _format_video_path(vpath, repo_root),
        "dataset": DATASET_NAME,
        "source_doi": SOURCE_DOI,
        "license": DATASET_LICENSE,
        "category": category,
        "target_class": category,
        "label_polarity": polarity,
        "video_label": f"{category}_{polarity}",
        "is_positive": is_positive,
        "size_bytes": size_bytes,
        "sha256": None,
        "readable": False,
        "fps": None,
        "fps_source": "unavailable",
        "width": None,
        "height": None,
        "resolution": None,
        "frame_count": None,
        "decoded_frames_checked": 0,
        "duration_s": None,
        "codec": None,
        "capture_backend": None,
        "processing_status": "error",
        "error_message": None,
        "sampling_strategy": "uniform_1fps_clip_level_eval_only",
        "annotation_level": "video_level_only",
    }

    if compute_sha256:
        try:
            record["sha256"] = file_hash(vpath, "sha256")
        except OSError as exc:
            record["processing_status"] = "error"
            record["error_message"] = f"Failed to hash file: {exc}"
            return record

    if ext not in SUPPORTED_VIDEO_EXTENSIONS:
        record["processing_status"] = "unsupported"
        record["error_message"] = f"Unsupported file extension '{ext or '<none>'}'."
        return record

    if size_bytes == 0:
        record["processing_status"] = "corrupted"
        record["error_message"] = "Video file is empty (0 bytes)."
        return record

    reader = None
    try:
        reader = open_video_reader(
            vpath,
            cv2_mod=cv2_mod,
            backend_name=backend_name,
            allow_dib_fallback=allow_dib_fallback,
        )
        if not reader.isOpened():
            record["processing_status"] = "corrupted"
            record["error_message"] = "Failed to open video stream."
            return record

        try:
            decoded_count, decode_error, first_shape = _decode_frames_from_reader(
                reader, full_decode_check=full_decode_check
            )
        except Exception as read_exc:  # noqa: BLE001
            # Retry uncompressed BI_RGB AVIs with the pure-Python fallback if OpenCV fails mid-read.
            riff = inspect_avi_riff_info(vpath) if allow_dib_fallback and ext == ".avi" else None
            if (
                not isinstance(reader, UncompressedAviReader)
                and riff is not None
                and riff.is_uncompressed_bgr24
            ):
                logger.warning(
                    "Primary decoder failed for %s (%s); retrying with avi_bi_rgb_fallback.",
                    rel_path,
                    read_exc,
                )
                reader.release()
                reader = UncompressedAviReader(vpath, info=riff)
                decoded_count, decode_error, first_shape = _decode_frames_from_reader(
                    reader, full_decode_check=full_decode_check
                )
            else:
                raise

        record["capture_backend"] = reader.backend_name
        raw_fps = reader.fps
        header_frames = reader.frame_count
        width = reader.width
        height = reader.height
        codec = reader.codec
        if codec is None and ext == ".avi":
            codec = inspect_avi_riff_handler(vpath)
        record["codec"] = codec

        if raw_fps is not None:
            record["fps"] = round(raw_fps, 3)
            record["fps_source"] = "native"
        else:
            logger.warning("Native FPS unavailable for %s", rel_path)

        record["decoded_frames_checked"] = decoded_count

        if (width is None or height is None) and first_shape is not None and len(first_shape) >= 2:
            height = int(first_shape[0])
            width = int(first_shape[1])

        if width is not None and height is not None:
            record["width"] = width
            record["height"] = height
            record["resolution"] = f"{width}x{height}"

        effective_frames = decoded_count if (full_decode_check and decoded_count > 0) else header_frames
        if effective_frames is None and decoded_count > 0:
            effective_frames = decoded_count
        record["frame_count"] = effective_frames

        if raw_fps is not None and effective_frames is not None and effective_frames > 0:
            record["duration_s"] = round(effective_frames / raw_fps, 3)

        if decoded_count == 0:
            record["processing_status"] = "corrupted"
            record["error_message"] = decode_error or "No decodable frames found in video."
            return record

        if decode_error is not None:
            record["processing_status"] = "corrupted"
            record["error_message"] = decode_error
            return record

        if width is None or height is None:
            record["processing_status"] = "corrupted"
            record["error_message"] = "Invalid video dimensions (width/height missing)."
            return record

        record["readable"] = True
        record["processing_status"] = "ok"
        if raw_fps is None:
            record["error_message"] = "Warning: native FPS metadata unavailable."
        return record
    except Exception as exc:  # noqa: BLE001
        logger.exception("Error inspecting video %s", rel_path)
        riff_codec = _inspect_avi_riff_header(vpath)
        if riff_codec and record["codec"] is None:
            record["codec"] = riff_codec
        record["processing_status"] = "unsupported" if riff_codec and riff_codec.upper() in ("DIB", "RGB") else "corrupted"
        hint = f" (AVI vids handler='{riff_codec}')" if riff_codec else ""
        record["error_message"] = f"OpenCV decode exception: {exc}{hint}"
        return record
    finally:
        if reader is not None:
            reader.release()


def _probe_video_in_subprocess(
    vpath: Path,
    input_dir: Path,
    *,
    repo_root: Path,
    backend_name: str,
    compute_sha256: bool,
    full_decode_check: bool,
    allow_dib_fallback: bool,
    video_id: str,
    category: str,
    polarity: str,
    is_positive: bool | None,
    timeout_s: float,
) -> dict[str, Any]:
    """Run probe_video_file in a child process so native OpenCV crashes/hangs are isolated."""
    payload = {
        "vpath": str(vpath),
        "input_dir": str(input_dir),
        "repo_root": str(repo_root),
        "backend_name": backend_name,
        "compute_sha256": compute_sha256,
        "full_decode_check": full_decode_check,
        "allow_dib_fallback": allow_dib_fallback,
        "video_id": video_id,
        "category": category,
        "polarity": polarity,
        "is_positive": is_positive,
    }
    try:
        proc = subprocess.run(
            [sys.executable, str(Path(__file__).resolve()), "--_probe-one", json.dumps(payload)],
            capture_output=True,
            text=True,
            timeout=timeout_s,
            check=False,
        )
    except subprocess.TimeoutExpired:
        riff = inspect_avi_riff_info(vpath) if vpath.suffix.lower() == ".avi" else None
        if allow_dib_fallback and riff is not None and riff.is_uncompressed_bgr24:
            logger.warning(
                "Isolated OpenCV probe timed out for %s; falling back to avi_bi_rgb_fallback.",
                vpath.name,
            )
            return probe_video_file(
                vpath,
                input_dir,
                repo_root=repo_root,
                cv2_mod=None,
                backend_name="avi_bi_rgb_fallback",
                compute_sha256=compute_sha256,
                full_decode_check=full_decode_check,
                allow_dib_fallback=True,
                video_id=video_id,
                category=category,
                polarity=polarity,
                is_positive=is_positive,
            )
        riff_codec = riff.handler if riff else None
        rel_path = vpath.relative_to(input_dir).as_posix()
        status = "unsupported" if riff_codec and riff_codec.upper() in ("DIB", "RGB") else "error"
        hint = f" (AVI vids handler='{riff_codec}')" if riff_codec else ""
        logger.warning("Probe timed out after %.1fs for %s%s", timeout_s, rel_path, hint)
        return {
            "schema_version": SCHEMA_VERSION,
            "video_id": video_id,
            "filename": vpath.name,
            "relative_path": rel_path,
            "video_path": _format_video_path(vpath, repo_root),
            "dataset": DATASET_NAME,
            "source_doi": SOURCE_DOI,
            "license": DATASET_LICENSE,
            "category": category,
            "target_class": category,
            "label_polarity": polarity,
            "video_label": f"{category}_{polarity}",
            "is_positive": is_positive,
            "size_bytes": vpath.stat().st_size,
            "sha256": file_hash(vpath, "sha256") if compute_sha256 else None,
            "readable": False,
            "fps": None,
            "fps_source": "unavailable",
            "width": None,
            "height": None,
            "resolution": None,
            "frame_count": None,
            "decoded_frames_checked": 0,
            "duration_s": None,
            "codec": riff_codec,
            "capture_backend": backend_name,
            "processing_status": status,
            "error_message": f"OpenCV probe timed out after {timeout_s:.1f}s{hint}.",
            "sampling_strategy": "uniform_1fps_clip_level_eval_only",
            "annotation_level": "video_level_only",
        }

    # Find the JSON payload line emitted by the child process.
    stdout_lines = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    if proc.returncode == 0 and stdout_lines:
        try:
            return json.loads(stdout_lines[-1])
        except json.JSONDecodeError:
            pass

    riff = inspect_avi_riff_info(vpath) if vpath.suffix.lower() == ".avi" else None
    if allow_dib_fallback and riff is not None and riff.is_uncompressed_bgr24:
        logger.warning(
            "Isolated OpenCV probe failed for %s (rc=%s); falling back to avi_bi_rgb_fallback.",
            vpath.name,
            proc.returncode,
        )
        return probe_video_file(
            vpath,
            input_dir,
            repo_root=repo_root,
            cv2_mod=None,
            backend_name="avi_bi_rgb_fallback",
            compute_sha256=compute_sha256,
            full_decode_check=full_decode_check,
            allow_dib_fallback=True,
            video_id=video_id,
            category=category,
            polarity=polarity,
            is_positive=is_positive,
        )

    riff_codec = riff.handler if riff else None
    rel_path = vpath.relative_to(input_dir).as_posix()
    err_detail = (proc.stderr or proc.stdout or f"exit code {proc.returncode}").strip()
    err_line = err_detail.splitlines()[-1][:300] if err_detail else f"exit code {proc.returncode}"
    status = "unsupported" if riff_codec and riff_codec.upper() in ("DIB", "RGB") else "corrupted"
    hint = f" (AVI vids handler='{riff_codec}')" if riff_codec else ""
    logger.warning("Isolated probe failed for %s: rc=%s %s%s", rel_path, proc.returncode, err_line, hint)
    return {
        "schema_version": SCHEMA_VERSION,
        "video_id": video_id,
        "filename": vpath.name,
        "relative_path": rel_path,
        "video_path": _format_video_path(vpath, repo_root),
        "dataset": DATASET_NAME,
        "source_doi": SOURCE_DOI,
        "license": DATASET_LICENSE,
        "category": category,
        "target_class": category,
        "label_polarity": polarity,
        "video_label": f"{category}_{polarity}",
        "is_positive": is_positive,
        "size_bytes": vpath.stat().st_size,
        "sha256": file_hash(vpath, "sha256") if compute_sha256 else None,
        "readable": False,
        "fps": None,
        "fps_source": "unavailable",
        "width": None,
        "height": None,
        "resolution": None,
        "frame_count": None,
        "decoded_frames_checked": 0,
        "duration_s": None,
        "codec": riff_codec,
        "capture_backend": backend_name,
        "processing_status": status,
        "error_message": f"Isolated OpenCV probe failed (exit {proc.returncode}): {err_line}{hint}",
        "sampling_strategy": "uniform_1fps_clip_level_eval_only",
        "annotation_level": "video_level_only",
    }


def build_summary(
    records: list[dict[str, Any]],
    *,
    input_dir: Path,
    output_dir: Path,
    manifest_name: str,
    full_decode_check: bool,
    backend_name: str,
    cv2_version: str | None,
) -> dict[str, Any]:
    """Build an aggregate summary report from per-video inventory records."""
    status_counts = Counter(r["processing_status"] for r in records)
    category_label_counts = Counter(r["video_label"] for r in records)
    codec_counts = Counter(r["codec"] or "unknown" for r in records if r["readable"])
    backend_counts = Counter(r["capture_backend"] or "unknown" for r in records if r["readable"])
    durations = [float(r["duration_s"]) for r in records if r["duration_s"] is not None]
    total_size = sum(int(r["size_bytes"] or 0) for r in records)

    corrupted = [
        {"video_id": r["video_id"], "relative_path": r["relative_path"], "error": r["error_message"]}
        for r in records
        if r["processing_status"] == "corrupted"
    ]
    unsupported = [
        {"video_id": r["video_id"], "relative_path": r["relative_path"], "error": r["error_message"]}
        for r in records
        if r["processing_status"] == "unsupported"
    ]
    errored = [
        {"video_id": r["video_id"], "relative_path": r["relative_path"], "error": r["error_message"]}
        for r in records
        if r["processing_status"] == "error"
    ]
    fps_unavailable = [
        r["relative_path"] for r in records if r["readable"] and r["fps_source"] != "native"
    ]

    return {
        "schema_version": SCHEMA_VERSION,
        "dataset": DATASET_NAME,
        "source_doi": SOURCE_DOI,
        "license": DATASET_LICENSE,
        "annotation_level": "video_level_only",
        "generated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "input_dir": input_dir.as_posix(),
        "output_dir": output_dir.as_posix(),
        "manifest_csv": (output_dir / f"{manifest_name}.csv").as_posix(),
        "manifest_json": (output_dir / f"{manifest_name}.json").as_posix(),
        "opencv_version": cv2_version,
        "requested_backend": backend_name,
        "full_decode_check": full_decode_check,
        "total_files": len(records),
        "readable_videos": sum(1 for r in records if r["readable"]),
        "total_size_bytes": total_size,
        "total_size_mb": round(total_size / (1024 * 1024), 2),
        "total_duration_s": round(sum(durations), 3) if durations else 0.0,
        "duration_stats_s": {
            "min": round(min(durations), 3) if durations else None,
            "max": round(max(durations), 3) if durations else None,
            "mean": round(sum(durations) / len(durations), 3) if durations else None,
        },
        "status_counts": dict(sorted(status_counts.items())),
        "category_label_counts": dict(sorted(category_label_counts.items())),
        "codec_counts": dict(sorted(codec_counts.items())),
        "backend_counts": dict(sorted(backend_counts.items())),
        "corrupted_files": corrupted,
        "unsupported_files": unsupported,
        "error_files": errored,
        "fps_unavailable_files": fps_unavailable,
    }


def scan_firesense_directory(
    input_dir: Path,
    *,
    repo_root: Path = REPO_ROOT,
    cv2_mod: Any | None = None,
    backend_name: str = "auto",
    compute_sha256: bool = True,
    full_decode_check: bool = False,
    isolate_probe: bool = False,
    probe_timeout_s: float = 15.0,
    allow_dib_fallback: bool = True,
) -> list[dict[str, Any]]:
    """Recursively scan input_dir and produce normalized inventory records."""
    if not input_dir.exists() or not input_dir.is_dir():
        raise FileNotFoundError(f"FIRESENSE input directory does not exist: {input_dir}")

    cv2 = None if isolate_probe else (cv2_mod if cv2_mod is not None else _import_cv2())
    seen_ids: set[str] = set()
    records: list[dict[str, Any]] = []

    for fpath in sorted(p for p in input_dir.rglob("*") if p.is_file()):
        name_lower = fpath.name.lower()
        if name_lower in IGNORED_FILENAMES:
            continue
        # Skip original Zenodo zip archives sitting at the root level.
        if fpath.parent == input_dir and fpath.suffix.lower() == ".zip":
            continue

        rel_parts = fpath.relative_to(input_dir).parts
        category, polarity, is_positive = infer_category_and_label(rel_parts)
        video_id = _make_unique_video_id(category, polarity, fpath.stem, seen_ids)

        if isolate_probe and fpath.suffix.lower() in SUPPORTED_VIDEO_EXTENSIONS and fpath.stat().st_size > 0:
            rec = _probe_video_in_subprocess(
                fpath,
                input_dir,
                repo_root=repo_root,
                backend_name=backend_name,
                compute_sha256=compute_sha256,
                full_decode_check=full_decode_check,
                allow_dib_fallback=allow_dib_fallback,
                video_id=video_id,
                category=category,
                polarity=polarity,
                is_positive=is_positive,
                timeout_s=probe_timeout_s,
            )
        else:
            rec = probe_video_file(
                fpath,
                input_dir,
                repo_root=repo_root,
                cv2_mod=cv2,
                backend_name=backend_name,
                compute_sha256=compute_sha256,
                full_decode_check=full_decode_check,
                allow_dib_fallback=allow_dib_fallback,
                video_id=video_id,
                category=category,
                polarity=polarity,
                is_positive=is_positive,
            )
        records.append(rec)

    return records


def write_inventory_reports(
    records: list[dict[str, Any]],
    summary: dict[str, Any],
    output_dir: Path,
    manifest_name: str = DEFAULT_MANIFEST_NAME,
) -> tuple[Path, Path, Path]:
    """Write CSV manifest, JSON manifest, and JSON summary report (creating dirs if needed)."""
    output_dir.mkdir(parents=True, exist_ok=True)
    manifest_csv = output_dir / f"{manifest_name}.csv"
    manifest_json = output_dir / f"{manifest_name}.json"
    summary_json = output_dir / "firesense_inventory_summary.json"

    with manifest_csv.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=MANIFEST_FIELDS)
        writer.writeheader()
        for row in records:
            writer.writerow({k: row.get(k) for k in MANIFEST_FIELDS})

    manifest_json.write_text(json.dumps(records, indent=2), encoding="utf-8")
    summary_json.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return manifest_csv, manifest_json, summary_json


def _configure_logging(level: str) -> None:
    numeric = getattr(logging, level.upper(), logging.INFO)
    logging.basicConfig(
        level=numeric,
        format="%(asctime)sZ | level=%(levelname)s | logger=%(name)s | msg=%(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Build canonical CSV/JSON inventory reports for the FIRESENSE video dataset."
    )
    parser.add_argument(
        "--input-dir",
        type=Path,
        default=Path(os.environ.get("FIRESENSE_RAW_DIR", str(DEFAULT_INPUT_DIR))),
        help="Root directory containing FIRESENSE videos (default: data/raw/firesense).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path(os.environ.get("FIRESENSE_INVENTORY_OUT_DIR", str(DEFAULT_OUTPUT_DIR))),
        help="Directory for CSV/JSON inventory outputs (default: data/processed/firesense/inventory).",
    )
    parser.add_argument(
        "--manifest-name",
        default=DEFAULT_MANIFEST_NAME,
        help="Base filename (without extension) for manifest CSV/JSON (default: firesense_eval_manifest).",
    )
    parser.add_argument(
        "--backend",
        default="auto",
        choices=("auto", "default", "ffmpeg", "msmf", "dshow"),
        help="OpenCV VideoCapture backend (default: auto).",
    )
    parser.add_argument(
        "--verify-md5",
        action="store_true",
        help="Verify Zenodo archive MD5 checksums inside --input-dir before scanning.",
    )
    parser.add_argument(
        "--extract-zips",
        action="store_true",
        help="Extract Zenodo archives inside --input-dir into extracted/{fire,smoke}/ if missing.",
    )
    parser.add_argument(
        "--skip-hash",
        action="store_true",
        help="Skip per-video SHA-256 hashing for faster local checks.",
    )
    parser.add_argument(
        "--full-decode-check",
        action="store_true",
        help="Decode every frame of every video to detect mid-stream corruption (slower).",
    )
    parser.add_argument(
        "--in-process",
        action="store_true",
        help="Probe videos in-process instead of isolated child processes (faster, less resilient to OpenCV hangs).",
    )
    parser.add_argument(
        "--probe-timeout-s",
        type=float,
        default=15.0,
        help="Per-video timeout in seconds for isolated OpenCV probing (default: 15.0).",
    )
    parser.add_argument(
        "--no-dib-fallback",
        action="store_true",
        help="Disable the pure-Python BI_RGB/DIB uncompressed AVI fallback reader.",
    )
    parser.add_argument(
        "--log-level",
        default="INFO",
        choices=("DEBUG", "INFO", "WARNING", "ERROR"),
        help="Logging verbosity (default: INFO).",
    )
    parser.add_argument("--_probe-one", dest="probe_one", default=None, help=argparse.SUPPRESS)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if args.probe_one is not None:
        p = json.loads(args.probe_one)
        cv2 = _import_cv2()
        rec = probe_video_file(
            Path(p["vpath"]),
            Path(p["input_dir"]),
            repo_root=Path(p["repo_root"]),
            cv2_mod=cv2,
            backend_name=p["backend_name"],
            compute_sha256=bool(p["compute_sha256"]),
            full_decode_check=bool(p["full_decode_check"]),
            allow_dib_fallback=bool(p.get("allow_dib_fallback", True)),
            video_id=p["video_id"],
            category=p["category"],
            polarity=p["polarity"],
            is_positive=p["is_positive"],
        )
        print(json.dumps(rec))
        return 0

    _configure_logging(args.log_level)

    input_dir = args.input_dir.resolve()
    output_dir = args.output_dir.resolve()
    logger.info("Starting FIRESENSE inventory scan: input_dir=%s output_dir=%s", input_dir, output_dir)

    if args.verify_md5 or args.extract_zips:
        verify_and_extract_archives(
            input_dir,
            verify_md5=args.verify_md5,
            extract_zips=args.extract_zips,
        )

    cv2 = _import_cv2()
    records = scan_firesense_directory(
        input_dir,
        repo_root=REPO_ROOT,
        cv2_mod=cv2,
        backend_name=args.backend,
        compute_sha256=not args.skip_hash,
        full_decode_check=args.full_decode_check,
        isolate_probe=not args.in_process,
        probe_timeout_s=args.probe_timeout_s,
        allow_dib_fallback=not args.no_dib_fallback,
    )
    summary = build_summary(
        records,
        input_dir=input_dir,
        output_dir=output_dir,
        manifest_name=args.manifest_name,
        full_decode_check=args.full_decode_check,
        backend_name=args.backend,
        cv2_version=getattr(cv2, "__version__", None),
    )
    manifest_csv, manifest_json, summary_json = write_inventory_reports(
        records, summary, output_dir, manifest_name=args.manifest_name
    )

    logger.info(
        "Inventory complete: total_files=%d readable=%d status=%s labels=%s",
        summary["total_files"],
        summary["readable_videos"],
        summary["status_counts"],
        summary["category_label_counts"],
    )
    logger.info("Wrote manifest CSV: %s", manifest_csv)
    logger.info("Wrote manifest JSON: %s", manifest_json)
    logger.info("Wrote summary JSON: %s", summary_json)

    if summary["corrupted_files"] or summary["error_files"]:
        logger.warning(
            "Detected corrupted/error files: corrupted=%d error=%d",
            len(summary["corrupted_files"]),
            len(summary["error_files"]),
        )
    if summary["unsupported_files"]:
        logger.warning("Detected unsupported files: %d", len(summary["unsupported_files"]))

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
