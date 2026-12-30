"""Unit tests for C3 FIRESENSE Evaluation Manifest validator."""

from __future__ import annotations

import csv
import hashlib
import importlib.util
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
VALIDATOR_PATH = REPO_ROOT / "scripts" / "phase2" / "validate_firesense_eval_manifest.py"
EXTRACTOR_PATH = REPO_ROOT / "scripts" / "phase2" / "extract_firesense_frames.py"


def _load_module(name: str, path: Path) -> Any:
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def _sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _write_csv(path: Path, rows: list[dict[str, Any]], fieldnames: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for r in rows:
            writer.writerow({k: r.get(k) for k in fieldnames})


def _build_valid_fixture(tmp_path: Path) -> tuple[Path, Path, dict[str, Any]]:
    cv2 = pytest.importorskip("cv2")
    ext_mod = _load_module("firesense_frame_extractor_c3test", EXTRACTOR_PATH)

    inv_dir = tmp_path / "inv"
    frames_dir = tmp_path / "frames"
    raw_dir = tmp_path / "data" / "raw" / "firesense" / "fire" / "pos"
    raw_dir.mkdir(parents=True)
    vid_file = raw_dir / "posVideo1.avi"
    vid_file.write_bytes(b"fake-video-bytes-for-existence")

    c1_fields = [
        "schema_version", "video_id", "filename", "relative_path", "video_path",
        "category", "target_class", "label_polarity", "video_label", "is_positive",
        "sha256", "readable", "fps", "width", "height", "resolution",
        "frame_count", "duration_s", "codec", "capture_backend",
        "processing_status", "annotation_level",
    ]
    c1_rows = [
        {
            "schema_version": "1.0",
            "video_id": "fire_posVideo1",
            "filename": "posVideo1.avi",
            "relative_path": "fire/pos/posVideo1.avi",
            "video_path": "data/raw/firesense/fire/pos/posVideo1.avi",
            "category": "fire",
            "target_class": "fire",
            "label_polarity": "positive",
            "video_label": "fire_positive",
            "is_positive": True,
            "sha256": _sha256_file(vid_file),
            "readable": True,
            "fps": 10.0,
            "width": 32,
            "height": 24,
            "resolution": "32x24",
            "frame_count": 40,
            "duration_s": 4.0,
            "codec": "MJPG",
            "capture_backend": "FFMPEG",
            "processing_status": "ok",
            "annotation_level": "video_level_only",
        }
    ]
    inv_dir.mkdir(parents=True, exist_ok=True)
    c1_csv = inv_dir / "firesense_eval_manifest.csv"
    c1_json = inv_dir / "firesense_eval_manifest.json"
    _write_csv(c1_csv, c1_rows, c1_fields)
    c1_json.write_text(json.dumps(c1_rows, indent=2), encoding="utf-8")

    # Create 2 real readable JPEG frames
    frame_out_dir = frames_dir / "fire" / "pos" / "fire_posVideo1"
    frame_out_dir.mkdir(parents=True)
    config_base = {
        "schema_version": "1.0",
        "manifest_sha256": _sha256_file(c1_csv),
        "interval_s": 2.0,
        "max_frames_per_video": None,
        "max_total_frames": None,
        "jpeg_quality": 95,
        "backend_name": "auto",
        "allow_dib_fallback": True,
        "video_ids": None,
    }
    params_hash = ext_mod.build_params_hash(config_base)
    config_full = {**config_base, "params_hash": params_hash}

    c2_rows = []
    total_bytes = 0
    for idx, ts in ((0, 0.0), (20, 2.0)):
        img = np.full((24, 32, 3), 50 + idx, dtype=np.uint8)
        ok, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 95])
        assert ok
        jpg_bytes = buf.tobytes()
        rel = f"frames/fire/pos/fire_posVideo1/{idx}.jpg"
        out_path = tmp_path / rel
        out_path.write_bytes(jpg_bytes)
        total_bytes += len(jpg_bytes)
        c2_rows.append(
            {
                "schema_version": "1.0",
                "frame_id": f"fire_posVideo1__f{idx:06d}",
                "video_id": "fire_posVideo1",
                "source_filename": "posVideo1.avi",
                "source_video_path": "data/raw/firesense/fire/pos/posVideo1.avi",
                "category": "fire",
                "video_label": "fire_positive",
                "label_polarity": "positive",
                "is_positive": True,
                "annotation_level": "video_level_only",
                "frame_label_available": False,
                "source_frame_index": idx,
                "requested_timestamp_s": ts,
                "timestamp_s": ts,
                "timestamp_source": "decoder_provided",
                "extracted_frame_path": rel,
                "width": 32,
                "height": 24,
                "resolution": "32x24",
                "jpeg_quality": 95,
                "file_size_bytes": len(jpg_bytes),
                "sha256": hashlib.sha256(jpg_bytes).hexdigest(),
                "decoder_backend": "FFMPEG",
                "extraction_status": "ok",
                "error_message": None,
                "params_hash": params_hash,
            }
        )

    c2_fields = list(c2_rows[0].keys())
    _write_csv(frames_dir / "firesense_frames_manifest.csv", c2_rows, c2_fields)
    (frames_dir / "firesense_frames_manifest.json").write_text(json.dumps(c2_rows, indent=2), encoding="utf-8")
    (frames_dir / "extraction_config.json").write_text(json.dumps(config_full, indent=2), encoding="utf-8")

    summary = {
        "schema_version": "1.0",
        "params": config_full,
        "params_hash": params_hash,
        "frame_set_sha256": ext_mod.compute_frame_set_sha256(c2_rows),
        "total_extracted_frames": 2,
        "total_storage_bytes": total_bytes,
        "frames_per_category": {"fire": 2},
        "frames_per_label": {"fire_positive": 2},
        "decoder_backend_counts": {"FFMPEG": 2},
        "timestamp_source_counts": {"decoder_provided": 2},
    }
    (frames_dir / "firesense_frames_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return inv_dir, frames_dir, {"c1_rows": c1_rows, "c2_rows": c2_rows, "c1_fields": c1_fields, "c2_fields": c2_fields}


def test_valid_manifests_pass_all_checks(tmp_path: Path) -> None:
    mod = _load_module("firesense_eval_validator", VALIDATOR_PATH)
    inv_dir, frames_dir, _ = _build_valid_fixture(tmp_path)
    out_sum = tmp_path / "out" / "val_summary.json"

    res = mod.validate_firesense_manifests(
        inventory_dir=inv_dir,
        frames_dir=frames_dir,
        root_dir=tmp_path,
        verify_image_decode=True,
        verify_frame_hashes=True,
        verify_video_hashes=True,
        output_summary_path=out_sum,
    )
    assert res["status"] == "passed", res["errors"]
    assert res["errors"] == []
    assert all(res["checks"].values())
    assert res["counts"]["validated_videos"] == 1
    assert res["counts"]["validated_frames"] == 2
    assert res["evaluation_script_compatibility"]["inference_executed"] is False
    assert res["evaluation_script_compatibility"]["evaluate_firesense_onnx"]["compatible"] is True
    assert res["evaluation_script_compatibility"]["run_t22_calibrate_and_firesense"]["compatible"] is True
    assert out_sum.exists()


def test_detects_corrupt_and_stale_images(tmp_path: Path) -> None:
    mod = _load_module("firesense_eval_validator", VALIDATOR_PATH)
    inv_dir, frames_dir, fx = _build_valid_fixture(tmp_path)

    # Corrupt first JPEG and add an extra stale JPEG not in manifest
    first_jpg = tmp_path / fx["c2_rows"][0]["extracted_frame_path"]
    first_jpg.write_bytes(b"not-a-jpeg")
    (frames_dir / "fire" / "pos" / "fire_posVideo1" / "stale_orphan.jpg").write_bytes(b"orphan")

    res = mod.validate_firesense_manifests(
        inventory_dir=inv_dir,
        frames_dir=frames_dir,
        root_dir=tmp_path,
        verify_image_decode=True,
        verify_frame_hashes=True,
    )
    assert res["status"] == "failed"
    assert res["checks"]["all_extracted_images_exist_and_readable"] is False
    assert res["checks"]["no_stale_or_orphan_disk_images"] is False
    assert res["counts"]["stale_extra_jpgs"] == 1


def test_detects_orphan_stale_manifest_and_forbidden_annotations(tmp_path: Path) -> None:
    mod = _load_module("firesense_eval_validator", VALIDATOR_PATH)
    inv_dir, frames_dir, fx = _build_valid_fixture(tmp_path)

    # An orphan has no parent duration against which to check bounds.
    c2_rows = json.loads((frames_dir / "firesense_frames_manifest.json").read_text(encoding="utf-8"))
    c2_rows[1]["video_id"] = "nonexistent_video"
    c2_rows[1]["frame_label_available"] = True  # violates video_level_only safeguard
    c2_rows[1]["bbox"] = [0, 0, 1, 1]  # forbidden field
    (frames_dir / "firesense_frames_manifest.json").write_text(json.dumps(c2_rows, indent=2), encoding="utf-8")

    # Tamper C1 CSV slightly to trigger stale manifest_sha256 detection
    c1_csv = inv_dir / "firesense_eval_manifest.csv"
    c1_csv.write_text(c1_csv.read_text(encoding="utf-8") + "\n", encoding="utf-8")

    res = mod.validate_firesense_manifests(
        inventory_dir=inv_dir,
        frames_dir=frames_dir,
        root_dir=tmp_path,
        verify_image_decode=False,
        verify_frame_hashes=False,
    )
    assert res["status"] == "failed"
    assert res["checks"]["c2_csv_json_consistent"] is False
    assert res["checks"]["all_frames_reference_valid_video"] is False
    assert res["checks"]["scientific_safeguards_enforced"] is False
    assert res["checks"]["hashes_and_config_consistent"] is False
    assert res["counts"]["orphan_frames"] == 1


def test_detects_missing_required_artifact(tmp_path: Path) -> None:
    mod = _load_module("firesense_eval_validator", VALIDATOR_PATH)
    res = mod.validate_firesense_manifests(
        inventory_dir=tmp_path / "missing_inv",
        frames_dir=tmp_path / "missing_frames",
        root_dir=tmp_path,
    )
    assert res["status"] == "failed"
    assert res["checks"]["required_artifacts_present"] is False


@pytest.mark.parametrize(("field", "value", "check"), [
    ("timestamp_s", 99.0, "timestamps_ordered_and_in_range"),
    ("timestamp_source", "unknown", "timestamps_ordered_and_in_range"),
    ("source_frame_index", 0, "unique_source_indices"),
    ("source_frame_index", 21, "sampling_schedule_matches"),
    ("requested_timestamp_s", 2.1, "sampling_schedule_matches"),
    ("sha256", "", "valid_sha256_fields"),
    ("sha256", "a" * 64, "frame_integrity_sizes_dims_hashes_ok"),
    ("mAP@50", 0.9, "scientific_safeguards_enforced"),
    ("frame_label_available", True, "scientific_safeguards_enforced"),
    ("params_hash", "old", "hashes_and_config_consistent"),
])
def test_invalid_frame_metadata(tmp_path: Path, field: str, value: Any, check: str) -> None:
    mod = _load_module("firesense_eval_validator", VALIDATOR_PATH)
    inv, frames, fx = _build_valid_fixture(tmp_path)
    rows = fx["c2_rows"]
    rows[1][field] = value
    for row in rows:
        row.setdefault(field, None)
    _write_csv(frames / mod.C2_CSV_NAME, rows, list(rows[0]))
    (frames / mod.C2_JSON_NAME).write_text(json.dumps(rows), encoding="utf-8")
    result = mod.validate_firesense_manifests(inventory_dir=inv, frames_dir=frames, root_dir=tmp_path)
    assert result["status"] == "failed"
    assert result["checks"]["c2_csv_json_consistent"]
    assert not result["checks"][check]


def test_missing_sample_and_image(tmp_path: Path) -> None:
    mod = _load_module("firesense_eval_validator", VALIDATOR_PATH)
    inv, frames, fx = _build_valid_fixture(tmp_path)
    (tmp_path / fx["c2_rows"][0]["extracted_frame_path"]).unlink()
    (frames / mod.C2_JSON_NAME).write_text(json.dumps(fx["c2_rows"][:1]), encoding="utf-8")
    result = mod.validate_firesense_manifests(inventory_dir=inv, frames_dir=frames, root_dir=tmp_path)
    assert result["counts"]["missing_frame_files"] == 1
    assert not result["checks"]["sampling_schedule_matches"]


def test_conflicting_evaluation_labels(tmp_path: Path) -> None:
    mod = _load_module("firesense_eval_validator", VALIDATOR_PATH)
    inv, frames, fx = _build_valid_fixture(tmp_path)
    fx["c1_rows"][0]["target_class"] = "smoke"
    _write_csv(inv / mod.C1_CSV_NAME, fx["c1_rows"], fx["c1_fields"])
    result = mod.validate_firesense_manifests(inventory_dir=inv, frames_dir=frames, root_dir=tmp_path)
    assert not result["checks"]["eval_scripts_compatible"]


@pytest.mark.parametrize("payload", ["{", "[]", "[{}]"])
def test_malformed_input_writes_failure_report(tmp_path: Path, payload: str) -> None:
    mod = _load_module("firesense_eval_validator", VALIDATOR_PATH)
    inv, frames, _ = _build_valid_fixture(tmp_path)
    (frames / mod.C2_JSON_NAME).write_text(payload, encoding="utf-8")
    report = tmp_path / "report.json"
    result = mod.validate_firesense_manifests(
        inventory_dir=inv, frames_dir=frames, root_dir=tmp_path, output_summary_path=report
    )
    assert result["status"] == "failed"
    assert json.loads(report.read_text(encoding="utf-8"))["errors"]
