"""Generate visual contact sheets for T2.0.1 manual quality review."""

from __future__ import annotations

import csv
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(r"c:\Users\yasha\OneDrive\Documents\IIST\SEM V\Minor")
PHASE2_DIR = ROOT / "Datasets" / "processed" / "phase2"
MANIFEST_PATH = PHASE2_DIR / "manifests" / "dfire_master_manifest.csv"
CANDIDATES_PATH = PHASE2_DIR / "reports" / "dedup_validation_candidates.csv"
SAMPLES_DIR = PHASE2_DIR / "samples"
DFIRE_ROOT = ROOT / "Datasets" / "raw" / "phase2" / "dfire"

SAMPLES_DIR.mkdir(parents=True, exist_ok=True)


def load_manifest_index() -> dict[str, dict[str, str]]:
    index: dict[str, dict[str, str]] = {}
    with MANIFEST_PATH.open("r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            index[row["original_filename"]] = row
    return index


def make_pair_sheet(
    pairs: list[dict[str, str]],
    manifest_idx: dict[str, dict[str, str]],
    out_path: Path,
    title: str,
    cols: int = 2,
) -> None:
    thumb_w, thumb_h = 220, 150
    pad = 12
    pair_w = thumb_w * 2 + 10
    cell_w = pair_w + pad
    cell_h = thumb_h + 36
    rows = (len(pairs) + cols - 1) // cols
    header_h = 34
    canvas = Image.new("RGB", (cols * cell_w + pad, header_h + rows * cell_h + pad), (20, 24, 32))
    draw = ImageDraw.Draw(canvas)
    draw.text((pad, 8), title, fill=(235, 240, 250))

    for i, p in enumerate(pairs):
        r = i // cols
        c = i % cols
        x0 = pad + c * cell_w
        y0 = header_h + r * cell_h
        img_a_name = p["image_a"]
        img_b_name = p["image_b"]
        for k, name in enumerate([img_a_name, img_b_name]):
            rel = manifest_idx[name]["relative_image_path"]
            img_path = DFIRE_ROOT / rel
            with Image.open(img_path) as im:
                im_rgb = im.convert("RGB").resize((thumb_w, thumb_h))
                canvas.paste(im_rgb, (x0 + k * (thumb_w + 6), y0))
        label = (
            f"#{i+1} {img_a_name[:-4]} vs {img_b_name[:-4]} | "
            f"pH={p['phash_dist']} cos={p['cosine_sim']} merged={p['merged']}"
        )
        color = (140, 230, 160) if p["merged"] == "True" else (255, 200, 120)
        draw.text((x0, y0 + thumb_h + 4), label[:72], fill=color)

    canvas.save(out_path, quality=88)


def make_overshoot_sheet(
    filenames: list[str],
    manifest_idx: dict[str, dict[str, str]],
    out_path: Path,
) -> None:
    thumb_w, thumb_h = 320, 240
    cols = 4
    rows = 2
    pad = 16
    cell_w = thumb_w + pad
    cell_h = thumb_h + 48
    header_h = 36
    canvas = Image.new("RGB", (cols * cell_w + pad, header_h + rows * cell_h + pad), (20, 24, 32))
    draw = ImageDraw.Draw(canvas)
    draw.text((pad, 8), "8 WEB Images with BBox > 1.0 Overshoot (Green = Clipped to [0,1])", fill=(235, 240, 250))

    for i, name in enumerate(filenames):
        r = i // cols
        c = i % cols
        x0 = pad + c * cell_w
        y0 = header_h + r * cell_h
        row = manifest_idx[name]
        img_path = DFIRE_ROOT / row["relative_image_path"]
        lbl_path = DFIRE_ROOT / row["relative_label_path"]
        with Image.open(img_path) as im:
            im_rgb = im.convert("RGB").resize((thumb_w, thumb_h))
            im_draw = ImageDraw.Draw(im_rgb)
            raw_lines = lbl_path.read_text(encoding="utf-8").strip().splitlines()
            overshoot_info = []
            for line in raw_lines:
                parts = line.split()
                cls_id, xc, yc, w, h = int(parts[0]), float(parts[1]), float(parts[2]), float(parts[3]), float(parts[4])
                x1 = max(0.0, xc - w / 2.0)
                y1 = max(0.0, yc - h / 2.0)
                x2 = min(1.0, xc + w / 2.0)
                y2 = min(1.0, yc + h / 2.0)
                im_draw.rectangle(
                    [x1 * thumb_w, y1 * thumb_h, x2 * thumb_w, y2 * thumb_h],
                    outline=(60, 255, 120) if cls_id == 0 else (255, 180, 50),
                    width=2,
                )
                if w > 1.0 or h > 1.0:
                    overshoot_info.append(f"c{cls_id} w={w:.3f} h={h:.3f}")
            canvas.paste(im_rgb, (x0, y0))
        draw.text((x0, y0 + thumb_h + 4), f"{name} ({row['width']}x{row['height']})", fill=(235, 240, 250))
        draw.text((x0, y0 + thumb_h + 20), "; ".join(overshoot_info)[:48], fill=(255, 200, 120))

    canvas.save(out_path, quality=90)


def main() -> None:
    manifest_idx = load_manifest_index()
    with CANDIDATES_PATH.open("r", encoding="utf-8", newline="") as f:
        candidates = list(csv.DictReader(f))

    merged = [c for c in candidates if c["merged"] == "True"]
    unmerged = [c for c in candidates if c["merged"] == "False"]

    # Pick 12 representative merged pairs evenly spaced across the sorted list
    step = max(1, len(merged) // 12)
    merged_sample = merged[::step][:12]

    make_pair_sheet(
        merged_sample,
        manifest_idx,
        SAMPLES_DIR / "dedup_merged_sample.jpg",
        f"Merged Dedup Sample (12 of {len(merged)} merged pairs)",
        cols=2,
    )
    make_pair_sheet(
        unmerged[:26],
        manifest_idx,
        SAMPLES_DIR / "dedup_unmerged_part1.jpg",
        f"Unmerged Dedup Candidates Part 1 (1-26 of {len(unmerged)})",
        cols=2,
    )
    make_pair_sheet(
        unmerged[26:],
        manifest_idx,
        SAMPLES_DIR / "dedup_unmerged_part2.jpg",
        f"Unmerged Dedup Candidates Part 2 (27-{len(unmerged)} of {len(unmerged)})",
        cols=2,
    )

    overshoot_8 = [
        "WEB10769.jpg",
        "WEB10770.jpg",
        "WEB10775.jpg",
        "WEB10821.jpg",
        "WEB11090.jpg",
        "WEB11598.jpg",
        "WEB11600.jpg",
        "WEB11606.jpg",
    ]
    make_overshoot_sheet(overshoot_8, manifest_idx, SAMPLES_DIR / "invalid_bbox_overshoot_8.jpg")
    print(f"Generated 4 contact sheets in {SAMPLES_DIR}")
    print(f"Candidates total={len(candidates)}, merged={len(merged)}, unmerged={len(unmerged)}")


if __name__ == "__main__":
    main()
