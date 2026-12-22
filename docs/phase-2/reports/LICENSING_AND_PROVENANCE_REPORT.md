# AMBER T2.0 — Dataset Licensing & Provenance Report

**Verification Date:** 2026-12-17

---

## 1. D-Fire (`Datasets/raw/phase2/dfire/`)

* **Upstream Source:** `https://github.com/gaia-solutions-on-demand/DFireDataset` (frozen archive retrieved from `https://huggingface.co/datasets/Stevebirth/fire-ulm-dfire/resolve/main/dfire_yolo_20261016.zip`).
* **Archive Checksum (`SHA256SUMS`):** `a128a072a0b17dc538c4c6660053fa37a5c29bbf6aef1c3b93885127adf51663`.
* **License Status:**
  * Main GAIA-compiled collection (`AoF*`, `WEB*`): **CC0 1.0 Universal** (with GAIA's explicit disclaimer that it does not claim copyright over third-party images).
  * **`PublicDataset`-prefixed images:** Official `README.md` explicitly warns these images originate from **HPWREN/FIgLib**, **FESB Wildfire Observers (Univ. of Split)**, and **FireNet**, and **retain their original providers' terms**.
* **T2.0 Policy Applied:** All `PublicDataset`-prefixed images are **excluded** (`excluded=True`, `final_split="excluded"`) from `train.csv`, `val.csv`, and `test.csv` while preserving their provenance in `dfire_master_manifest.csv`.

---

## 2. FASDD_CV (`Datasets/raw/phase2/fasdd_quarantine/`) — QUARANTINED

* **Metadata Retrieved:**
  * `datacite_10.57760_sciencedb.j00104.00103.json` (DataCite DOI metadata)
  * `github_openrsgis_FASDD_README.md` (`https://github.com/openrsgis/FASDD`)
* **Critical License Finding:**
  * Official DataCite metadata (`rightsList`) specifies **`CC BY-SA 4.0`** (`Creative Commons Attribution Share Alike 4.0 International`), **not** `CC BY 4.0` as reported by third-party mirrors.
  * `openrsgis/FASDD` GitHub repository has no `LICENSE` file (`HTTP 404`).
  * Underlying third-party web/surveillance image rights are not itemized in the DOI metadata.
* **T2.0 Decision:** **Kept quarantined; 0 images downloaded or included in the training corpus.**

---

## 3. FIRESENSE (`Datasets/raw/phase2/firesense/`)

* **Upstream Source:** Zenodo DOI `10.5281/zenodo.836749` (`fire_videos.1406.zip`, `smoke_videos.1407.zip`).
* **License:** **CC BY 4.0** (verified via Zenodo API metadata `license.id = "cc-by-4.0"`).
* **T2.0 Policy Applied:** Strictly separated as a **video-level external evaluation set** (`firesense_eval_manifest.csv`); never mixed into object-detection training.

---

## 4. Excluded Datasets (Not Downloaded)

* `BoWFire`, `FIgLib / HPWREN`, `FLAME (1/2/3)`, `Corsican Fire Database`, and `FASDD_RS` were **not** downloaded per T2.0 clearance rules.
