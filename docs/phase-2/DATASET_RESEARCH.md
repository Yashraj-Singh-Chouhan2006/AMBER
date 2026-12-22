# AMBER Phase 2 — Fire & Smoke Dataset Research (Second-Pass Audit)

**Verification Date:** 2026-12-17  
**Status:** Research & Audit Only (No datasets downloaded; Phase 1 untouched)  
**Scope:** Dataset licensing, annotation structure, leakage risks, and suitability for visible fire & smoke detection.

---

## 1. Candidate Dataset Comparison & License Verification

*Note: Dataset licenses govern the images/annotations only; pretrained model weights and training frameworks have separate licenses (documented in [MODEL_RESEARCH.md](MODEL_RESEARCH.md)).*

| Dataset | Official Source / Publication | Verified Dataset License & Restrictions | Formats | Native Annotations | Classes | Verified Size | Availability | Suitability for AMBER |
|---|---|---|---|---|---|---|---|---|
| **D-Fire** | `gaia-solutions-on-demand/DFireDataset` (GitHub / Kaggle) | **CC0 1.0 Universal** for the GAIA-compiled collection; **HOWEVER**, official `README.md` warns that `PublicDataset`-prefixed images (from HPWREN/FIgLib, FESB Wildfire Observers, and FireNet) **retain their original providers' terms**. **Not unrestricted as a whole.** | Still images (`.jpg`) | YOLO `.txt` normalized bounding boxes | `fire`, `smoke`, `none` (background) | **21,527 images** (~1,164 fire-only, ~5,867 smoke-only, ~4,658 fire+smoke, ~9,838 negative) | Direct download | **Conditional:** Suitable for academic research once `PublicDataset`-prefixed rows are audited for provenance and filtered/attributed per provider terms. |
| **FASDD** (`FASDD_CV`, `FASDD_UAV`, `FASDD_RS`) | Wang et al. (2025) / `openrsgis/FASDD` (GitHub) / Science Data Bank (`10.57760/sciencedb.j00104.00103`) | Science Data Bank metadata states **CC BY 4.0** (covering sharing/adaptation/redistribution of the compiled dataset & annotations with citation). **Unresolved:** Underlying third-party web/surveillance image source rights are not individually itemized in the DOI metadata; verify downloadable ScienceDB metadata/README before redistribution. | Still images | YOLO, Pascal VOC, MS COCO, TDML | `fire` (flame), `smoke`, negative | **122,634 total** (`FASDD_CV`: 95,314; `FASDD_UAV`: 25,097; `FASDD_RS`: 2,223; 186,226 boxes) | Direct download | **Conditional (`FASDD_CV`):** Cleared for academic prototyping under CC BY 4.0; underlying source-image rights remain unverified for external redistribution. |
| **FIRESENSE** | Grammalidis et al., EU FP7 FIRESENSE, Zenodo (`10.5281/zenodo.836749`) | **CC BY 4.0** | Video clips | **Video-level / clip-level labels ONLY** (no native frame-level labels or bounding boxes) | Flame (11 pos, 16 neg), Smoke (13 pos, 9 neg) | **49 videos** | Direct download (Zenodo) | **Video-level external eval only:** Cannot be used for object-detection mAP without manual frame/box annotation. |
| **BoWFire** | GBDI / Bitbucket (`bitbucket.org/gbdi/bowfire-dataset`) | **Unverified upstream license** in original Bitbucket repo (third-party Roboflow mirrors claim CC BY 4.0, but upstream terms must be verified before redistribution) | Still images | Pixel masks / image-level labels | Fire, non-fire confounders | Small benchmark (~226 stills) | Mirror / Kaggle | **Optional confounder check only:** Exclude from training; verify upstream terms before formal benchmarking. |
| **FIgLib / HPWREN** | UC San Diego HPWREN (`hpwren.ucsd.edu`) | **HPWREN Data Use & Licensing** (academic attribution required; **separate permission required for commercial use**) | 60s time-series frames | Sequence/frame-level ignition labels (no native full-archive bounding boxes) | Fire / smoke / non-fire | ~25,000 images (`1536×2048` / `2048×3072`) | Public portal | **Moderate (future temporal eval):** Lacks native boxes; commercial-use restrictions on raw HPWREN. |
| **FLAME (1/2/3)** | Northern Arizona Univ. (NAU) | **Institutional / CC BY or CC BY-NC-ND** (varies by release; **exact release license must be verified per version**) | UAV RGB + Thermal (IR) videos & frames | Frame classification & segmentation masks | Fire / no-fire / thermal | Thousands of UAV frames | Institutional portal | **Excluded for Phase 2:** UAV nadir thermal+RGB mismatch; no smoke bounding boxes. |
| **Corsican Fire Database** | Univ. of Corsica UMR CNRS 6134 SPE | **Non-commercial academic license** (requires registration + signed agreement; **no redistribution or modification**) | RGB + NIR sequences | Binary fire masks, smoke % metadata | Fire masks + smoke % | ~500+ pairs (behind registration) | Restricted (registration) | **Excluded:** Non-commercial restriction and segmentation-only format. |

---

## 2. Dataset Leakage Audit (`D-Fire` + `FASDD_CV`)

* **Confirmed Leakage Vectors:**
  1. `D-Fire` incorporates frames extracted from HPWREN/FIgLib sequences and surveillance videos.
  2. `FASDD_CV` contains sequential frames from continuous fire/smoke videos and overlaps conceptually with public web/surveillance fire collections.
  3. **Why `pHash` alone is insufficient:** Perceptual hashing (`pHash`/`dHash`) catches near-identical frames or slight re-encodings, **but misses**: (a) zoomed/cropped variants of the same scene, (b) camera pan/tilt or smoke-plume progression across 10–60 seconds of the same video, and (c) mirror/flip or brightness-shifted duplicates.
* **Mandatory Reproducible Deduplication & Grouping Pipeline (T2.0):**
  1. **Exact Deduplication:** Compute `SHA-256` on raw image bytes to remove byte-identical duplicates while preserving provenance.
  2. **Perceptual Deduplication (Provisional Threshold):** Compute `pHash` + `dHash` (provisional Hamming distance `<= 6`).
  3. **Embedding Similarity Clustering (Provisional Threshold):** Extract frozen image embeddings (e.g., `MobileNetV3` or `CLIP` visual features) and link candidate pairs above a provisional cosine similarity threshold (`>= 0.92`) within and across `D-Fire` ↔ `FASDD_CV`.
  4. **Threshold Calibration via Manual Audit:** `pHash <= 6` and cosine `>= 0.92` are **provisional heuristics, not scientifically established constants**. During T2.0, sample and manually inspect candidate duplicate and boundary non-duplicate pairs (e.g., `pHash` 4–10, cosine `0.85–0.96`) to calibrate thresholds with measured precision/false-merge rates before freezing the split.
  5. **Independent Source / Video Grouping:** Parse source prefixes, video IDs, and `PublicDataset` / HPWREN camera+date tokens **independently of visual similarity** so all frames from the same recording session or provider subset share a `duplicate_group_id` even when smoke evolves across frames.
  6. **Provenance & License Filtering:** Store an immutable manifest (`image_id`, `source_dataset`, `original_filename`, `provider_prefix`, `license_tag`, `sha256`, `phash`, `duplicate_group_id`, `original_annotations`, `split`) so third-party `PublicDataset` subsets in D-Fire can be audited, attributed, or excluded if needed without modifying raw files.

*Note: Leakage is not claimed to be eliminated yet; the actual duplicate/overlap rate will be measured and reported in T2.0 once `D-Fire` and `FASDD_CV` are inspected.*
