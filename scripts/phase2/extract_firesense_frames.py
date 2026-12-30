"""Deterministic, reproducible FIRESENSE video frame extractor (C2).

Reads the canonical C1 inventory manifest (``firesense_eval_manifest.csv``),
selects source frame indices deterministically from ``interval_s`` and native
``fps``, decodes frames through the shared ``video_reader.py`` (including its
uncompressed ``DIB`` / ``BI_RGB`` fallback), saves full-resolution JPEG frames,
and emits canonical CSV/JSON manifests and extraction summaries.

IMPORTANT:
    FIRESENSE provides **video-level labels only** (no native frame-level
    annotations or bounding boxes). Every row explicitly sets
    ``annotation_level="video_level_only"`` and ``frame_label_available=False``.

Usage (from repository root):
    # Dry-run estimate across all 49 videos
    python scripts/phase2/extract_firesense_frames.py --dry-run

    # Extract frames every 2 seconds across all 49 videos
    python scripts/phase2/extract_firesense_frames.py --interval-s 2.0 --jpeg-quality 95
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import math
import os
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

logger = logging.getLogger("amber.firesense_frames")

_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from video_reader import UncompressedAviReader, inspect_avi_riff_info, open_video_reader  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MANIFEST = (
    REPO_ROOT / "data" / "processed" / "firesense" / "inventory" / "firesense_eval_manifest.csv"
)
DEFAULT_OUTPUT_DIR = REPO_ROOT / "data" / "processed" / "firesense" / "frames"

SCHEMA_VERSION = "1.0"
MANIFEST_CSV_NAME = "firesense_frames_manifest.csv"
MANIFEST_JSON_NAME = "firesense_frames_manifest.json"
SUMMARY_JSON_NAME = "firesense_frames_summary.json"
CONFIG_JSON_NAME = "extraction_config.json"

FRAME_MANIFEST_FIELDS = [
    "schema_version",
    "frame_id",
    "video_id",
    "source_filename",
    "source_video_path",
    "category",
    "video_label",
    "label_polarity",
    "is_positive",
    "annotation_level",
    "frame_label_available",
    "source_frame_index",
    "requested_timestamp_s",
    "timestamp_s",
    "timestamp_source",
    "extracted_frame_path",
    "width",
    "height",
    "resolution",
    "jpeg_quality",
    "file_size_bytes",
    "sha256",
    "decoder_backend",
    "extraction_status",
    "error_message",
    "params_hash",
]


def _import_cv2() -> Any:
    try:
        import cv2  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "OpenCV (cv2) is required to encode extracted frames as JPEG. "
            "Install with: pip install 'opencv-python-headless>=4.10,<5'"
        ) from exc
    return cv2


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(4 * 1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def _round_half_up(value: float) -> int:
    return int(math.floor(value + 0.5))


def compute_sample_schedule(
    *,
    fps: float,
    frame_count: int,
    interval_s: float,
    max_frames_per_video: int | None = None,
) -> list[tuple[int, float]]:
    """Return deterministic ``[(source_frame_index, requested_timestamp_s), ...]``.

    Rules:
    - Always targets ``t_k = k * interval_s`` for ``k = 0, 1, 2, ...``.
    - Converts each target time to ``floor(t_k * fps + 0.5)`` for stability
      across fractional FPS values (e.g., ``29.97``, ``24.055``, ``19.685``).
    - Guarantees short videos (``duration < interval_s``) still select frame ``0``.
    - Deduplicates if a tiny interval maps multiple ``k`` to the same frame index.
    - Applies ``max_frames_per_video`` chronologically.
    """
    if not math.isfinite(fps) or fps <= 0.0:
        raise ValueError(f"fps must be finite and > 0, got {fps!r}")
    if frame_count <= 0:
        return []
    if not math.isfinite(interval_s) or interval_s <= 0.0:
        raise ValueError(f"interval_s must be finite and > 0, got {interval_s!r}")
    if max_frames_per_video is not None and max_frames_per_video < 1:
        raise ValueError(f"max_frames_per_video must be >= 1, got {max_frames_per_video!r}")

    schedule: list[tuple[int, float]] = []
    seen_indices: set[int] = set()
    k = 0
    while True:
        req_t = k * interval_s
        src_idx = _round_half_up(req_t * fps)
        if src_idx >= frame_count:
            break
        if src_idx not in seen_indices:
            seen_indices.add(src_idx)
            schedule.append((src_idx, round(req_t, 3)))
            if max_frames_per_video is not None and len(schedule) >= max_frames_per_video:
                break
        k += 1
    return schedule


def build_params_hash(config: dict[str, Any]) -> str:
    """Compute a deterministic short SHA-256 fingerprint for extraction settings."""
    canonical = json.dumps(config, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return _sha256_bytes(canonical)[:16]


def compute_frame_set_sha256(records: list[dict[str, Any]]) -> str:
    """Compute deterministic digest over sorted (frame_id, sha256) pairs of ok frames."""
    pairs = sorted(
        (str(r["frame_id"]), str(r["sha256"] or ""))
        for r in records
        if r.get("extraction_status") == "ok"
    )
    payload = "\n".join(f"{fid}:{digest}" for fid, digest in pairs).encode("utf-8")
    return _sha256_bytes(payload)


def _polarity_subdir(polarity: str) -> str:
    low = polarity.strip().lower()
    if low == "positive":
        return "pos"
    if low == "negative":
        return "neg"
    return "unknown"


def format_rel_path(path: Path, repo_root: Path) -> str:
    resolved = path.resolve()
    try:
        return resolved.relative_to(repo_root.resolve()).as_posix()
    except ValueError:
        return resolved.as_posix()


def load_inventory_manifest(manifest_path: Path) -> list[dict[str, str]]:
    """Load the canonical C1 CSV inventory manifest."""
    if not manifest_path.exists():
        raise FileNotFoundError(f"Canonical C1 manifest not found: {manifest_path}")
    with manifest_path.open("r", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        raise ValueError(f"Inventory manifest is empty: {manifest_path}")
    required = {
        "video_id",
        "filename",
        "category",
        "video_label",
        "label_polarity",
        "is_positive",
        "fps",
        "frame_count",
        "processing_status",
        "readable",
    }
    missing = required - set(rows[0].keys())
    if missing:
        raise ValueError(f"Inventory manifest missing required columns: {sorted(missing)}")
    return rows


def _resolve_video_path(row: dict[str, str], root_dir: Path) -> Path:
    raw = row.get("video_path") or row.get("relative_path") or ""
    vpath = Path(raw)
    return vpath if vpath.is_absolute() else (root_dir / vpath)


def _encode_jpeg(cv2_mod: Any, frame_bgr: np.ndarray, jpeg_quality: int) -> bytes:
    ok, buf = cv2_mod.imencode(
        ".jpg",
        frame_bgr,
        [int(cv2_mod.IMWRITE_JPEG_QUALITY), int(jpeg_quality)],
    )
    if not ok:
        raise RuntimeError("OpenCV failed to JPEG-encode extracted frame.")
    return buf.tobytes()


def timestamp_tolerance_s(fps: float) -> float:
    """Allow one frame of rounding error, with a 50 ms minimum."""
    return max(1.0 / fps, 0.05)


def _resolve_frame_timestamp(
    reader: Any,
    *,
    src_idx: int,
    fps: float,
    duration_s: float,
    last_decoder_ms: float | None,
) -> tuple[float, str, float | None]:
    """Return (timestamp_s, timestamp_source, updated_last_decoder_ms)."""
    calc_s = src_idx / fps
    pos_ms = reader.get_position_msec() if hasattr(reader, "get_position_msec") else None
    if pos_ms is not None and math.isfinite(pos_ms) and pos_ms >= 0.0:
        valid_monotonic = (
            (src_idx == 0 and pos_ms == 0.0)
            or (src_idx > 0 and pos_ms > 0.0 and (last_decoder_ms is None or pos_ms > last_decoder_ms))
        )
        if valid_monotonic and pos_ms / 1000 <= duration_s + timestamp_tolerance_s(fps):
            return round(pos_ms / 1000.0, 3), "decoder_provided", pos_ms
    return round(calc_s, 3), "calculated_from_fps", last_decoder_ms


def _clean_previous_outputs(output_dir: Path) -> int:
    """Safely remove only previously manifested frame files and empty category subdirs."""
    removed = 0
    prev_manifest = output_dir / MANIFEST_JSON_NAME
    if prev_manifest.exists():
        try:
            prev_records = json.loads(prev_manifest.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            prev_records = []
        if isinstance(prev_records, list):
            for rec in prev_records:
                rel = rec.get("extracted_frame_path")
                if not rel:
                    continue
                candidate = Path(rel)
                if not candidate.is_absolute():
                    candidate = REPO_ROOT / candidate
                try:
                    resolved = candidate.resolve()
                    out_resolved = output_dir.resolve()
                    if resolved.is_relative_to(out_resolved) and resolved.is_file():
                        resolved.unlink()
                        removed += 1
                except OSError as exc:
                    logger.warning("Could not remove stale frame %s: %s", candidate, exc)

    # Also remove any stray JPEGs inside category dirs created by this extractor.
    for cat in ("fire", "smoke"):
        cat_dir = output_dir / cat
        if not cat_dir.exists():
            continue
        for jpg in sorted(cat_dir.rglob("*.jpg"), reverse=True):
            try:
                jpg.unlink()
                removed += 1
            except OSError as exc:
                logger.warning("Could not remove stale JPEG %s: %s", jpg, exc)
        # Prune empty directories bottom-up.
        for d in sorted((p for p in cat_dir.rglob("*") if p.is_dir()), reverse=True):
            try:
                d.rmdir()
            except OSError:
                pass
        try:
            cat_dir.rmdir()
        except OSError:
            pass

    for fname in (MANIFEST_CSV_NAME, MANIFEST_JSON_NAME, SUMMARY_JSON_NAME, CONFIG_JSON_NAME):
        fpath = output_dir / fname
        if fpath.exists():
            try:
                fpath.unlink()
            except OSError as exc:
                logger.warning("Could not remove stale report %s: %s", fpath, exc)

    logger.info("Cleaned %d stale frame file(s) from %s", removed, output_dir)
    return removed


def _check_existing_config(
    output_dir: Path,
    params_hash: str,
    *,
    clean: bool,
    force: bool,
) -> bool:
    """Ensure reruns never silently mix stale frames from different extraction configs.

    Returns True if output directory was cleaned.
    """
    cfg_path = output_dir / CONFIG_JSON_NAME
    if clean:
        _clean_previous_outputs(output_dir)
        return True

    if cfg_path.exists():
        try:
            prev_cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise RuntimeError(
                f"Corrupt extraction config '{cfg_path}'. Re-run with --clean to rebuild cleanly."
            ) from exc
        prev_hash = prev_cfg.get("params_hash")
        if prev_hash and prev_hash != params_hash:
            raise RuntimeError(
                f"Output directory '{output_dir}' already contains frames extracted with different "
                f"settings (existing params_hash={prev_hash}, requested={params_hash}). "
                "Re-run with --clean to remove stale outputs or choose a different --output-dir."
            )
    elif output_dir.exists() and any(
        (output_dir / sub).exists() and any((output_dir / sub).rglob("*.jpg"))
        for sub in ("fire", "smoke")
    ):
        if not force:
            raise RuntimeError(
                f"Output directory '{output_dir}' already contains extracted JPEGs without "
                f"'{CONFIG_JSON_NAME}'. Re-run with --clean (or choose a new --output-dir)."
            )
    return False


def _extract_single_video(
    row: dict[str, str],
    *,
    root_dir: Path,
    output_dir: Path,
    interval_s: float,
    max_frames_per_video: int | None,
    remaining_total_budget: int | None,
    jpeg_quality: int,
    backend_name: str,
    allow_dib_fallback: bool,
    cv2_mod: Any,
    params_hash: str,
    force: bool,
) -> tuple[list[dict[str, Any]], int, str | None]:
    """Extract scheduled frames sequentially from one video using shared video_reader."""
    video_id = row["video_id"]
    source_filename = row["filename"]
    source_video_path = row.get("video_path") or row.get("relative_path") or ""
    category = row["category"]
    video_label = row["video_label"]
    polarity = row["label_polarity"]
    is_positive = str(row["is_positive"]).strip().lower() == "true"

    vpath = _resolve_video_path(row, root_dir)
    if not vpath.exists():
        return [], 0, f"Source video file not found: {vpath}"

    manifest_fps = float(row["fps"]) if row.get("fps") else 0.0
    manifest_frame_count = int(row["frame_count"]) if row.get("frame_count") else 0
    if manifest_fps <= 0 or manifest_frame_count <= 0:
        return [], 0, f"Invalid FPS/frame_count in manifest for {video_id}."

    effective_per_video_limit = max_frames_per_video
    if remaining_total_budget is not None:
        if remaining_total_budget <= 0:
            return [], 0, None
        effective_per_video_limit = (
            remaining_total_budget
            if effective_per_video_limit is None
            else min(effective_per_video_limit, remaining_total_budget)
        )

    schedule = compute_sample_schedule(
        fps=manifest_fps,
        frame_count=manifest_frame_count,
        interval_s=interval_s,
        max_frames_per_video=effective_per_video_limit,
    )
    if not schedule:
        return [], 0, None

    target_by_idx = dict(schedule)
    max_needed_idx = schedule[-1][0]
    video_out_dir = output_dir / category / _polarity_subdir(polarity) / video_id

    reader = None
    records: list[dict[str, Any]] = []
    skipped_existing = 0
    last_decoder_ms: float | None = None

    try:
        reader = open_video_reader(
            vpath,
            cv2_mod=cv2_mod,
            backend_name=backend_name,
            allow_dib_fallback=allow_dib_fallback,
        )
        if not reader.isOpened():
            return [], 0, f"Failed to open video stream: {vpath}"

        fps = reader.fps if (reader.fps is not None and reader.fps > 0) else manifest_fps
        frame_idx = 0

        while frame_idx <= max_needed_idx:
            try:
                ok, frame_bgr = reader.read()
            except Exception as read_exc:  # noqa: BLE001
                riff = inspect_avi_riff_info(vpath) if allow_dib_fallback and vpath.suffix.lower() == ".avi" else None
                if (
                    not isinstance(reader, UncompressedAviReader)
                    and riff is not None
                    and riff.is_uncompressed_bgr24
                ):
                    logger.warning(
                        "Primary decoder failed mid-stream for %s (%s); restarting with avi_bi_rgb_fallback.",
                        video_id,
                        read_exc,
                    )
                    reader.release()
                    reader = UncompressedAviReader(vpath, info=riff)
                    if not reader.isOpened():
                        return records, skipped_existing, f"Fallback decoder failed to open {video_id}."
                    # Replay sequentially from frame 0 to preserve exact determinism.
                    records = []
                    skipped_existing = 0
                    last_decoder_ms = None
                    frame_idx = 0
                    fps = reader.fps if (reader.fps is not None and reader.fps > 0) else manifest_fps
                    continue
                raise

            if not ok or frame_bgr is None or getattr(frame_bgr, "size", 0) == 0:
                if frame_idx < max_needed_idx:
                    logger.warning(
                        "Stream ended early for %s at frame %d (expected through %d).",
                        video_id,
                        frame_idx,
                        max_needed_idx,
                    )
                break

            if frame_idx in target_by_idx:
                req_t = target_by_idx[frame_idx]
                actual_t, ts_source, last_decoder_ms = _resolve_frame_timestamp(
                    reader,
                    src_idx=frame_idx,
                    fps=fps,
                    duration_s=float(row.get("duration_s") or manifest_frame_count / manifest_fps),
                    last_decoder_ms=last_decoder_ms,
                )
                calc_ms = int(round((frame_idx / fps) * 1000.0))
                frame_id = f"{video_id}__f{frame_idx:06d}"
                frame_filename = f"{frame_id}__t{calc_ms:06d}ms.jpg"
                frame_path = video_out_dir / frame_filename
                rel_frame_path = format_rel_path(frame_path, REPO_ROOT)

                height, width = int(frame_bgr.shape[0]), int(frame_bgr.shape[1])

                if frame_path.exists() and frame_path.stat().st_size > 0 and not force:
                    jpg_bytes = frame_path.read_bytes()
                    skipped_existing += 1
                else:
                    video_out_dir.mkdir(parents=True, exist_ok=True)
                    jpg_bytes = _encode_jpeg(cv2_mod, frame_bgr, jpeg_quality)
                    frame_path.write_bytes(jpg_bytes)

                records.append(
                    {
                        "schema_version": SCHEMA_VERSION,
                        "frame_id": frame_id,
                        "video_id": video_id,
                        "source_filename": source_filename,
                        "source_video_path": source_video_path,
                        "category": category,
                        "video_label": video_label,
                        "label_polarity": polarity,
                        "is_positive": is_positive,
                        "annotation_level": "video_level_only",
                        "frame_label_available": False,
                        "source_frame_index": frame_idx,
                        "requested_timestamp_s": req_t,
                        "timestamp_s": actual_t,
                        "timestamp_source": ts_source,
                        "extracted_frame_path": rel_frame_path,
                        "width": width,
                        "height": height,
                        "resolution": f"{width}x{height}",
                        "jpeg_quality": jpeg_quality,
                        "file_size_bytes": len(jpg_bytes),
                        "sha256": _sha256_bytes(jpg_bytes),
                        "decoder_backend": reader.backend_name,
                        "extraction_status": "ok",
                        "error_message": None,
                        "params_hash": params_hash,
                    }
                )
            frame_idx += 1

        if len(records) < len(schedule):
            missing = len(schedule) - len(records)
            return records, skipped_existing, f"Decoded {len(records)}/{len(schedule)} scheduled frames ({missing} missing)."
        return records, skipped_existing, None
    except Exception as exc:  # noqa: BLE001
        logger.exception("Frame extraction failed for %s", video_id)
        return records, skipped_existing, f"Extraction exception: {exc}"
    finally:
        if reader is not None:
            reader.release()


def run_extraction(
    *,
    manifest_path: Path,
    root_dir: Path,
    output_dir: Path,
    interval_s: float = 2.0,
    max_frames_per_video: int | None = None,
    max_total_frames: int | None = None,
    jpeg_quality: int = 95,
    backend_name: str = "auto",
    allow_dib_fallback: bool = True,
    video_ids: list[str] | None = None,
    dry_run: bool = False,
    clean: bool = False,
    force: bool = False,
    cv2_mod: Any | None = None,
) -> dict[str, Any]:
    """Run dry-run estimation or reproducible JPEG frame extraction."""
    if interval_s <= 0 or not math.isfinite(interval_s):
        raise ValueError(f"interval_s must be finite and > 0, got {interval_s!r}")
    if max_frames_per_video is not None and max_frames_per_video < 1:
        raise ValueError(f"max_frames_per_video must be >= 1, got {max_frames_per_video!r}")
    if max_total_frames is not None and max_total_frames < 1:
        raise ValueError(f"max_total_frames must be >= 1, got {max_total_frames!r}")
    if not (1 <= jpeg_quality <= 100):
        raise ValueError(f"jpeg_quality must be in [1, 100], got {jpeg_quality!r}")

    all_rows = load_inventory_manifest(manifest_path)
    if video_ids:
        requested_set = set(video_ids)
        rows = [r for r in all_rows if r["video_id"] in requested_set]
        missing_ids = sorted(requested_set - {r["video_id"] for r in rows})
        if missing_ids:
            raise ValueError(f"Requested video_id(s) not found in manifest: {missing_ids}")
    else:
        rows = all_rows

    manifest_sha256 = sha256_file(manifest_path)
    config = {
        "schema_version": SCHEMA_VERSION,
        "manifest_sha256": manifest_sha256,
        "interval_s": float(interval_s),
        "max_frames_per_video": max_frames_per_video,
        "max_total_frames": max_total_frames,
        "jpeg_quality": int(jpeg_quality),
        "backend_name": backend_name,
        "allow_dib_fallback": bool(allow_dib_fallback),
        "video_ids": sorted(video_ids) if video_ids else None,
    }
    params_hash = build_params_hash(config)
    config["params_hash"] = params_hash

    if dry_run:
        est_total = 0
        est_per_label: Counter[str] = Counter()
        est_per_category: Counter[str] = Counter()
        short_videos: list[str] = []
        skipped_unreadable: list[str] = []
        capped_by_total = 0
        videos_planned = 0

        for row in rows:
            if row["processing_status"].strip().lower() != "ok" or row["readable"].strip().lower() != "true":
                skipped_unreadable.append(row["video_id"])
                continue
            fps = float(row["fps"]) if row.get("fps") else 0.0
            fcount = int(row["frame_count"]) if row.get("frame_count") else 0
            if fps <= 0 or fcount <= 0:
                skipped_unreadable.append(row["video_id"])
                continue
            if (fcount / fps) < interval_s:
                short_videos.append(row["video_id"])
            remaining = None if max_total_frames is None else max(0, max_total_frames - est_total)
            if remaining == 0:
                capped_by_total += 1
                continue
            eff_limit = (
                remaining
                if max_frames_per_video is None
                else (
                    max_frames_per_video
                    if remaining is None
                    else min(max_frames_per_video, remaining)
                )
            )
            sched = compute_sample_schedule(
                fps=fps,
                frame_count=fcount,
                interval_s=interval_s,
                max_frames_per_video=eff_limit,
            )
            n = len(sched)
            est_total += n
            est_per_label[row["video_label"]] += n
            est_per_category[row["category"]] += n
            videos_planned += 1

        summary = {
            "schema_version": SCHEMA_VERSION,
            "dry_run": True,
            "generated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "manifest_path": format_rel_path(manifest_path, REPO_ROOT),
            "output_dir": format_rel_path(output_dir, REPO_ROOT),
            "annotation_level": "video_level_only",
            "params": config,
            "params_hash": params_hash,
            "videos_in_manifest": len(rows),
            "videos_planned": videos_planned,
            "videos_skipped_unreadable": skipped_unreadable,
            "videos_capped_by_total_limit": capped_by_total,
            "short_videos_below_interval": short_videos,
            "estimated_total_frames": est_total,
            "estimated_frames_per_category": dict(sorted(est_per_category.items())),
            "estimated_frames_per_label": dict(sorted(est_per_label.items())),
        }
        logger.info(
            "Dry run complete: videos=%d estimated_frames=%d per_label=%s",
            videos_planned,
            est_total,
            summary["estimated_frames_per_label"],
        )
        return summary

    _check_existing_config(output_dir, params_hash, clean=clean, force=force)
    output_dir.mkdir(parents=True, exist_ok=True)
    cv2 = cv2_mod if cv2_mod is not None else _import_cv2()

    all_records: list[dict[str, Any]] = []
    failed_videos: list[dict[str, str]] = []
    skipped_unreadable_videos: list[str] = []
    succeeded_videos = 0
    total_skipped_existing = 0

    for row in rows:
        vid = row["video_id"]
        if row["processing_status"].strip().lower() != "ok" or row["readable"].strip().lower() != "true":
            logger.warning("Skipping unreadable video %s (status=%s)", vid, row["processing_status"])
            skipped_unreadable_videos.append(vid)
            continue

        remaining = None if max_total_frames is None else max(0, max_total_frames - len(all_records))
        if remaining == 0:
            logger.info("Reached max_total_frames=%d; stopping extraction cleanly.", max_total_frames)
            break

        recs, skipped_existing, err = _extract_single_video(
            row,
            root_dir=root_dir,
            output_dir=output_dir,
            interval_s=interval_s,
            max_frames_per_video=max_frames_per_video,
            remaining_total_budget=remaining,
            jpeg_quality=jpeg_quality,
            backend_name=backend_name,
            allow_dib_fallback=allow_dib_fallback,
            cv2_mod=cv2,
            params_hash=params_hash,
            force=force,
        )
        all_records.extend(recs)
        total_skipped_existing += skipped_existing

        if err is not None:
            logger.error("Video %s completed with error: %s", vid, err)
            failed_videos.append({"video_id": vid, "error": err})
        else:
            succeeded_videos += 1
            logger.debug("Extracted %d frame(s) from %s (skipped_existing=%d)", len(recs), vid, skipped_existing)

    # Write deterministic CSV, JSON, config, and summary reports.
    manifest_csv = output_dir / MANIFEST_CSV_NAME
    manifest_json = output_dir / MANIFEST_JSON_NAME
    summary_json = output_dir / SUMMARY_JSON_NAME
    config_json = output_dir / CONFIG_JSON_NAME

    with manifest_csv.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=FRAME_MANIFEST_FIELDS)
        writer.writeheader()
        for rec in all_records:
            writer.writerow({k: rec.get(k) for k in FRAME_MANIFEST_FIELDS})

    manifest_json.write_text(json.dumps(all_records, indent=2), encoding="utf-8")
    config_json.write_text(json.dumps(config, indent=2), encoding="utf-8")

    frames_per_category = Counter(r["category"] for r in all_records)
    frames_per_label = Counter(r["video_label"] for r in all_records)
    backend_counts = Counter(r["decoder_backend"] for r in all_records)
    timestamp_source_counts = Counter(r["timestamp_source"] for r in all_records)
    total_bytes = sum(int(r["file_size_bytes"] or 0) for r in all_records)

    summary = {
        "schema_version": SCHEMA_VERSION,
        "dry_run": False,
        "generated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "manifest_path": format_rel_path(manifest_path, REPO_ROOT),
        "output_dir": format_rel_path(output_dir, REPO_ROOT),
        "frames_manifest_csv": format_rel_path(manifest_csv, REPO_ROOT),
        "frames_manifest_json": format_rel_path(manifest_json, REPO_ROOT),
        "annotation_level": "video_level_only",
        "frame_label_available": False,
        "opencv_version": getattr(cv2, "__version__", None),
        "params": config,
        "params_hash": params_hash,
        "frame_set_sha256": compute_frame_set_sha256(all_records),
        "videos_in_scope": len(rows),
        "videos_succeeded": succeeded_videos,
        "videos_failed": len(failed_videos),
        "videos_skipped_unreadable": skipped_unreadable_videos,
        "failed_videos": failed_videos,
        "total_extracted_frames": len(all_records),
        "frames_reused_existing": total_skipped_existing,
        "frames_written_new": len(all_records) - total_skipped_existing,
        "total_storage_bytes": total_bytes,
        "total_storage_mb": round(total_bytes / (1024 * 1024), 2),
        "frames_per_category": dict(sorted(frames_per_category.items())),
        "frames_per_label": dict(sorted(frames_per_label.items())),
        "decoder_backend_counts": dict(sorted(backend_counts.items())),
        "timestamp_source_counts": dict(sorted(timestamp_source_counts.items())),
    }
    summary_json.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    logger.info(
        "Extraction complete: videos_ok=%d failed=%d total_frames=%d reused=%d size_mb=%.2f frame_set_sha256=%s",
        succeeded_videos,
        len(failed_videos),
        len(all_records),
        total_skipped_existing,
        summary["total_storage_mb"],
        summary["frame_set_sha256"][:16],
    )
    return summary


def _configure_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format="%(asctime)sZ | level=%(levelname)s | logger=%(name)s | msg=%(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Reproducibly extract JPEG frames from FIRESENSE videos using the canonical C1 manifest."
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        default=Path(os.environ.get("FIRESENSE_MANIFEST_PATH", str(DEFAULT_MANIFEST))),
        help="Path to canonical C1 firesense_eval_manifest.csv.",
    )
    parser.add_argument(
        "--root-dir",
        type=Path,
        default=REPO_ROOT,
        help="Base directory for resolving relative video paths in manifest (default: repo root).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path(os.environ.get("FIRESENSE_FRAMES_OUT_DIR", str(DEFAULT_OUTPUT_DIR))),
        help="Output directory for extracted frames and manifests (default: data/processed/firesense/frames).",
    )
    parser.add_argument(
        "--interval-s",
        type=float,
        default=2.0,
        help="Sampling interval in seconds between extracted frames (default: 2.0).",
    )
    parser.add_argument(
        "--max-frames-per-video",
        type=int,
        default=None,
        help="Optional maximum number of frames to extract per video.",
    )
    parser.add_argument(
        "--max-total-frames",
        type=int,
        default=None,
        help="Optional global cap on total extracted frames across all videos.",
    )
    parser.add_argument(
        "--jpeg-quality",
        type=int,
        default=95,
        help="JPEG encoding quality [1..100] (default: 95).",
    )
    parser.add_argument(
        "--backend",
        default="auto",
        choices=("auto", "default", "ffmpeg", "msmf", "dshow"),
        help="OpenCV backend preference (default: auto).",
    )
    parser.add_argument(
        "--no-dib-fallback",
        action="store_true",
        help="Disable the pure-Python BI_RGB/DIB uncompressed AVI fallback reader.",
    )
    parser.add_argument(
        "--video-id",
        dest="video_ids",
        action="append",
        default=None,
        help="Restrict extraction to specific video_id(s) (repeatable).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Estimate frame counts without decoding videos or writing output files.",
    )
    parser.add_argument(
        "--clean",
        action="store_true",
        help="Remove previously extracted frames and manifests from --output-dir before extracting.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-encode frames even when identical-settings output JPEGs already exist.",
    )
    parser.add_argument(
        "--log-level",
        default="INFO",
        choices=("DEBUG", "INFO", "WARNING", "ERROR"),
        help="Logging verbosity (default: INFO).",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    _configure_logging(args.log_level)

    summary = run_extraction(
        manifest_path=args.manifest.resolve(),
        root_dir=args.root_dir.resolve(),
        output_dir=args.output_dir.resolve(),
        interval_s=args.interval_s,
        max_frames_per_video=args.max_frames_per_video,
        max_total_frames=args.max_total_frames,
        jpeg_quality=args.jpeg_quality,
        backend_name=args.backend,
        allow_dib_fallback=not args.no_dib_fallback,
        video_ids=args.video_ids,
        dry_run=args.dry_run,
        clean=args.clean,
        force=args.force,
    )
    print(json.dumps(summary, indent=2))
    return 0 if summary.get("videos_failed", 0) == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
