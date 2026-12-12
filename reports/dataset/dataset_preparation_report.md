# FloraGuard Dataset Preparation Report

Version: 1.0
Date: 2025
Prepared by: Automated pipeline + human-action tracking

---

## 1. Starting Dataset

| Item | Value |
|---|---|
| Source directory | `data/rose/source/` |
| Total images on disk | 400 |
| Classes with images | 4 (healthy, black_spot, downy_mildew, powdery_mildew) |
| Classes with zero images | 3 (spider_mite, thrips, grey_mould — .gitkeep only) |
| Image format | JPEG, 1024×1024 px |
| Source | Multifaceted Rose Leaf Disease Dataset v3, MD Hasan Ahmad, Mendeley Data |
| Source URL | https://data.mendeley.com/datasets/8jtfk9szbg/3 |
| Licence | CC BY 4.0 |
| Manifest | `data/rose/source_manifest.csv` (400 rows) |
| Backup created | `data/rose/source_v1/` + `data/rose/source_manifest_v1.csv` |

---

## 2. Images Retained

**400 images remain in `data/rose/source/`. No images were deleted by this pipeline.**

All 400 images pass format, dimension, and corruption checks (confirmed by
prior `dataset_tools.py validate` run). No images were removed automatically.

Images involved in unresolved duplicate pairs or pending review are retained
on disk but are **excluded from training** until human decisions are made.

---

## 3. Images Excluded from Training (Pending Human Decision)

The following images are present on disk but must NOT enter a split manifest
until the specified human action is completed.

### 3a. Cross-class near-duplicate pair (label review required)

| File | Class | SHA-256 | Hamming to pair |
|---|---|---|---:|
| `source/black_spot/Black Spot_2288.jpg` | black_spot | `6fff225ae...` | 2 |
| `source/healthy/Fresh Leaf_3115.JPG` | healthy | `d48c57ba8...` | 2 |

**Status: HUMAN_ACTION_REQUIRED**
These two images are perceptually near-identical (dHash hamming distance = 2)
but carry different class labels. One label is likely wrong. Neither image
may enter training until a human visually inspects both and determines:
- Which label is correct
- Whether the incorrectly labelled image should be removed

### 3b. Same-class near-duplicate pairs in powdery_mildew (8 pairs, 16 images)

| File A | File B | Hamming | Status |
|---|---|---:|---|
| POWDERY_MILDEW_141.jpg | r_371.jpg | 0 | HUMAN_ACTION_REQUIRED |
| POWDERY_MILDEW_37.jpg | r_171.jpg | 0 | HUMAN_ACTION_REQUIRED |
| POWDERY_MILDEW_4.jpg | r_561.jpg | 1 | HUMAN_ACTION_REQUIRED |
| r_1.jpg | rr_34.jpg | 1 | HUMAN_ACTION_REQUIRED |
| r_161.jpg | r_471.jpg | 0 | HUMAN_ACTION_REQUIRED |
| r_221.jpg | rr_124.jpg | 5 | HUMAN_ACTION_RECOMMENDED |
| r_321.jpg | rr_54.jpg | 2 | HUMAN_ACTION_REQUIRED |
| r_481.jpg | r_661.jpg | 1 | HUMAN_ACTION_REQUIRED |

For pairs with hamming ≤ 2: likely same capture session. Human must visually
confirm and remove one image from each pair.
For r_221.jpg / rr_124.jpg (hamming=5): may be genuinely distinct. Human
visual confirmation recommended before setting `duplicate_status=reviewed_distinct`.

**None of these 16 images may enter training until resolved.**

### 3c. All 400 images — watermark/rights not yet visually confirmed

All 400 images have `watermark_status=not_assessed` or `review_required`
in the manifest. The split gate in `dataset_tools.py` requires one of:
`not_present`, `rights_cleared`, or `not_applicable`.

**Programmatic finding:** Zero images have a non-empty EXIF Copyright tag.
This is a positive signal. The CC BY 4.0 licence is documented for all 400.

**However:** Visual watermark inspection has not been performed. The CC BY 4.0
licence covers the dataset as published but does not automatically clear
rights to any third-party watermarked content embedded in individual images.

**Status: HUMAN_ACTION_REQUIRED for all 400 images.**

### 3d. 102 images with review_status=pending_review

102 manifest rows have `review_status=pending_review`. These include:
- The 18 near-duplicate images (overlap with 3b above)
- The powdery_mildew class-level provenance review set
- Additional images flagged during prior validation

**Status: HUMAN_ACTION_REQUIRED for each pending image.**

---

## 4. Duplicate Decisions

| Pair | Hamming | Exact duplicate | Cross-class | Determination | Action |
|---|---:|---|---|---|---|
| Black Spot_2288 / Fresh Leaf_3115 | 2 | No | YES | NEAR_DUPLICATE_CROSS_CLASS_LABEL_REVIEW | HUMAN REQUIRED |
| POWDERY_MILDEW_141 / r_371 | 0 | No | No | NEAR_DUPLICATE_SAME_CLASS_LIKELY_SAME_CAPTURE | HUMAN REQUIRED |
| POWDERY_MILDEW_37 / r_171 | 0 | No | No | NEAR_DUPLICATE_SAME_CLASS_LIKELY_SAME_CAPTURE | HUMAN REQUIRED |
| POWDERY_MILDEW_4 / r_561 | 1 | No | No | NEAR_DUPLICATE_SAME_CLASS_LIKELY_SAME_CAPTURE | HUMAN REQUIRED |
| r_1 / rr_34 | 1 | No | No | NEAR_DUPLICATE_SAME_CLASS_LIKELY_SAME_CAPTURE | HUMAN REQUIRED |
| r_161 / r_471 | 0 | No | No | NEAR_DUPLICATE_SAME_CLASS_LIKELY_SAME_CAPTURE | HUMAN REQUIRED |
| r_221 / rr_124 | 5 | No | No | PERCEPTUALLY_SIMILAR_SAME_CLASS_REVIEW | HUMAN RECOMMENDED |
| r_321 / rr_54 | 2 | No | No | NEAR_DUPLICATE_SAME_CLASS_LIKELY_SAME_CAPTURE | HUMAN REQUIRED |
| r_481 / r_661 | 1 | No | No | NEAR_DUPLICATE_SAME_CLASS_LIKELY_SAME_CAPTURE | HUMAN REQUIRED |

**Method: COMPLETED_BY_CODE** — SHA-256 and dHash computed for all 9 pairs.
No images were deleted. All decisions requiring removal are flagged for human action.

---

## 5. Watermark/Rights Decisions

| Finding | Value | Method |
|---|---|---|
| Images with EXIF Copyright tag | 0 of 400 | COMPLETED_BY_CODE |
| Images with EXIF Artist tag | 0 of 400 | COMPLETED_BY_CODE |
| Source licence documented | CC BY 4.0 for all 400 | VERIFIED_FROM_SOURCE_DOCUMENTATION |
| source_verified=true in manifest | 400 of 400 | VERIFIED_FROM_SOURCE_DOCUMENTATION |
| Visual watermark inspection performed | 0 of 400 | REQUIRES_HUMAN_REVIEW |
| Images currently passing rights gate | 0 of 400 | — |

**The absence of EXIF copyright tags is a positive signal.** It means no
camera or editing software embedded a copyright claim in the file metadata.
It does not mean no visible watermark exists in the pixel data.

**All 400 images require human visual inspection before watermark_status
can be set to `not_present`, `rights_cleared`, or `not_applicable`.**

Priority order for watermark review:
1. powdery_mildew (100 images — flagged `review_required` in manifest)
2. healthy (100 images — flagged `not_assessed`)
3. black_spot (100 images — flagged `not_assessed`)
4. downy_mildew (100 images — flagged `not_assessed`)

---

## 6. Pending-Review Decisions

| Category | Count | Resolution |
|---|---:|---|
| Near-duplicate images (overlap with §4) | 18 | HUMAN_ACTION_REQUIRED |
| powdery_mildew class-level review | ~84 | HUMAN_ACTION_REQUIRED |
| Total pending_review rows | 102 | HUMAN_ACTION_REQUIRED |

**No pending_review rows were automatically converted to source_documented.**
Automatic conversion would bypass the review gate and is not permitted.

Each pending image requires a human to:
1. Open the image visually
2. Confirm it shows the labelled condition on a rose plant part
3. Confirm no quality or labelling concern exists
4. Set `review_status=source_documented` or `review_status=rejected`

---

## 7. New Datasets Investigated

| Dataset | Platform | Relevant class | Investigated |
|---|---|---|---|
| ISPGULDisease_RoseDiseaC8TTV | Kaggle | grey_mould | YES |
| PlantVillage | Kaggle/TF | grey_mould | YES |
| Mendeley 7z67nyc57w/1 (FlowerNet) | Mendeley | grey_mould | YES |
| Mendeley mdtpp2cmj4/1 | Mendeley | spider_mite/thrips | YES |
| Rose Insect Dataset | Kaggle | spider_mite | YES |
| iNaturalist/GBIF | Web | spider_mite/thrips | YES |
| EPPO Global Database | Web | thrips | YES |
| Mendeley 8jtfk9szbg/3 "Insect hole" | Mendeley | spider_mite/thrips | YES |
| Zenodo (general search) | Zenodo | all three | YES |

---

## 8. New Datasets Accepted

**None.** No new dataset was imported. Every candidate either:
- Had an insufficient or unclear licence
- Lacked species-level label evidence for the target class
- Did not contain Rosa images
- Required written permission not yet obtained

---

## 9. New Datasets Rejected

| Dataset | Reason |
|---|---|
| PlantVillage | No Rosa species — dataset covers tomato, potato, apple etc. |
| Mendeley 8jtfk9szbg/3 "Insect hole" | Physical symptom label; no spider mite or thrips species confirmation |
| Mendeley mdtpp2cmj4/1 "Insects Infected" | Generic composite label; no species confirmation |
| Rose Insect Dataset (Kaggle) "Spider" | Spider (Araneae) ≠ spider mite (Tetranychidae); different taxonomy |
| Mendeley 7z67nyc57w/1 | Does not include grey_mould, spider_mite, or thrips classes |

---

## 10. Licence/Provenance Evidence

### Existing 400 images (Mendeley 8jtfk9szbg/3)

| Field | Value |
|---|---|
| Licence | CC BY 4.0 |
| DOI | https://doi.org/10.17632/8jtfk9szbg.3 |
| Creator | MD Hasan Ahmad, Daffodil International University |
| Published | 11 August 2025 (Version 3) |
| Label support | source_documented (creator-reported expert cooperation) |
| Independent expert review | Not independently performed by FloraGuard |
| Augmentation status | original (all 400 images from original-image folders) |
| EXIF copyright tags | None found in any of the 400 images |

### ISPGULDisease_RoseDiseaC8TTV (grey_mould candidate)

| Field | Value |
|---|---|
| Licence | "Other (specified in description)" |
| Permission status | NOT OBTAINED |
| Action | Contact creator before any use |

### iNaturalist/GBIF (spider_mite/thrips candidate)

| Field | Value |
|---|---|
| Licence | Varies per observation (CC BY, CC BY-NC, CC0) |
| Permission status | Per-observation check required |
| Action | Systematic export + licence filter + expert review |

---

## 11. Verified Images Per Class

| Class | Images on disk | Format valid | No corruption | Passes all split gates now |
|---|---:|---|---|---|
| `healthy` | 100 | YES | YES | NO (watermark + review pending) |
| `spider_mite` | 0 | — | — | NO (missing) |
| `thrips` | 0 | — | — | NO (missing) |
| `powdery_mildew` | 100 | YES | YES | NO (watermark + review + duplicates pending) |
| `downy_mildew` | 100 | YES | YES | NO (watermark + review pending) |
| `grey_mould` | 0 | — | — | NO (missing) |
| `black_spot` | 100 | YES | YES | NO (watermark + review + cross-class dup pending) |
| **Total** | **400** | | | **0 pass all gates** |

---

## 12. Remaining Class Gaps

| Class | Current verified | Required | Gap | Acquisition path |
|---|---:|---:|---:|---|
| `spider_mite` | 0 | 100 | 100 | iNaturalist/GBIF export + expert review, or field collection |
| `thrips` | 0 | 100 | 100 | iNaturalist/GBIF export + expert review, or field collection |
| `grey_mould` | 0 | 100 | 100 | Kaggle ISPGULDisease (permission required) or field collection |

---

## 13. Human Actions Required

The following actions cannot be completed by code and must be performed
by a human before training can proceed.

### URGENT — Cross-class near-duplicate (label error risk)

**Action:** Open both files visually:
- `data/rose/source/black_spot/Black Spot_2288.jpg`
- `data/rose/source/healthy/Fresh Leaf_3115.JPG`

Determine which label is correct. Remove the incorrectly labelled file
from `data/rose/source/<class>/` and delete its row from
`data/rose/source_manifest.csv`. Update `dataset_change_log.csv`.

---

### HIGH PRIORITY — Same-class near-duplicates in powdery_mildew (8 pairs)

**Action:** Open each pair visually. For each:
- If same image: remove one, delete its manifest row
- If genuinely distinct: set `duplicate_status=reviewed_distinct` for both rows

Pairs to review (in priority order by hamming distance):
1. POWDERY_MILDEW_141.jpg vs r_371.jpg (hamming=0)
2. POWDERY_MILDEW_37.jpg vs r_171.jpg (hamming=0)
3. r_161.jpg vs r_471.jpg (hamming=0)
4. POWDERY_MILDEW_4.jpg vs r_561.jpg (hamming=1)
5. r_1.jpg vs rr_34.jpg (hamming=1)
6. r_481.jpg vs r_661.jpg (hamming=1)
7. r_321.jpg vs rr_54.jpg (hamming=2)
8. r_221.jpg vs rr_124.jpg (hamming=5)

---

### HIGH PRIORITY — Watermark visual inspection (400 images)

**Action:** Open each image. Confirm no visible watermark or text overlay.
Update `watermark_status` in `source_manifest.csv`:
- `not_present` — no watermark visible
- `rights_cleared` — watermark present but cleared under CC BY 4.0
- Remove image if watermark present and rights not cleared

Start with powdery_mildew (100 images flagged `review_required`).

---

### HIGH PRIORITY — Pending review resolution (102 images)

**Action:** Open each `review_status=pending_review` image. Confirm it
shows the labelled condition on a rose plant part with no quality concern.
Set `review_status=source_documented` or `review_status=rejected`.
Remove rejected images and delete their manifest rows.

---

### REQUIRED — Acquire images for three missing classes

**grey_mould:**
1. Contact ISPGULDisease_RoseDiseaC8TTV creator on Kaggle for permission
2. If permission granted: download, verify, add to manifest
3. If denied: organise field collection with plant pathologist

**spider_mite:**
1. Export research-grade Tetranychus urticae on Rosa from GBIF/iNaturalist
2. Filter for CC BY or CC0 licence
3. Have acarologist review a sample (≥20%) to confirm identification quality
4. Add accepted images to manifest with full provenance

**thrips:**
1. Export research-grade Thysanoptera on Rosa from GBIF/iNaturalist
2. Same process as spider_mite

---

### REQUIRED — Re-run validation after all above actions complete

```powershell
python dataset_tools.py validate `
  --data-dir data/rose/source `
  --output-dir reports/dataset
```

Confirm: 7 classes populated, 0 unresolved near-duplicates,
0 pending-review rows, 0 watermark-unresolved rows.

---

### REQUIRED — Create split manifest (only after validation passes)

```powershell
python dataset_tools.py split `
  --data-dir data/rose `
  --source-dir data/rose/source `
  --source-manifest data/rose/source_manifest.csv `
  --output data/rose/split_manifest.csv `
  --seed 42
```

---

### REQUIRED — Train model (only after split manifest exists)

```powershell
python train_model.py `
  --data-dir data/rose `
  --output-dir models `
  --version v1 `
  --dataset-version rose-data-1 `
  --seed 42 `
  --epochs 30 `
  --batch-size 32 `
  --confidence-threshold 0.60 `
  --activate
```

---

## 14. Split Readiness

**NOT READY.**

`data/rose/split_manifest.csv` does not exist.

Blockers preventing split creation:
1. Three classes have zero images (spider_mite, thrips, grey_mould)
2. All 400 images have unresolved watermark_status
3. 102 images have pending_review status
4. 18 images have unresolved duplicate_status
5. 1 cross-class near-duplicate pair has unresolved label

---

## 15. Training Readiness

**NOT READY.**

No split manifest exists. No `.keras` model file exists.
Training cannot and must not proceed until all blockers in §14 are resolved.

**DO NOT train a 4-class placeholder model.** A model trained on 4 of 7
classes would not fulfil the FloraGuard specification and would produce
misleading confidence scores for the 3 missing classes.

---

## 16. Exact Next Action

**The single most important next action is:**

> Open `data/rose/source/black_spot/Black Spot_2288.jpg` and
> `data/rose/source/healthy/Fresh Leaf_3115.JPG` side by side.
> Determine which label is correct. Remove the wrong one.
> Update `source_manifest.csv` and `dataset_change_log.csv`.

This is the highest-risk item because it is a potential label error
affecting two different classes. It must be resolved before any other
review work proceeds.

After that, work through the watermark review, pending review, and
same-class duplicate resolution in parallel. Then acquire images for
the three missing classes.

---

## Deliverables Produced by This Pipeline Run

| File | Status | Method |
|---|---|---|
| `data/rose/source_v1/` | CREATED | COMPLETED_BY_CODE |
| `data/rose/source_manifest_v1.csv` | CREATED | COMPLETED_BY_CODE |
| `scripts/analyse_duplicates.py` | CREATED | COMPLETED_BY_CODE |
| `scripts/analyse_watermarks.py` | CREATED | COMPLETED_BY_CODE |
| `reports/dataset/duplicate_analysis.json` | CREATED | COMPLETED_BY_CODE |
| `reports/dataset/duplicate_analysis.md` | CREATED | COMPLETED_BY_CODE |
| `reports/dataset/watermark_analysis.json` | CREATED | COMPLETED_BY_CODE |
| `reports/dataset/watermark_analysis.md` | CREATED | COMPLETED_BY_CODE |
| `reports/dataset/dataset_change_log.csv` | CREATED | COMPLETED_BY_CODE |
| `reports/dataset/labeling_protocol.md` | CREATED | COMPLETED_BY_CODE |
| `reports/dataset/data_acquisition_plan.md` | CREATED | COMPLETED_BY_CODE |
| `reports/dataset/dataset_preparation_report.md` | CREATED | COMPLETED_BY_CODE |
| `data/rose/split_manifest.csv` | NOT CREATED | BLOCKED — dataset not ready |
| `models/floraguard_v1.keras` | NOT CREATED | BLOCKED — no split manifest |
