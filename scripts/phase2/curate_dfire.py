"""Reproducible D-Fire inspection, provenance, deduplication, and 70/15/15 splitting.

Preserves original files and annotations untouched.
Excludes `PublicDataset`-prefixed third-party images pending provider clearance.
"""

import argparse
from collections import Counter, defaultdict
import csv
import hashlib
import json
from pathlib import Path
import random
import re
import zipfile

import cv2
import imagehash
import numpy as np
import pandas as pd
from PIL import Image
from sklearn.model_selection import StratifiedGroupKFold
import torch
from torchvision import models, transforms

RAW_DFIRE_DIR = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor\Datasets\raw\phase2\dfire")
OUT_DIR = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor\Datasets\processed\phase2")

EXPECTED_ZIP_SHA256 = "a128a072a0b17dc538c4c6660053fa37a5c29bbf6aef1c3b93885127adf51663"
RANDOM_SEED = 42
PROVISIONAL_PHASH_DIST = 6
PROVISIONAL_EMBED_COS = 0.92


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(4 * 1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


def extract_dfire_if_needed(zip_path: Path, extract_dir: Path) -> None:
    if extract_dir.exists() and any(extract_dir.rglob("*.jpg")):
        return
    extract_dir.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "r") as zf:
        zf.extractall(extract_dir)


def parse_yolo_label(label_path: Path) -> tuple[list[dict], list[str]]:
    """Parse YOLO .txt file without modifying it; report any malformed lines."""
    boxes = []
    errors = []
    if not label_path.exists():
        return boxes, ["missing_label_file"]
    text = label_path.read_text(encoding="utf-8", errors="replace").strip()
    if not text:
        return boxes, errors
    for idx, line in enumerate(text.splitlines(), start=1):
        parts = line.strip().split()
        if len(parts) != 5:
            errors.append(f"line_{idx}_bad_col_count")
            continue
        try:
            cls_id = int(parts[0])
            xc, yc, w, h = (float(x) for x in parts[1:])
            if cls_id not in (0, 1):
                errors.append(f"line_{idx}_bad_class_{cls_id}")
            if not (0.0 <= xc <= 1.0 and 0.0 <= yc <= 1.0 and 0.0 < w <= 1.0 and 0.0 < h <= 1.0):
                errors.append(f"line_{idx}_bbox_out_of_bounds")
            # D-Fire class mapping: 0=smoke, 1=fire
            boxes.append(
                {
                    "orig_class_id": cls_id,
                    "class_name": "smoke" if cls_id == 0 else "fire",
                    "xc": xc,
                    "yc": yc,
                    "w": w,
                    "h": h,
                }
            )
        except ValueError:
            errors.append(f"line_{idx}_non_numeric")
    return boxes, errors


def infer_source_prefix(filename: str) -> tuple[str, str]:
    """Identify source provenance & scene-prefix token independently of visual similarity."""
    stem = Path(filename).stem
    if stem.startswith("PublicDataset"):
        return "PublicDataset", "third_party_unverified_retain_provider_terms"
    if stem.startswith("AoF"):
        return "AoF", "cc0_1_0_collection_third_party_disclaimer"
    if stem.startswith("WEB"):
        return "WEB", "cc0_1_0_collection_third_party_disclaimer"
    return "Other", "cc0_1_0_collection_third_party_disclaimer"


def infer_scene_token(filename: str) -> str:
    """Group sequential/camera-prefix IDs (e.g. AoF00123 -> AoF001, WEB -> individual)."""
    stem = Path(filename).stem
    m = re.match(r"^(AoF)(\d+)", stem)
    if m:
        # Group AoF surveillance frames in blocks of 50 sequential IDs as conservative scene proxy
        num = int(m.group(2))
        return f"AoF_seq_{num // 50}"
    return stem


class UnionFind:
    def __init__(self, n: int) -> None:
        self.parent = list(range(n))

    def find(self, x: int) -> int:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: int, b: int) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[rb] = ra


def compute_embeddings(image_paths: list[Path], batch_size: int = 64) -> np.ndarray:
    """Extract L2-normalized MobileNetV3-Small embeddings for candidate duplicate checks."""
    device = "cuda" if torch.cuda.is_available() else "cpu"
    weights = models.MobileNet_V3_Small_Weights.DEFAULT
    backbone = models.mobilenet_v3_small(weights=weights)
    backbone.classifier = torch.nn.Identity()
    backbone.eval().to(device)
    preprocess = weights.transforms()

    feats = []
    with torch.no_grad():
        for i in range(0, len(image_paths), batch_size):
            batch_tensors = []
            for p in image_paths[i : i + batch_size]:
                with Image.open(p) as im:
                    batch_tensors.append(preprocess(im.convert("RGB")))
            x = torch.stack(batch_tensors).to(device)
            emb = backbone(x)
            emb = torch.nn.functional.normalize(emb, dim=1)
            feats.append(emb.cpu().numpy())
    return np.vstack(feats)


def draw_sample_grid(rows: list[dict], out_path: Path) -> None:
    """Save visual inspection samples with bounding boxes (fire=red, smoke=cyan)."""
    tiles = []
    for r in rows[:9]:
        img = cv2.imread(r["abs_image_path"])
        if img is None:
            continue
        h, w = img.shape[:2]
        for b in r["boxes"]:
            x1 = int((b["xc"] - b["w"] / 2) * w)
            y1 = int((b["yc"] - b["h"] / 2) * h)
            x2 = int((b["xc"] + b["w"] / 2) * w)
            y2 = int((b["yc"] + b["h"] / 2) * h)
            color = (0, 0, 255) if b["class_name"] == "fire" else (255, 255, 0)
            cv2.rectangle(img, (x1, y1), (x2, y2), color, 2)
            cv2.putText(
                img,
                b["class_name"],
                (max(0, x1), max(15, y1 - 4)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.5,
                color,
                1,
            )
        tile = cv2.resize(img, (320, 240))
        cv2.putText(
            tile,
            f"{r['original_filename']} ({r['final_split']})",
            (6, 18),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.42,
            (255, 255, 255),
            1,
        )
        tiles.append(tile)
    if not tiles:
        return
    while len(tiles) % 3 != 0:
        tiles.append(np.zeros((240, 320, 3), dtype=np.uint8))
    grid = np.vstack([np.hstack(tiles[i : i + 3]) for i in range(0, len(tiles), 3)])
    cv2.imwrite(str(out_path), grid)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0, help="Test on N images only (0=all)")
    parser.add_argument("--skip-zip-verify", action="store_true")
    args = parser.parse_args()

    zip_path = RAW_DFIRE_DIR / "dfire_yolo_20261016.zip"
    extract_dir = RAW_DFIRE_DIR / "extracted"
    if not args.skip_zip_verify and zip_path.exists():
        digest = sha256_file(zip_path)
        assert digest == EXPECTED_ZIP_SHA256, f"D-Fire zip SHA-256 mismatch: {digest}"
    extract_dfire_if_needed(zip_path, extract_dir)

    img_paths = sorted(extract_dir.rglob("*.jpg")) + sorted(extract_dir.rglob("*.png"))
    if args.limit > 0:
        step = max(1, len(img_paths) // args.limit)
        img_paths = img_paths[::step][: args.limit]
    print(f"Inspecting {len(img_paths)} D-Fire images...", flush=True)

    records = []
    valid_indices = []
    valid_paths = []
    phashes = []

    for idx, ipath in enumerate(img_paths):
        # Derive corresponding label path (images/ -> labels/)
        parts = list(ipath.parts)
        lparts = ["labels" if p == "images" else p for p in parts]
        lpath = Path(*lparts).with_suffix(".txt")
        boxes, label_errors = parse_yolo_label(lpath)
        source_prefix, license_status = infer_source_prefix(ipath.name)

        corrupt = False
        width = height = 0
        img_format = ""
        ph_str = dh_str = ""
        try:
            with Image.open(ipath) as im:
                im.verify()
            with Image.open(ipath) as im2:
                width, height = im2.size
                img_format = im2.format or ""
                rgb = im2.convert("RGB")
                ph = imagehash.phash(rgb)
                dh = imagehash.dhash(rgb)
                ph_str = str(ph)
                dh_str = str(dh)
        except Exception:
            corrupt = True

        excluded = False
        exclusion_reason = ""
        if source_prefix == "PublicDataset":
            excluded = True
            exclusion_reason = "third_party_PublicDataset_unverified_provider_terms"
        elif corrupt:
            excluded = True
            exclusion_reason = "corrupt_image"
        elif label_errors:
            excluded = True
            exclusion_reason = f"invalid_annotation:{';'.join(label_errors)}"

        has_fire = any(b["class_name"] == "fire" for b in boxes)
        has_smoke = any(b["class_name"] == "smoke" for b in boxes)
        if has_fire and has_smoke:
            cat = "fire_and_smoke"
        elif has_fire:
            cat = "fire_only"
        elif has_smoke:
            cat = "smoke_only"
        else:
            cat = "negative"

        rec = {
            "dataset_name": "D-Fire",
            "original_split": ipath.parents[1].name,
            "original_image_id": ipath.stem,
            "original_filename": ipath.name,
            "abs_image_path": str(ipath),
            "relative_image_path": str(ipath.relative_to(RAW_DFIRE_DIR)),
            "relative_label_path": str(lpath.relative_to(RAW_DFIRE_DIR)) if lpath.exists() else "",
            "source_identifier": source_prefix,
            "scene_token": infer_scene_token(ipath.name),
            "license_status": license_status,
            "sha256": sha256_file(ipath),
            "phash": ph_str,
            "dhash": dh_str,
            "width": width,
            "height": height,
            "format": img_format,
            "category": cat,
            "num_fire_boxes": sum(1 for b in boxes if b["class_name"] == "fire"),
            "num_smoke_boxes": sum(1 for b in boxes if b["class_name"] == "smoke"),
            "boxes": boxes,
            "excluded": excluded,
            "exclusion_reason": exclusion_reason,
            "duplicate_group_id": "",
            "final_split": "excluded" if excluded else "",
        }
        records.append(rec)
        if not corrupt:
            valid_indices.append(idx)
            valid_paths.append(ipath)
            phashes.append(imagehash.hex_to_hash(ph_str))

    # Deduplication & Grouping on all non-corrupt images
    uf = UnionFind(len(records))

    # 1. Exact SHA-256
    sha_buckets = defaultdict(list)
    for i, r in enumerate(records):
        sha_buckets[r["sha256"]].append(i)
    for grp in sha_buckets.values():
        for j in grp[1:]:
            uf.union(grp[0], j)

    # 2. Independent source/scene metadata grouping
    scene_buckets = defaultdict(list)
    for i, r in enumerate(records):
        scene_buckets[r["scene_token"]].append(i)
    for grp in scene_buckets.values():
        for j in grp[1:]:
            uf.union(grp[0], j)

    # 3. Perceptual hash + embedding similarity (provisional thresholds)
    # Use 16-bit prefix bucketing on pHash for fast candidate search + MobileNetV3 cosine check
    ph_buckets = defaultdict(list)
    for k, rec_idx in enumerate(valid_indices):
        ph_buckets[records[rec_idx]["phash"][:4]].append(k)

    embs = compute_embeddings(valid_paths) if valid_paths else np.zeros((0, 576))
    validation_pairs = []

    for k1, rec1 in enumerate(valid_indices):
        pref = records[rec1]["phash"][:4]
        for k2 in ph_buckets[pref]:
            if k2 <= k1:
                continue
            rec2 = valid_indices[k2]
            pdist = int(phashes[k1] - phashes[k2])
            cos_sim = float(np.dot(embs[k1], embs[k2]))
            if pdist <= PROVISIONAL_PHASH_DIST and cos_sim >= PROVISIONAL_EMBED_COS:
                uf.union(rec1, rec2)
            if pdist <= 10 and len(validation_pairs) < 200:
                validation_pairs.append(
                    {
                        "image_a": records[rec1]["original_filename"],
                        "image_b": records[rec2]["original_filename"],
                        "phash_dist": pdist,
                        "cosine_sim": round(cos_sim, 4),
                        "merged": pdist <= PROVISIONAL_PHASH_DIST and cos_sim >= PROVISIONAL_EMBED_COS,
                    }
                )

    for i, r in enumerate(records):
        r["duplicate_group_id"] = f"grp_{uf.find(i):06d}"

    # 4. Leakage-resistant 70/15/15 split on NON-EXCLUDED records
    eligible = [i for i, r in enumerate(records) if not r["excluded"]]
    if len(eligible) >= 20:
        groups = [records[i]["duplicate_group_id"] for i in eligible]
        labels = [records[i]["category"] for i in eligible]
        unique_groups = sorted(set(groups))
        n_splits = min(10, len(unique_groups))
        if n_splits >= 3:
            sgkf1 = StratifiedGroupKFold(n_splits=n_splits, shuffle=True, random_state=RANDOM_SEED)
            folds = list(sgkf1.split(eligible, labels, groups))
            fold_of = {}
            for f_idx, (_, test_pos) in enumerate(folds):
                for pos in test_pos:
                    fold_of[eligible[pos]] = f_idx

            # Target ~70% train / ~15% val / ~15% test across folds
            n_train_folds = max(1, round(n_splits * 0.70))
            remaining = n_splits - n_train_folds
            n_val_folds = max(1, remaining // 2)
            # If n_splits == 10: 7 train, 1 val + half of fold 8 -> ~15% val, ~15% test
            if n_splits == 10:
                f8_groups = sorted({records[i]["duplicate_group_id"] for i in eligible if fold_of[i] == 8})
                random.Random(RANDOM_SEED).shuffle(f8_groups)
                f8_val_groups = set(f8_groups[: len(f8_groups) // 2])
                for idx in eligible:
                    f_idx = fold_of[idx]
                    if f_idx < 7:
                        records[idx]["final_split"] = "train"
                    elif f_idx == 7 or (f_idx == 8 and records[idx]["duplicate_group_id"] in f8_val_groups):
                        records[idx]["final_split"] = "val"
                    else:
                        records[idx]["final_split"] = "test"
            else:
                for idx in eligible:
                    f_idx = fold_of[idx]
                    if f_idx < n_train_folds:
                        records[idx]["final_split"] = "train"
                    elif f_idx < n_train_folds + n_val_folds:
                        records[idx]["final_split"] = "val"
                    else:
                        records[idx]["final_split"] = "test"
        else:
            for idx in eligible:
                records[idx]["final_split"] = "train"

    # Write outputs
    suffix = f"_subset_{args.limit}" if args.limit > 0 else ""
    df_out = pd.DataFrame([{k: v for k, v in r.items() if k not in ("boxes", "abs_image_path")} for r in records])
    df_out.to_csv(OUT_DIR / "manifests" / f"dfire_master_manifest{suffix}.csv", index=False)

    for sp in ("train", "val", "test"):
        sub_df = df_out[df_out["final_split"] == sp]
        sub_df.to_csv(OUT_DIR / "splits" / f"{sp}{suffix}.csv", index=False)

    with (OUT_DIR / "annotations" / f"dfire_normalized_boxes{suffix}.jsonl").open("w", encoding="utf-8") as f:
        for r in records:
            f.write(
                json.dumps(
                    {
                        "original_image_id": r["original_image_id"],
                        "original_filename": r["original_filename"],
                        "excluded": r["excluded"],
                        "final_split": r["final_split"],
                        "boxes": r["boxes"],
                    }
                )
                + "\n"
            )

    if validation_pairs:
        pd.DataFrame(validation_pairs).to_csv(
            OUT_DIR / "reports" / f"dedup_validation_candidates{suffix}.csv", index=False
        )

    # Visual samples
    sample_rows = [r for r in records if not r["excluded"] and r["category"] in ("fire_only", "smoke_only", "fire_and_smoke")]
    draw_sample_grid(sample_rows[:9], OUT_DIR / "samples" / f"dfire_samples_grid{suffix}.jpg")

    stats = {
        "total_images": len(records),
        "excluded_count": sum(1 for r in records if r["excluded"]),
        "exclusion_reasons": dict(Counter(r["exclusion_reason"] for r in records if r["excluded"])),
        "eligible_count": len(eligible),
        "unique_duplicate_groups_all": len({r["duplicate_group_id"] for r in records}),
        "unique_duplicate_groups_eligible": len({records[i]["duplicate_group_id"] for i in eligible}),
        "splits": dict(Counter(r["final_split"] for r in records)),
        "categories_eligible": dict(Counter(records[i]["category"] for i in eligible)),
    }
    (OUT_DIR / "reports" / f"curation_stats{suffix}.json").write_text(
        json.dumps(stats, indent=2), encoding="utf-8"
    )
    print("CURATION_STATS:", json.dumps(stats, indent=2), flush=True)


if __name__ == "__main__":
    main()
