# AMBER T2.0 — Dataset Acquisition & Annotation Inspection Report

**Date:** 2026-12-21

---

## 1. Acquired Datasets & Checksums

1. **D-Fire (`Datasets/raw/phase2/dfire/dfire_yolo_20261016.zip`)**
   * **Source:** `https://huggingface.co/datasets/Stevebirth/fire-ulm-dfire/resolve/main/dfire_yolo_20261016.zip` (frozen archive of `gaia-solutions-on-demand/DFireDataset`).
   * **Verified SHA-256:** `a128a072a0b17dc538c4c6660053fa37a5c29bbf6aef1c3b93885127adf51663` (`3,135,725,922` bytes).
   * **Total Images:** `21,527` (`WEB`: 11,807; `AoF`: 8,384; `PublicDataset`: 1,336).
   * **Formats & Dimensions:** `JPEG` (`21,473`), `PNG` (`54`), `0` corrupt images. Width `162–4288` px (median `1061`), Height `142–2848` px (median `700`).
   * **Class Mapping:** `0=smoke`, `1=fire` (YOLO normalized `.txt`, empty `.txt` for negative images).

2. **FIRESENSE (`Datasets/raw/phase2/firesense/`)**
   * **Source:** Zenodo DOI `10.5281/zenodo.836749` (`CC BY 4.0`).
   * `smoke_videos.1407.zip`: `197,589,846` bytes, verified MD5 `5ee6bc867c4a9332b4e75f308c26fc23`.
   * `fire_videos.1406.zip`: `622,675,803` bytes, verified MD5 `7cfe8286cc4b45193149186bf67ea00d`.
   * **Videos:** `49 / 49` readable (`fire_positive=11`, `fire_negative=16`, `smoke_positive=13`, `smoke_negative=9`), durations `1.87s–189.12s` (mean `35.76s`), video-level labels only.

3. **FASDD_CV (`Datasets/raw/phase2/fasdd_quarantine/`) — QUARANTINED**
   * Metadata only (`datacite_10.57760_sciencedb.j00104.00103.json`, `github_openrsgis_FASDD_README.md`). Excluded from training due to `CC BY-SA 4.0` ShareAlike terms and unitemized source-image rights.

---

## 2. Exclusions & Annotation Repairs (Never Silently Discarded)

* **Total Excluded from D-Fire:** **`1,353`** (`6.29%`)
  * `1,336` — `third_party_PublicDataset_unverified_provider_terms` (`PublicDataset`-prefixed images from HPWREN/FESB/FireNet).
  * `17` — `invalid_annotation:zero_area_bbox` (YOLO annotations with `w=0.0` or `h=0.0`, unrepairable).
* **Repaired Annotations (Preserving Raw Files):** **`8`** `WEB*` images (`WEB10769`, `WEB10770`, `WEB10775`, `WEB10821`, `WEB11090`, `WEB11598`, `WEB11600`, `WEB11606`) had slight `> 1.0` bounding-box overshoots (`1.0028`–`1.0563`). Clipped `[0, 1]` YOLO labels are stored separately in `Datasets/processed/phase2/annotations/repaired_labels/` with a full audit trail in `Datasets/processed/phase2/annotations/annotation_repair_audit.csv`; original raw `.txt` files remain unmodified.
* **Visual Sample Grids:** `samples/dfire_samples_grid.jpg`, `samples/dedup_merged_sample.jpg`, `samples/dedup_unmerged_part1.jpg`, `samples/dedup_unmerged_part2.jpg`, `samples/invalid_bbox_overshoot_8.jpg`.
