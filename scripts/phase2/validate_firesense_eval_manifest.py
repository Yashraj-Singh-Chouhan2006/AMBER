"""Lightweight FIRESENSE Evaluation Manifest Validator (C3).

Reuses the canonical C1 video inventory (``firesense_eval_manifest.{csv,json}``)
and C2 extracted frame manifest (``firesense_frames_manifest.{csv,json}``,
``extraction_config.json``, ``firesense_frames_summary.json``) without
duplicating manifests or running model inference.

Validates:
- Cross-manifest referential integrity & metadata consistency via ``video_id``
- Unique ``video_id``, ``frame_id``, and file paths
- Source video existence & extracted JPEG readability/dimensions/SHA-256
- Timestamp ordering, monotonicity, valid bounds, and source tags
- CSV <-> JSON consistency for both C1 and C2
- Frame counts vs summary JSON vs actual JPEGs on disk (missing & stale files)
- Stale-manifest & config hash consistency (``manifest_sha256``, ``params_hash``, ``frame_set_sha256``)
- Path portability (repository-relative POSIX paths)
- Scientific safeguards (``video_level_only``, ``frame_label_available=False``, no boxes/mAP)
- Column & row compatibility with ``evaluate_firesense_onnx.py`` and
  ``run_t22_calibrate_and_firesense.py`` (zero model inference)

Usage (from repository root):
    python scripts/phase2/validate_firesense_eval_manifest.py
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import logging
import math
import os
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

logger = logging.getLogger("amber.firesense_eval_validator")

_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

from evaluate_firesense_onnx import resolve_manifest_row  # noqa: E402
from extract_firesense_frames import (  # noqa: E402
    CONFIG_JSON_NAME as C2_CONFIG_NAME,
    FRAME_MANIFEST_FIELDS,
    MANIFEST_CSV_NAME as C2_CSV_NAME,
    MANIFEST_JSON_NAME as C2_JSON_NAME,
    SUMMARY_JSON_NAME as C2_SUMMARY_NAME,
    build_params_hash,
    compute_frame_set_sha256,
    compute_sample_schedule,
    format_rel_path,
    load_inventory_manifest,
    sha256_file,
    timestamp_tolerance_s,
)

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_INVENTORY_DIR = REPO_ROOT / "data" / "processed" / "firesense" / "inventory"
DEFAULT_FRAMES_DIR = REPO_ROOT / "data" / "processed" / "firesense" / "frames"
DEFAULT_OUTPUT_SUMMARY = (
    REPO_ROOT / "data" / "processed" / "firesense" / "evaluation" / "firesense_eval_validation_summary.json"
)

SCHEMA_VERSION = "1.0"
C1_CSV_NAME = "firesense_eval_manifest.csv"
C1_JSON_NAME = "firesense_eval_manifest.json"
C1_SUMMARY_NAME = "firesense_inventory_summary.json"

FORBIDDEN_FRAME_FIELDS = {
    "bbox",
    "bboxes",
    "boxes",
    "bounding_box",
    "bounding_boxes",
    "frame_label",
    "frame_annotation",
    "map50",
    "map@50",
    "map@50:95",
    "map50_95",
    "fire_present",
    "smoke_present",
}

VALID_TIMESTAMP_SOURCES = {"decoder_provided", "calculated_from_fps"}
SCIENTIFIC_DISCLAIMER = (
    "FIRESENSE provides video-level labels only (CC BY 4.0, DOI 10.5281/zenodo.836749). "
    "Frames extracted from positive videos are NOT individually annotated positive frames, "
    "no bounding boxes exist, and object-detection mAP must NOT be computed."
)


def _is_portable_relative_posix(path_str: str) -> bool:
    if not path_str or ".." in path_str.split("/") or ":" in path_str:
        return False
    if "\\" in path_str:
        return False
    if path_str.startswith("/"):
        return False
    return True


def _normalize_scalar(value: Any) -> str:
    """Normalize CSV string and JSON typed scalars into a comparable representation."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "True" if value else "False"
    if isinstance(value, float):
        if math.isfinite(value) and value.is_integer():
            return str(int(value))
        return repr(value)
    text = str(value).strip()
    try:
        num = float(text)
        if math.isfinite(num) and num.is_integer() and "." in text:
            return str(int(num))
    except ValueError:
        pass
    return text


def _compare_csv_and_json(
    csv_rows: list[dict[str, str]],
    json_rows: list[dict[str, Any]],
    *,
    label: str,
) -> list[str]:
    issues: list[str] = []
    if len(csv_rows) != len(json_rows):
        issues.append(f"{label} CSV/JSON row count mismatch: csv={len(csv_rows)} json={len(json_rows)}")
        return issues

    for idx, (c_row, j_row) in enumerate(zip(csv_rows, json_rows)):
        c_keys = set(c_row.keys())
        j_keys = set(j_row.keys())
        if c_keys != j_keys:
            issues.append(
                f"{label} CSV/JSON column mismatch at row {idx}: "
                f"only_csv={sorted(c_keys - j_keys)} only_json={sorted(j_keys - c_keys)}"
            )
            break
        for key in sorted(c_keys):
            cv = _normalize_scalar(c_row.get(key))
            jv = _normalize_scalar(j_row.get(key))
            if cv != jv:
                issues.append(f"{label} CSV/JSON value mismatch at row {idx} field '{key}': csv={cv!r} json={jv!r}")
                if len(issues) >= 10:
                    return issues
    return issues


def _parse_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    return str(value).strip().lower() == "true"


def _check_eval_script_compatibility(
    c1_rows: list[dict[str, str]],
    *,
    root_dir: Path,
    raw_firesense_dir: Path,
) -> dict[str, Any]:
    """Verify C1 manifest schema & rows match existing FIRESENSE eval scripts (no inference)."""
    eval_onnx_required = {
        "video_id",
        "video_path",
        "target_class",
        "label_polarity",
        "processing_status",
        "readable",
    }
    t22_required = {"video_id", "relative_path", "category", "is_positive"}
    keys = set(c1_rows[0].keys()) if c1_rows else set()

    onnx_missing_cols = sorted(eval_onnx_required - keys)
    t22_missing_cols = sorted(t22_required - keys)

    onnx_issues: list[str] = []
    t22_issues: list[str] = []

    for row in c1_rows:
        vid = row.get("video_id", "<missing>")
        # evaluate_firesense_onnx.py semantics
        vp, positive, tcls = resolve_manifest_row(row, root_dir)
        if not vp.is_file():
            onnx_issues.append(f"{vid}: video_path missing ({vp})")
        if tcls != row.get("category") or positive != (row.get("label_polarity") == "positive"):
            onnx_issues.append(f"{vid}: conflicting category or polarity")
        if row.get("video_label") != f"{tcls}_{row.get('label_polarity')}":
            onnx_issues.append(f"{vid}: inconsistent video_label")
        if tcls not in ("fire", "smoke"):
            onnx_issues.append(f"{vid}: invalid target_class {tcls!r}")
        pol = str(row.get("label_polarity", "")).strip().lower()
        if pol not in ("positive", "negative"):
            onnx_issues.append(f"{vid}: invalid label_polarity {pol!r}")

        # run_t22_calibrate_and_firesense.py semantics (expects exact "True"/"False" & category)
        rel = row.get("relative_path", "")
        if (raw_firesense_dir / rel).resolve() != vp.resolve() or not vp.is_file():
            t22_issues.append(f"{vid}: raw_firesense_dir/relative_path missing ({rel})")
        if row.get("is_positive") not in ("True", "False"):
            t22_issues.append(f"{vid}: is_positive must be exact 'True'/'False', got {row.get('is_positive')!r}")
        if row.get("category") not in ("fire", "smoke"):
            t22_issues.append(f"{vid}: invalid category {row.get('category')!r}")

    return {
        "evaluate_firesense_onnx": {
            "compatible": not onnx_missing_cols and not onnx_issues,
            "missing_columns": onnx_missing_cols,
            "rows_checked": len(c1_rows),
            "issues": onnx_issues[:20],
        },
        "run_t22_calibrate_and_firesense": {
            "compatible": not t22_missing_cols and not t22_issues,
            "missing_columns": t22_missing_cols,
            "rows_checked": len(c1_rows),
            "issues": t22_issues[:20],
        },
        "scope": "manifest_schema_and_row_paths",
        "runtime_verified": False,
        "inference_executed": False,
    }


def validate_firesense_manifests(
    *,
    inventory_dir: Path,
    frames_dir: Path,
    root_dir: Path = REPO_ROOT,
    verify_image_decode: bool = True,
    verify_frame_hashes: bool = True,
    verify_video_hashes: bool = False,
    output_summary_path: Path | None = None,
) -> dict[str, Any]:
    """Validate C1 inventory and C2 frame manifests together and optionally write summary JSON."""
    try:
        summary = _validate(inventory_dir, frames_dir, root_dir, verify_image_decode,
                            verify_frame_hashes, verify_video_hashes)
    except (ValueError, KeyError, TypeError, OSError, csv.Error, OverflowError) as exc:
        summary = {
            "schema_version": SCHEMA_VERSION,
            "status": "failed",
            "generated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "scientific_disclaimer": SCIENTIFIC_DISCLAIMER,
            "errors": [f"Invalid manifest input: {exc}"],
            "warnings": [],
            "checks": {"manifest_inputs_valid": False},
        }
    if output_summary_path is not None:
        output_summary_path.parent.mkdir(parents=True, exist_ok=True)
        output_summary_path.write_text(json.dumps(summary, indent=2, allow_nan=False), encoding="utf-8")
    return summary


def _validate(
    inventory_dir: Path, frames_dir: Path, root_dir: Path, verify_image_decode: bool,
    verify_frame_hashes: bool, verify_video_hashes: bool,
) -> dict[str, Any]:
    errors: list[str] = []
    warnings = ["T2.2 uses machine-specific paths. Runtime and inference were not tested."]
    checks: dict[str, bool] = {}

    c1_csv = inventory_dir / C1_CSV_NAME
    c1_json = inventory_dir / C1_JSON_NAME
    c1_sum = inventory_dir / C1_SUMMARY_NAME
    c2_csv = frames_dir / C2_CSV_NAME
    c2_json = frames_dir / C2_JSON_NAME
    c2_sum = frames_dir / C2_SUMMARY_NAME
    c2_cfg = frames_dir / C2_CONFIG_NAME

    required_files = {
        "c1_csv": c1_csv,
        "c1_json": c1_json,
        "c2_csv": c2_csv,
        "c2_json": c2_json,
        "c2_summary": c2_sum,
        "c2_config": c2_cfg,
    }
    missing_artifacts = [name for name, p in required_files.items() if not p.exists()]
    if missing_artifacts:
        errors.append(f"Missing required manifest artifact(s): {missing_artifacts}")
        summary = {
            "schema_version": SCHEMA_VERSION,
            "status": "failed",
            "generated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
            "scientific_disclaimer": SCIENTIFIC_DISCLAIMER,
            "errors": errors,
            "warnings": warnings,
            "checks": {"required_artifacts_present": False},
        }
        return summary
    checks["required_artifacts_present"] = True

    c1_csv_rows = load_inventory_manifest(c1_csv)
    c1_json_rows = json.loads(c1_json.read_text(encoding="utf-8"))

    with c2_csv.open("r", encoding="utf-8", newline="") as f:
        c2_csv_rows = list(csv.DictReader(f))
    c2_json_rows = json.loads(c2_json.read_text(encoding="utf-8"))

    c2_summary_data = json.loads(c2_sum.read_text(encoding="utf-8"))
    c2_config_data = json.loads(c2_cfg.read_text(encoding="utf-8"))
    c1_summary_data = json.loads(c1_sum.read_text(encoding="utf-8")) if c1_sum.exists() else None

    if not isinstance(c2_config_data, dict) or not isinstance(c2_summary_data, dict):
        raise ValueError("Expected JSON objects for extraction config and summary")
    video_fields = {
        "video_id", "filename", "video_path", "relative_path", "category", "target_class",
        "label_polarity", "is_positive", "video_label", "annotation_level", "sha256",
        "width", "height", "resolution", "fps", "frame_count", "duration_s",
        "readable", "processing_status",
    }
    for label, rows, required in (
        ("C1", c1_json_rows, video_fields),
        ("C2", c2_json_rows, set(FRAME_MANIFEST_FIELDS)),
    ):
        if not isinstance(rows, list) or not rows:
            raise ValueError(f"{label} must be a nonempty JSON array")
        for i, row in enumerate(rows):
            if not isinstance(row, dict) or not required.issubset(row):
                raise ValueError(f"{label} row {i} is missing required fields")
            if label == "C1" and any(
                row[key] is not None and not math.isfinite(float(row[key])) for key in ("fps", "duration_s")
            ):
                raise ValueError(f"Non-finite FPS or duration in C1 row {i}")
            if not row["video_id"] or (label == "C2" and not row["frame_id"]):
                raise ValueError(f"{label} row {i} has an empty identifier")
            if not re.fullmatch(r"[0-9a-f]{64}", str(row["sha256"])):
                errors.append(f"{label} row {i} has an invalid SHA-256")
            if label == "C2" and not all(math.isfinite(float(row[k])) for k in
                                         ("timestamp_s", "requested_timestamp_s")):
                raise ValueError(f"Non-finite timestamp for {row['frame_id']}")
    checks["valid_sha256_fields"] = not errors

    # 1. CSV <-> JSON consistency
    c1_sync_issues = _compare_csv_and_json(c1_csv_rows, c1_json_rows, label="C1")
    c2_sync_issues = _compare_csv_and_json(c2_csv_rows, c2_json_rows, label="C2")
    errors.extend(c1_sync_issues)
    errors.extend(c2_sync_issues)
    checks["c1_csv_json_consistent"] = not c1_sync_issues
    checks["c2_csv_json_consistent"] = not c2_sync_issues

    # 2. Config & hash freshness (staleness detection)
    live_c1_csv_sha256 = sha256_file(c1_csv)
    live_c1_json_sha256 = sha256_file(c1_json)
    live_c2_csv_sha256 = sha256_file(c2_csv)
    live_c2_json_sha256 = sha256_file(c2_json)
    recomputed_frame_set_sha256 = compute_frame_set_sha256(c2_json_rows)

    cfg_without_hash = {k: v for k, v in c2_config_data.items() if k != "params_hash"}
    recomputed_params_hash = build_params_hash(cfg_without_hash)
    stored_cfg_params_hash = c2_config_data.get("params_hash")
    stored_sum_params_hash = c2_summary_data.get("params_hash")
    stored_cfg_manifest_sha = c2_config_data.get("manifest_sha256")
    if not isinstance(c2_summary_data.get("params"), dict):
        raise ValueError("Missing or invalid summary params")
    stored_sum_manifest_sha = c2_summary_data["params"].get("manifest_sha256")
    stored_frame_set_sha = c2_summary_data.get("frame_set_sha256")

    hash_errors: list[str] = []
    if c2_summary_data.get("params") != c2_config_data:
        hash_errors.append("Summary extraction parameters differ from config")
    if stored_cfg_manifest_sha != live_c1_csv_sha256:
        hash_errors.append(
            f"Stale C2 config manifest_sha256={stored_cfg_manifest_sha} != live C1 CSV sha256={live_c1_csv_sha256}"
        )
    if stored_sum_manifest_sha != live_c1_csv_sha256:
        hash_errors.append(
            f"Stale C2 summary manifest_sha256={stored_sum_manifest_sha} != live C1 CSV sha256={live_c1_csv_sha256}"
        )
    if stored_cfg_params_hash != recomputed_params_hash:
        hash_errors.append(
            f"Config params_hash mismatch: stored={stored_cfg_params_hash} recomputed={recomputed_params_hash}"
        )
    if stored_sum_params_hash != stored_cfg_params_hash:
        hash_errors.append(
            f"Summary params_hash mismatch: summary={stored_sum_params_hash} config={stored_cfg_params_hash}"
        )
    if stored_frame_set_sha != recomputed_frame_set_sha256:
        hash_errors.append(
            f"frame_set_sha256 mismatch: summary={stored_frame_set_sha} recomputed={recomputed_frame_set_sha256}"
        )
    for r in c2_json_rows:
        if r.get("params_hash") != stored_cfg_params_hash:
            hash_errors.append(
                f"Frame {r.get('frame_id')} params_hash={r.get('params_hash')} != config {stored_cfg_params_hash}"
            )
            if len(hash_errors) >= 10:
                break
    errors.extend(hash_errors)
    checks["hashes_and_config_consistent"] = not hash_errors

    # 3. Duplicate IDs & paths
    c1_by_id: dict[str, dict[str, Any]] = {}
    dup_video_ids: list[str] = []
    seen_video_paths: set[str] = set()
    dup_video_paths: list[str] = []
    non_portable_video_paths: list[str] = []
    missing_source_videos: list[str] = []
    video_hash_mismatches: list[str] = []
    c1_scientific_issues: list[str] = []

    for vrow in c1_json_rows:
        vid = str(vrow.get("video_id", ""))
        if vid in c1_by_id:
            dup_video_ids.append(vid)
        else:
            c1_by_id[vid] = vrow

        vp_str = str(vrow.get("video_path", ""))
        if vp_str in seen_video_paths:
            dup_video_paths.append(vp_str)
        seen_video_paths.add(vp_str)

        if not _is_portable_relative_posix(vp_str) or not _is_portable_relative_posix(str(vrow.get("relative_path", ""))):
            non_portable_video_paths.append(f"{vid}: {vp_str}")

        vpath = Path(vp_str) if Path(vp_str).is_absolute() else (root_dir / vp_str)
        if not vpath.resolve().is_relative_to(root_dir.resolve()) or not vpath.is_file():
            missing_source_videos.append(f"{vid}: {vp_str}")
        elif verify_video_hashes and vrow.get("sha256"):
            actual_vsha = sha256_file(vpath)
            if actual_vsha != vrow["sha256"]:
                video_hash_mismatches.append(vid)

        if vrow.get("annotation_level") != "video_level_only" or FORBIDDEN_FRAME_FIELDS.intersection(k.lower() for k in vrow):
            c1_scientific_issues.append(f"{vid}: annotation_level={vrow.get('annotation_level')!r}")

    if dup_video_ids:
        errors.append(f"Duplicate video_id(s) in C1: {sorted(set(dup_video_ids))}")
    if dup_video_paths:
        errors.append(f"Duplicate video_path(s) in C1: {sorted(set(dup_video_paths))}")
    if missing_source_videos:
        errors.append(f"Missing source video file(s): {missing_source_videos[:10]}")
    if video_hash_mismatches:
        errors.append(f"Source video SHA-256 mismatch(es): {video_hash_mismatches[:10]}")
    if c1_scientific_issues:
        errors.append(f"C1 scientific safeguard violation(s): {c1_scientific_issues[:10]}")

    # C1 summary absolute-path portability note (non-blocking warning, do not alter C1)
    if isinstance(c1_summary_data, dict):
        abs_c1_sum_fields = [
            k
            for k in ("input_dir", "output_dir", "manifest_csv", "manifest_json")
            if isinstance(c1_summary_data.get(k), str) and not _is_portable_relative_posix(c1_summary_data[k])
        ]
        if abs_c1_sum_fields:
            warnings.append(
                f"C1 summary JSON contains absolute path fields ({abs_c1_sum_fields}); "
                "manifest CSV/JSON rows remain portable and repo-relative."
            )

    # 4. Frame validation, join to C1, image readability, timestamps, scientific checks
    if verify_image_decode:
        import cv2

    seen_frame_ids: set[str] = set()
    dup_frame_ids: list[str] = []
    seen_frame_paths: set[str] = set()
    dup_frame_paths: list[str] = []
    seen_vid_src_idx: set[tuple[str, int]] = set()
    dup_vid_src_idx: list[str] = []
    orphan_frames: list[str] = []
    metadata_mismatches: list[str] = []
    missing_frame_files: list[str] = []
    unreadable_frame_files: list[str] = []
    frame_hash_mismatches: list[str] = []
    frame_size_mismatches: list[str] = []
    frame_dim_mismatches: list[str] = []
    non_portable_frame_paths: list[str] = []
    timestamp_issues: list[str] = []
    scientific_issues: list[str] = []
    extraction_failures: list[str] = []

    frames_by_video: dict[str, list[dict[str, Any]]] = defaultdict(list)
    manifest_disk_paths: set[Path] = set()
    max_abs_delta_s = 0.0
    actual_total_bytes = 0

    for frow in c2_json_rows:
        fid = str(frow.get("frame_id", ""))
        vid = str(frow.get("video_id", ""))
        if fid in seen_frame_ids:
            dup_frame_ids.append(fid)
        seen_frame_ids.add(fid)

        fp_str = str(frow.get("extracted_frame_path", ""))
        if fp_str in seen_frame_paths:
            dup_frame_paths.append(fp_str)
        seen_frame_paths.add(fp_str)

        if not _is_portable_relative_posix(fp_str):
            non_portable_frame_paths.append(f"{fid}: {fp_str}")

        # Forbidden frame-level annotation / box / mAP fields
        present_forbidden = sorted(FORBIDDEN_FRAME_FIELDS.intersection(k.lower() for k in frow))
        if present_forbidden:
            scientific_issues.append(f"{fid}: forbidden field(s) {present_forbidden}")
        if frow.get("annotation_level") != "video_level_only":
            scientific_issues.append(f"{fid}: annotation_level={frow.get('annotation_level')!r}")
        if frow.get("frame_label_available") is not False:
            scientific_issues.append(f"{fid}: frame_label_available={frow.get('frame_label_available')!r}")

        if frow.get("extraction_status") != "ok":
            extraction_failures.append(f"{fid}: {frow.get('extraction_status')}")

        src_idx = int(frow["source_frame_index"])
        pair = (vid, src_idx)
        if pair in seen_vid_src_idx:
            dup_vid_src_idx.append(f"{vid}:{src_idx}")
        seen_vid_src_idx.add(pair)

        frames_by_video[vid].append(frow)

        # Join against C1
        vrow = c1_by_id.get(vid)
        if vrow is None:
            orphan_frames.append(f"{fid} -> {vid}")
        else:
            join_pairs = [
                ("source_filename", "filename"),
                ("source_video_path", "video_path"),
                ("category", "category"),
                ("video_label", "video_label"),
                ("label_polarity", "label_polarity"),
                ("width", "width"), ("height", "height"),
                ("resolution", "resolution"),
                ("annotation_level", "annotation_level"),
            ]
            for fk, vk in join_pairs:
                if str(frow.get(fk, "")) != str(vrow.get(vk, "")):
                    metadata_mismatches.append(f"{fid}: {fk}={frow.get(fk)!r} != C1 {vk}={vrow.get(vk)!r}")
            if _parse_bool(frow.get("is_positive")) != _parse_bool(vrow.get("is_positive")):
                metadata_mismatches.append(f"{fid}: is_positive mismatch against C1 {vid}")

        # Verify extracted image file on disk
        fpath = Path(fp_str) if Path(fp_str).is_absolute() else (root_dir / fp_str)
        manifest_disk_paths.add(fpath.resolve())
        if not fpath.resolve().is_relative_to(frames_dir.resolve()) or not fpath.is_file():
            missing_frame_files.append(f"{fid}: {fp_str}")
            continue

        file_bytes = fpath.stat().st_size
        actual_total_bytes += file_bytes
        if file_bytes == 0:
            unreadable_frame_files.append(f"{fid}: 0-byte image")
            continue

        if int(frow.get("file_size_bytes", -1)) != file_bytes:
            frame_size_mismatches.append(f"{fid}: manifest={frow.get('file_size_bytes')} disk={file_bytes}")

        raw_img = fpath.read_bytes() if (verify_frame_hashes or (verify_image_decode)) else b""
        if verify_frame_hashes and frow.get("sha256"):
            actual_sha = hashlib.sha256(raw_img).hexdigest()
            if actual_sha != frow["sha256"]:
                frame_hash_mismatches.append(fid)

        if verify_image_decode:
            arr = np.frombuffer(raw_img, dtype=np.uint8)
            img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            if img is None or img.size == 0:
                unreadable_frame_files.append(f"{fid}: cv2.imdecode failed")
            else:
                ih, iw = int(img.shape[0]), int(img.shape[1])
                if iw != int(frow.get("width", -1)) or ih != int(frow.get("height", -1)):
                    frame_dim_mismatches.append(
                        f"{fid}: decoded={iw}x{ih} manifest={frow.get('width')}x{frow.get('height')}"
                    )

    # 5. Per-video coverage + timestamp ordering & range checks
    videos_missing_frames: list[str] = []
    video_summary_entries: list[dict[str, Any]] = []

    # C2 spends the global frame budget in inventory order, even for filtered runs.
    remaining = c2_config_data["max_total_frames"]
    selected = set(c2_config_data["video_ids"] or c1_by_id)
    schedule_issues = sorted(selected - c1_by_id.keys())
    for vid, vrow in c1_by_id.items():
        vframes = frames_by_video.get(vid, [])

        fps = float(vrow["fps"]) if vrow.get("fps") else 0.0
        fcount = int(vrow["frame_count"]) if vrow.get("frame_count") else 0
        dur_s = float(vrow["duration_s"]) if vrow.get("duration_s") else 0.0
        expected = []
        eligible = _parse_bool(vrow.get("readable")) and vrow.get("processing_status") == "ok"
        if eligible and vid in selected and remaining != 0:
            if fcount <= 0 or not math.isfinite(dur_s) or dur_s <= 0:
                raise ValueError(f"Invalid duration or frame count for {vid}")
            expected = compute_sample_schedule(
                fps=fps, frame_count=fcount, interval_s=c2_config_data["interval_s"],
                max_frames_per_video=c2_config_data["max_frames_per_video"],
            )
            if remaining is not None:
                expected = expected[:remaining]
                remaining -= len(expected)
            if expected and not vframes:
                videos_missing_frames.append(vid)
        actual = [(r["source_frame_index"], r["requested_timestamp_s"]) for r in vframes]
        if len(actual) != len(expected):
            schedule_issues.append(f"{vid}: expected {len(expected)} samples, got {len(actual)}")
        elif actual != expected:
            schedule_issues.append(f"{vid}: unexpected indices or requested times")
        tol_s = timestamp_tolerance_s(fps) if fps > 0 else 0.05

        prev_idx = -1
        prev_req_t = -1.0
        prev_t = -1.0
        ts_sources = Counter()
        for frow in vframes:
            s_idx = int(frow["source_frame_index"])
            req_t = float(frow["requested_timestamp_s"])
            act_t = float(frow["timestamp_s"])
            t_src = str(frow.get("timestamp_source", ""))
            ts_sources[t_src] += 1

            if t_src == "calculated_from_fps" and (fps <= 0 or act_t != round(s_idx / fps, 3)):
                timestamp_issues.append(f"{frow['frame_id']}: incorrect FPS-derived time")
            if t_src not in VALID_TIMESTAMP_SOURCES:
                timestamp_issues.append(f"{frow['frame_id']}: invalid timestamp_source={t_src!r}")
            if not (0 <= s_idx < fcount):
                timestamp_issues.append(f"{frow['frame_id']}: source_frame_index={s_idx} out of [0, {fcount})")
            if s_idx <= prev_idx:
                timestamp_issues.append(f"{frow['frame_id']}: source_frame_index={s_idx} not strictly > {prev_idx}")
            if req_t < 0.0 or req_t < prev_req_t:
                timestamp_issues.append(f"{frow['frame_id']}: requested_timestamp_s={req_t} invalid/out-of-order")
            if act_t < 0.0 or act_t < prev_t:
                timestamp_issues.append(f"{frow['frame_id']}: timestamp_s={act_t} invalid/out-of-order")
            if dur_s > 0.0 and act_t > dur_s + tol_s:
                timestamp_issues.append(
                    f"{frow['frame_id']}: timestamp_s={act_t} exceeds duration_s={dur_s} (tol={tol_s:.3f}s)"
                )

            max_abs_delta_s = max(max_abs_delta_s, abs(act_t - req_t))
            prev_idx = s_idx
            prev_req_t = req_t
            prev_t = act_t

        video_summary_entries.append(
            {
                "video_id": vid,
                "filename": vrow.get("filename"),
                "relative_path": vrow.get("relative_path"),
                "category": vrow.get("category"),
                "video_label": vrow.get("video_label"),
                "is_positive": _parse_bool(vrow.get("is_positive")),
                "fps": fps,
                "frame_count": fcount,
                "duration_s": dur_s,
                "resolution": vrow.get("resolution"),
                "codec": vrow.get("codec"),
                "capture_backend": vrow.get("capture_backend"),
                "processing_status": vrow.get("processing_status"),
                "extracted_frame_count": len(vframes),
                "first_frame_timestamp_s": float(vframes[0]["timestamp_s"]) if vframes else None,
                "last_frame_timestamp_s": float(vframes[-1]["timestamp_s"]) if vframes else None,
                "timestamp_source_counts": dict(sorted(ts_sources.items())),
            }
        )

    # 6. On-disk JPEG reconciliation (detect missing AND stale/extra JPEGs)
    on_disk_jpgs: set[Path] = set()
    for cat in ("fire", "smoke"):
        cat_dir = frames_dir / cat
        if cat_dir.exists():
            on_disk_jpgs.update(p.resolve() for p in cat_dir.rglob("*.jpg") if p.is_file())
    stale_extra_jpgs = sorted(
        format_rel_path(p, root_dir) for p in (on_disk_jpgs - manifest_disk_paths)
    )
    missing_from_disk = sorted(
        format_rel_path(p, root_dir) for p in (manifest_disk_paths - on_disk_jpgs)
    )

    # 7. Summary JSON count consistency
    count_mismatches: list[str] = []
    if int(c2_summary_data.get("total_extracted_frames", -1)) != len(c2_json_rows):
        count_mismatches.append(
            f"total_extracted_frames mismatch: summary={c2_summary_data.get('total_extracted_frames')} manifest={len(c2_json_rows)}"
        )
    if len(on_disk_jpgs) != len(c2_json_rows):
        count_mismatches.append(
            f"on-disk JPG count mismatch: disk={len(on_disk_jpgs)} manifest={len(c2_json_rows)}"
        )
    if int(c2_summary_data.get("total_storage_bytes", -1)) != actual_total_bytes:
        count_mismatches.append(
            f"total_storage_bytes mismatch: summary={c2_summary_data.get('total_storage_bytes')} disk={actual_total_bytes}"
        )

    actual_cat_counts = dict(sorted(Counter(r["category"] for r in c2_json_rows).items()))
    actual_lbl_counts = dict(sorted(Counter(r["video_label"] for r in c2_json_rows).items()))
    actual_backend_counts = dict(sorted(Counter(r["decoder_backend"] for r in c2_json_rows).items()))
    actual_ts_source_counts = dict(sorted(Counter(r["timestamp_source"] for r in c2_json_rows).items()))
    if c2_summary_data.get("frames_per_category") != actual_cat_counts:
        count_mismatches.append(
            f"frames_per_category mismatch: summary={c2_summary_data.get('frames_per_category')} actual={actual_cat_counts}"
        )
    if c2_summary_data.get("frames_per_label") != actual_lbl_counts:
        count_mismatches.append(
            f"frames_per_label mismatch: summary={c2_summary_data.get('frames_per_label')} actual={actual_lbl_counts}"
        )
    if c2_summary_data.get("decoder_backend_counts") != actual_backend_counts:
        count_mismatches.append(
            f"decoder_backend_counts mismatch: summary={c2_summary_data.get('decoder_backend_counts')} actual={actual_backend_counts}"
        )
    if c2_summary_data.get("timestamp_source_counts") != actual_ts_source_counts:
        count_mismatches.append(
            f"timestamp_source_counts mismatch: summary={c2_summary_data.get('timestamp_source_counts')} actual={actual_ts_source_counts}"
        )

    # 8. Evaluation-script compatibility (no inference!)
    raw_firesense_dir = root_dir / "data" / "raw" / "firesense"
    if c1_json_rows:
        sample_vp = Path(c1_json_rows[0]["video_path"])
        sample_rel = Path(c1_json_rows[0]["relative_path"])
        full_vp = sample_vp if sample_vp.is_absolute() else (root_dir / sample_vp)
        if 0 < len(sample_rel.parts) < len(full_vp.parts):
            raw_firesense_dir = full_vp.parents[len(sample_rel.parts) - 1]
    compat = _check_eval_script_compatibility(
        c1_csv_rows,
        root_dir=root_dir,
        raw_firesense_dir=raw_firesense_dir,
    )

    if verify_video_hashes:
        checks["source_video_hashes_match"] = not video_hash_mismatches and not missing_source_videos

    # Record errors & check booleans
    for msg_list, prefix in [
        (dup_frame_ids, "Duplicate frame_id(s)"),
        (dup_frame_paths, "Duplicate extracted_frame_path(s)"),
        (dup_vid_src_idx, "Duplicate (video_id, source_frame_index) pair(s)"),
        (orphan_frames, "Orphan frame(s) missing C1 video_id"),
        (metadata_mismatches, "C1/C2 metadata mismatch(es)"),
        (missing_frame_files, "Missing extracted frame file(s)"),
        (unreadable_frame_files, "Unreadable extracted frame file(s)"),
        (frame_hash_mismatches, "Frame SHA-256 mismatch(es)"),
        (frame_size_mismatches, "Frame file size mismatch(es)"),
        (frame_dim_mismatches, "Frame dimension mismatch(es)"),
        (non_portable_video_paths, "Non-portable C1 video path(s)"),
        (non_portable_frame_paths, "Non-portable C2 frame path(s)"),
        (videos_missing_frames, "Readable C1 video(s) with 0 extracted frames"),
        (schedule_issues, "C2 sampling schedule mismatch"),
        (timestamp_issues, "Timestamp validation issue(s)"),
        (scientific_issues, "C2 scientific safeguard violation(s)"),
        (extraction_failures, "Non-ok frame extraction status(es)"),
        (stale_extra_jpgs, "Stale/orphan JPEG file(s) on disk not in manifest"),
        (missing_from_disk, "Manifested JPEG(s) missing from disk"),
        (count_mismatches, "Summary count mismatch(es)"),
    ]:
        if msg_list:
            errors.append(f"{prefix}: {msg_list[:10]}")

    if not compat["evaluate_firesense_onnx"]["compatible"]:
        errors.append("C1 manifest is incompatible with scripts/phase2/evaluate_firesense_onnx.py")
    if not compat["run_t22_calibrate_and_firesense"]["compatible"]:
        errors.append("C1 manifest is incompatible with scripts/phase2/run_t22_calibrate_and_firesense.py")

    checks.update(
        {
            "sampling_schedule_matches": not schedule_issues,
            "unique_source_indices": not dup_vid_src_idx,
            "unique_video_paths": not dup_video_paths,
            "extraction_status_ok": not extraction_failures,
            "unique_video_ids": not dup_video_ids,
            "unique_frame_ids": not dup_frame_ids,
            "unique_frame_paths": not dup_frame_paths,
            "all_source_videos_exist": not missing_source_videos,
            "all_frames_reference_valid_video": not orphan_frames,
            "all_readable_videos_have_frames": not videos_missing_frames,
            "c1_c2_metadata_consistent": not metadata_mismatches,
            "all_extracted_images_exist_and_readable": not missing_frame_files and not unreadable_frame_files,
            "frame_integrity_sizes_dims_hashes_ok": (
                not frame_size_mismatches and not frame_dim_mismatches and not frame_hash_mismatches
            ),
            "no_stale_or_orphan_disk_images": not stale_extra_jpgs and not missing_from_disk,
            "summary_counts_match_manifest_and_disk": not count_mismatches,
            "timestamps_ordered_and_in_range": not timestamp_issues,
            "paths_portable_repo_relative": not non_portable_video_paths and not non_portable_frame_paths,
            "scientific_safeguards_enforced": not c1_scientific_issues and not scientific_issues,
            "eval_scripts_compatible": (
                compat["evaluate_firesense_onnx"]["compatible"]
                and compat["run_t22_calibrate_and_firesense"]["compatible"]
            ),
        }
    )

    overall_status = "passed" if not errors else "failed"
    summary = {
        "schema_version": SCHEMA_VERSION,
        "status": overall_status,
        "generated_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "scientific_disclaimer": SCIENTIFIC_DISCLAIMER,
        "annotation_level": "video_level_only",
        "frame_label_available": False,
        "manifest_sources": {
            "c1_inventory_csv": format_rel_path(c1_csv, root_dir),
            "c1_inventory_json": format_rel_path(c1_json, root_dir),
            "c2_frames_csv": format_rel_path(c2_csv, root_dir),
            "c2_frames_json": format_rel_path(c2_json, root_dir),
            "c2_frames_summary": format_rel_path(c2_sum, root_dir),
            "c2_extraction_config": format_rel_path(c2_cfg, root_dir),
        },
        "reproducibility_hashes": {
            "c1_inventory_csv_sha256": live_c1_csv_sha256,
            "c1_inventory_json_sha256": live_c1_json_sha256,
            "c2_frames_csv_sha256": live_c2_csv_sha256,
            "c2_frames_json_sha256": live_c2_json_sha256,
            "extraction_params_hash": stored_cfg_params_hash,
            "frame_set_sha256": recomputed_frame_set_sha256,
        },
        "extraction_settings": {
            "video_ids": c2_config_data.get("video_ids"),
            "interval_s": c2_config_data.get("interval_s"),
            "max_frames_per_video": c2_config_data.get("max_frames_per_video"),
            "max_total_frames": c2_config_data.get("max_total_frames"),
            "jpeg_quality": c2_config_data.get("jpeg_quality"),
            "backend_name": c2_config_data.get("backend_name"),
            "allow_dib_fallback": c2_config_data.get("allow_dib_fallback"),
        },
        "counts": {
            "validated_videos": len(c1_json_rows),
            "validated_frames": len(c2_json_rows),
            "on_disk_jpgs": len(on_disk_jpgs),
            "missing_source_videos": len(missing_source_videos),
            "missing_frame_files": len(missing_frame_files),
            "unreadable_frame_files": len(unreadable_frame_files),
            "stale_extra_jpgs": len(stale_extra_jpgs),
            "duplicate_video_ids": len(set(dup_video_ids)),
            "duplicate_frame_ids": len(set(dup_frame_ids)),
            "videos_missing_frames": len(videos_missing_frames),
            "orphan_frames": len(orphan_frames),
            "total_storage_bytes": actual_total_bytes,
            "total_storage_mb": round(actual_total_bytes / (1024 * 1024), 2),
            "frames_per_category": actual_cat_counts,
            "frames_per_label": actual_lbl_counts,
            "decoder_backend_counts": actual_backend_counts,
        },
        "timestamp_validation": {
            "all_ordered_and_in_range": not timestamp_issues,
            "issue_count": len(timestamp_issues),
            "timestamp_source_counts": actual_ts_source_counts,
            "max_abs_delta_requested_vs_actual_s": round(max_abs_delta_s, 4),
        },
        "verification_options": {
            "verify_image_decode": verify_image_decode and (cv2 is not None),
            "verify_frame_hashes": verify_frame_hashes,
            "verify_video_hashes": verify_video_hashes,
        },
        "evaluation_script_compatibility": compat,
        "checks": checks,
        "errors": errors,
        "warnings": warnings,
        "videos": video_summary_entries,
    }


    return summary


def _configure_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format="%(asctime)sZ | level=%(levelname)s | logger=%(name)s | msg=%(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
    )


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Validate linked C1/C2 FIRESENSE manifests for evaluation readiness (no inference)."
    )
    parser.add_argument(
        "--inventory-dir",
        type=Path,
        default=Path(os.environ.get("FIRESENSE_INVENTORY_OUT_DIR", str(DEFAULT_INVENTORY_DIR))),
        help="Directory containing C1 firesense_eval_manifest.{csv,json}.",
    )
    parser.add_argument(
        "--frames-dir",
        type=Path,
        default=Path(os.environ.get("FIRESENSE_FRAMES_OUT_DIR", str(DEFAULT_FRAMES_DIR))),
        help="Directory containing C2 frames, manifests, config, and summary.",
    )
    parser.add_argument(
        "--root-dir",
        type=Path,
        default=REPO_ROOT,
        help="Repository root used to resolve relative paths (default: repo root).",
    )
    parser.add_argument(
        "--output-summary",
        type=Path,
        default=DEFAULT_OUTPUT_SUMMARY,
        help="Path for generated C3 validation summary JSON.",
    )
    parser.add_argument(
        "--skip-image-decode",
        action="store_true",
        help="Skip OpenCV JPEG pixel-decode check for faster metadata-only validation.",
    )
    parser.add_argument(
        "--skip-frame-hashes",
        action="store_true",
        help="Skip recomputing SHA-256 for every extracted JPEG.",
    )
    parser.add_argument(
        "--verify-video-hashes",
        action="store_true",
        help="Also recompute SHA-256 of raw source AVI videos (~1.17 GB).",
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

    summary = validate_firesense_manifests(
        inventory_dir=args.inventory_dir.resolve(),
        frames_dir=args.frames_dir.resolve(),
        root_dir=args.root_dir.resolve(),
        verify_image_decode=not args.skip_image_decode,
        verify_frame_hashes=not args.skip_frame_hashes,
        verify_video_hashes=args.verify_video_hashes,
        output_summary_path=args.output_summary.resolve(),
    )
    compact = {k: v for k, v in summary.items() if k != "videos"}
    print(json.dumps(compact, indent=2))
    logger.info(
        "C3 validation %s: videos=%d frames=%d errors=%d warnings=%d",
        summary["status"].upper(),
        summary.get("counts", {}).get("validated_videos", 0),
        summary.get("counts", {}).get("validated_frames", 0),
        len(summary["errors"]),
        len(summary["warnings"]),
    )
    return 0 if summary["status"] == "passed" else 1


if __name__ == "__main__":
    raise SystemExit(main())
