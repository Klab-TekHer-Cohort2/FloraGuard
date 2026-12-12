# FloraGuard Dataset Status Report

Generated: 2026-11-30
Validation command: `python dataset_tools.py validate --data-dir data/rose/source --output-dir reports/dataset`

---

## 1. Datasets Successfully Obtained

| # | Dataset Name | Source URL | Licence | Original Images Reported | Images Imported to This Project |
|---|---|---|---|---:|---:|
| 1 | Multifaceted Rose Leaf Disease Dataset for AI-Driven Plant Pathology v3 | https://data.mendeley.com/datasets/8jtfk9szbg/3 | CC BY 4.0 | 13,306 | 400 |
| 2 | FlowerNet / RoseNet | https://data.mendeley.com/datasets/7z67nyc57w/1 | CC BY 4.0 | 917 | 0 (not imported; v3 above already covers Black Spot, Downy Mildew, Healthy with larger counts) |
| 3 | Rose Leaf Disease Detection Dataset | https://data.mendeley.com/datasets/mdtpp2cmj4/1 | CC BY 4.0 | 2,048 | 0 (see §4 for class-mapping analysis) |

All three Mendeley URLs were verified live on 2026-11-30 and returned accessible dataset pages.

---

## 2. Source URLs

- **Mendeley 8jtfk9szbg/3** — https://data.mendeley.com/datasets/8jtfk9szbg/3  
  DOI: https://doi.org/10.17632/8jtfk9szbg.3  
  Creator: MD Hasan Ahmad, Daffodil International University  
  Published: 11 August 2025 (Version 3)

- **Mendeley 7z67nyc57w/1** — https://data.mendeley.com/datasets/7z67nyc57w/1  
  DOI: https://doi.org/10.17632/7z67nyc57w.1  
  Creator: Aditya Rajbongshi et al., NITER  
  Published: 12 April 2022

- **Mendeley mdtpp2cmj4/1** — https://data.mendeley.com/datasets/mdtpp2cmj4/1  
  DOI: https://doi.org/10.17632/mdtpp2cmj4.1  
  Creator: Mayen Uddin Mojumdar et al., Daffodil International University  
  Published: 28 November 2024

---

## 3. Licences

All three datasets are published under **CC BY 4.0** (Creative Commons Attribution 4.0 International).

The CC BY 4.0 licence is verified in the Mendeley/DataCite record pages for each dataset.
Attribution is required. The CC BY 4.0 licence covers the dataset as published by its creator.
Rights to any third-party embedded watermarked or syndicated material within individual images
are NOT automatically resolved by the dataset licence. Per-image watermark review remains
outstanding for the imported 400 images (see §8).

---

## 4. Class Mapping Analysis

### Applied mappings (evidence-backed)

| Source Label | Source Dataset | Mapped Class | Basis | Verdict |
|---|---|---|---|---|
| `Black Spot` | Mendeley 8jtfk9szbg/3 | `black_spot` | Source-documented rose-leaf class; creator describes Diplocarpon rosae black-spot lesions. Classification prepared with subject-matter-expert cooperation (source states this explicitly). | **ACCEPTED** |
| `Downy Mildew` | Mendeley 8jtfk9szbg/3 | `downy_mildew` | Source-documented rose-leaf class; creator describes downy mildew on Rosa. Expert cooperation stated. | **ACCEPTED** |
| `Fresh Leaf` / `Fresh leaves` | Mendeley 8jtfk9szbg/3 | `healthy` | Source-documented healthy/disease-free leaf class. | **ACCEPTED** |
| `Powdery Mildew` | Mendeley 8jtfk9szbg/3 | `powdery_mildew` | Source-documented rose-leaf class; creator describes powdery mildew on Rosa. Expert cooperation stated. | **ACCEPTED** |

### Rejected mappings (insufficient evidence)

| Source Label | Source Dataset | Proposed Target Class | Reason for Rejection |
|---|---|---|---|
| `Insect hole` | Mendeley 8jtfk9szbg/3 | `spider_mite` | "Insect hole" describes a physical leaf symptom (holes), not a confirmed spider-mite infestation. The source provides no species-level identification of the insect responsible. Spider mite damage presents as stippling/webbing on leaf undersides, not holes. NOT MAPPED. |
| `Insect hole` | Mendeley 8jtfk9szbg/3 | `thrips` | Thrips damage appears as silvery/brown petal streaks and distorted buds, not generic leaf holes. Mapping not supported by source documentation. NOT MAPPED. |
| `Insects Infected` | Mendeley mdtpp2cmj4/1 | `spider_mite` | "Insects Infected" is a generic composite label. The source description does not identify the specific pest species. Spider mite (Tetranychus urticae) is an arachnid, not an insect; a generic "insects infected" class cannot be evidence of spider mite specifically. NOT MAPPED. |
| `Insects Infected` | Mendeley mdtpp2cmj4/1 | `thrips` | Same reasoning. Generic "Insects Infected" does not confirm Thysanoptera/thrips. NOT MAPPED. |
| `Insect Infested` | Mendeley sfxcjwf6cb/1 | `spider_mite` or `thrips` | Same reasoning. No species-level documentation. NOT MAPPED. |
| `Leaf Hole` | Mendeley 9g668bfhy5/3 | `spider_mite` or `thrips` | Physical symptom label (leaf holes), not a named pest. NOT MAPPED. |
| `Dry Leaf` | Mendeley 9g668bfhy5/3 | `grey_mould` | "Dry Leaf" describes a physical appearance. Grey mould (Botrytis cinerea) is a specific fungal disease; dry/desiccated leaves can have many causes. The source provides no mycological confirmation. NOT MAPPED. |

### Summary of class-mapping decisions for all three requested sources

**A. FlowerNet / RoseNet (Mendeley 7z67nyc57w/1)**  
Classes verified: Black Spot, Downy Mildew, Fresh/Healthy.  
All three are valid mappings to `black_spot`, `downy_mildew`, and `healthy`.  
Decision: Not imported into the active source/ folders because the already-imported v3 dataset (8jtfk9szbg/3) covers the same classes with a larger original-image count. Importing additional images from this source could be done in a future round to increase black_spot, downy_mildew, or healthy counts, subject to full provenance review (checksum, watermark, duplicate check).

**B. Rose Leaf Disease Detection Dataset (Mendeley mdtpp2cmj4/1)**  
Classes verified: Black Spot (432 originals), Downy Mildew (390 originals), Insects Infected (431 originals), Healthy (795 originals).  
Valid mappings: Black Spot → `black_spot`; Downy Mildew → `downy_mildew`; Healthy → `healthy`.  
"Insects Infected": NOT MAPPED to `spider_mite` or `thrips` (see rejection table above).  
Decision: Not imported. The three mappable classes overlap with our existing imports. If additional images are needed for those classes, this dataset is a candidate — but each image would require provenance review before import.

**C. Multifaceted Rose Leaf Disease Dataset v3 (Mendeley 8jtfk9szbg/3)**  
Classes imported: Black Spot (100), Downy Mildew (100), Fresh Leaf (100), Powdery Mildew (100).  
Classes not imported: Insect hole (2,360), Rose mosaic (1,000), Rose rust (1,000).  
"Insect hole" is NOT MAPPED (see above). "Rose mosaic" and "Rose rust" have no corresponding target class in FloraGuard's seven-class design.

---

## 5. Number of Original Images Imported

| Class | Originals in source/ | Source | Augmented in source/? |
|---|---:|---|---|
| `healthy` | 100 | Mendeley 8jtfk9szbg/3 (v3), CC BY 4.0 | No — originals only |
| `black_spot` | 100 | Mendeley 8jtfk9szbg/3 (v3), CC BY 4.0 | No — originals only |
| `downy_mildew` | 100 | Mendeley 8jtfk9szbg/3 (v3), CC BY 4.0 | No — originals only |
| `powdery_mildew` | 100 | Mendeley 8jtfk9szbg/3 (v3), CC BY 4.0 | No — originals only |
| **Total** | **400** | | |

The source dataset separates original from augmented images in distinct folders.
The 400 imported files were drawn exclusively from the original-image folders.
No augmented copies are present in `data/rose/source/`.
All 400 are `augmentation_status=original` in the source manifest.

---

## 6. Images Per Class (Current)

Confirmed by live run of `dataset_tools.py validate` on 2026-11-30:

| Class | Images in source/ | Valid | Corrupted | Invalid Format | Unlabelled |
|---|---:|---:|---:|---:|---:|
| `healthy` | 100 | 100 | 0 | 0 | 0 |
| `spider_mite` | 0 | 0 | 0 | 0 | 0 |
| `thrips` | 0 | 0 | 0 | 0 | 0 |
| `powdery_mildew` | 100 | 100 | 0 | 0 | 0 |
| `downy_mildew` | 100 | 100 | 0 | 0 | 0 |
| `grey_mould` | 0 | 0 | 0 | 0 | 0 |
| `black_spot` | 100 | 100 | 0 | 0 | 0 |
| **Total** | **400** | **400** | **0** | **0** | **0** |

Dimensions: All 400 images are 1024 × 1024 pixels. Minimum and maximum identical.
No small images (below 64 px), no blurry images flagged.

---

## 7. Classes That Are Still Missing

| Class | Images | Status | Why missing |
|---|---:|---|---|
| `spider_mite` | 0 | **MISSING** | No verified rose-specific spider-mite image dataset with explicit species-level labelling was found in Mendeley, Zenodo, or other searched public repositories. Generic "insect hole", "insects infected", or "leaf hole" labels in existing datasets are insufficient. |
| `thrips` | 0 | **MISSING** | No verified rose-specific thrips image dataset with explicit species/order-level labelling was found. Generic insect-damage labels in rose datasets are insufficient. |
| `grey_mould` | 0 | **MISSING** | No verified rose-specific grey mould (Botrytis cinerea) image dataset with class-level confirmation was found in freely accessible repositories. The Kaggle ISPGULDisease_RoseDiseaC8TTV dataset reportedly includes Botrytis spp. images but uses an "Other (specified in description)" licence requiring separate permission verification; it was not downloaded. |

These three classes were NOT populated by any method (no images copied, no labels fabricated, no other-plant images substituted).

---

## 8. Images Rejected and Why

**No images were actively rejected and removed from source/ during this task.**
The 400 existing images all pass format, dimension, and corruption checks.

However, the following are FLAGGED for review (not yet rejected, pending human decision):

| Issue | Count | Images Affected | Action Required |
|---|---:|---|---|
| Possible near-duplicate pairs | 18 images in 9 pairs | See detail below | Manual visual review; decide: `reviewed_distinct` or remove one |
| Watermark/rights unresolved | 400 | All source images | Per-image watermark review; set to `not_present`, `rights_cleared`, or `not_applicable` |
| Pending review status | 102 | Mix of near-dup images and powdery_mildew class | Complete individual review; resolve to `source_documented` or `rejected` |

**Possible near-duplicate pairs:**

| Pair | Class A | Class B | Note |
|---|---|---|---|
| Black Spot_2288.jpg / Fresh Leaf_3115.JPG | black_spot | healthy | Cross-class near-duplicate — high priority; if same leaf, one label is wrong |
| POWDERY_MILDEW_141.jpg / r_371.jpg | powdery_mildew | powdery_mildew | Same-class near-duplicate — likely same capture; remove one |
| POWDERY_MILDEW_37.jpg / r_171.jpg | powdery_mildew | powdery_mildew | Same-class near-duplicate |
| POWDERY_MILDEW_4.jpg / r_561.jpg | powdery_mildew | powdery_mildew | Same-class near-duplicate |
| r_1.jpg / rr_34.jpg | powdery_mildew | powdery_mildew | Same-class near-duplicate |
| r_161.jpg / r_471.jpg | powdery_mildew | powdery_mildew | Same-class near-duplicate |
| r_221.jpg / rr_124.jpg | powdery_mildew | powdery_mildew | Same-class near-duplicate |
| r_321.jpg / rr_54.jpg | powdery_mildew | powdery_mildew | Same-class near-duplicate |
| r_481.jpg / r_661.jpg | powdery_mildew | powdery_mildew | Same-class near-duplicate |

The cross-class pair (black_spot / healthy) is the highest-priority review item because it implies a potential label error.

---

## 9. Provenance / Manifest Status

**Source manifest:** `data/rose/source_manifest.csv`  
**Rows:** 401 lines (1 header + 400 data rows)  
**Coverage:** One row per physical image. All 400 image paths verified to exist on disk.  
All manifest paths point to real files; no missing files, no unmanifested images.

**Manifest columns:** path, source_type, source_name, source_url, license, original_class, mapped_class, label_support, image_scope, group_id, group_id_status, checksum (SHA-256), width, height, review_status, source_verified, duplicate_status, review_flags, label_evidence, expert_review, watermark_status, augmentation_status

**Checksum coverage:** SHA-256 recorded for all 400 images and cross-verified against staged originals.

**Provenance field summary:**

| Field | Value | Count |
|---|---|---:|
| source_type | public_dataset | 400 |
| source_name | Multifaceted Rose Leaf Disease Dataset for AI-Driven Plant Pathology v3 (MD Hasan Ahmad, Mendeley Data) | 400 |
| license | CC BY 4.0 | 400 |
| source_url | https://data.mendeley.com/datasets/8jtfk9szbg/3 | 400 |
| group_id | mendeley-8jtfk9szbg-v3 | 400 |
| group_id_status | dataset_level_only | 400 |
| augmentation_status | original | 400 |
| source_verified | true | 400 |
| label_support | source_documented | 400 |
| image_scope | rose_leaf | 400 |
| watermark_status | not_assessed | 300 |
| watermark_status | review_required | 100 |
| review_status | source_documented | 298 |
| review_status | pending_review | 102 |
| duplicate_status | none_detected | 382 |
| duplicate_status | possible_near_duplicate | 18 |

**Group ID limitation:** No per-capture-session group identifiers are provided by the source dataset. All 400 images share one dataset-level group ID (`mendeley-8jtfk9szbg-v3`). This means capture-level independence between train/validation/test splits cannot be established. The splitter will use seeded stratification and keep duplicate clusters together; this limitation is documented.

---

## 10. Expert Review Information

| Field | Value |
|---|---|
| FloraGuard independent expert review | NOT PERFORMED. No external domain expert has reviewed these images under FloraGuard's own review process. |
| Source-reported expert involvement | The source dataset (8jtfk9szbg/3) states: "This dataset's classifications were created in cooperation with a subject matter expert from an agricultural institute." (Daffodil International University). This is a creator-reported statement, not an independently verified claim. |
| review_status = source_documented | 298 images. This records source/checksum/provenance verification, NOT independent expert label confirmation. |
| review_status = pending_review | 102 images. These require human review before they can enter a split. |
| expert_review field (all 400 rows) | "not_independently_performed" |

The `source_documented` label_support means the class label originates from the dataset creator's folder structure and published description, with creator-reported expert cooperation. It does not mean a FloraGuard-independent agronomist or plant pathologist reviewed each image.

---

## 11. Dataset Validation Result (from live run, 2026-11-30)

Command run: `python dataset_tools.py validate --data-dir data/rose/source --output-dir reports/dataset`

| Check | Result |
|---|---|
| Total files reviewed | 400 |
| Valid images | 400 |
| Corrupted images | 0 |
| Invalid format images | 0 |
| Unlabelled images | 0 |
| Exact duplicate groups | 0 |
| Possible near-duplicate pairs | 9 pairs (18 images) |
| Small images (< 64px) | 0 |
| Possibly blurry images | 0 |
| Missing classes | spider_mite, thrips, grey_mould |
| Class imbalance ratio | 1.0 (perfectly balanced across the 4 populated classes) |
| Minimum dimensions | 1024 × 1024 |
| Maximum dimensions | 1024 × 1024 |

Full validation output saved to: `reports/dataset/dataset_validation.json`
Per-image review sheet saved to: `reports/dataset/image_review.csv`

---

## 12. Whether the Dataset Is Ready for Splitting

**NO. The dataset is NOT ready for splitting.**

Blockers (from `dataset_tools.py:create_split_manifest` gate):

| Blocker | Description | Required to clear |
|---|---|---|
| **Missing classes** | `spider_mite`, `thrips`, `grey_mould` have zero images. The split builder requires all 7 classes to be present in train, validation, and test. | Obtain ≥1 verified original per missing class (project target is ≥100 each). |
| **Watermark/rights unresolved** | All 400 rows have `watermark_status=not_assessed` or `review_required`. The gate only accepts `not_present`, `rights_cleared`, or `not_applicable`. | Perform per-image watermark review; update `watermark_status` and resolve rights for affected images. |
| **Pending review** | 102 rows have `review_status=pending_review`. Pending rows are blocked from splitting. | Complete individual image review; resolve to `source_documented` or `rejected`. |
| **Unresolved near-duplicates** | 18 images in 9 pairs have `duplicate_status=possible_near_duplicate`. Gate requires resolution. | Manual visual comparison; update to `reviewed_distinct` or remove one image of each pair. |

---

## 13. Whether the Dataset Is Ready for Training

**NO. The dataset is NOT ready for training.**

The dataset cannot be split (see §12), and training requires a completed split manifest.
Additionally, three of the seven required classes have no images at all.

**DO NOT TRAIN.** Training on a 4-class dataset as a placeholder would produce a model that is fundamentally different from the 7-class design and would not fulfill the FloraGuard specification.

---

## 14. Final Status Table

| CLASS | ORIGINAL IMAGES (on disk) | IMAGES PASS FORMAT/CORRUPTION | SOURCE VERIFIED | SPLIT-READY NOW | STATUS |
|---|---:|---:|---|---|---|
| `healthy` | 100 | 100 | yes (CC BY 4.0, source_documented) | no (watermark + review blockers) | PRESENT — REVIEW PENDING |
| `spider_mite` | 0 | 0 | — | no | **MISSING** |
| `thrips` | 0 | 0 | — | no | **MISSING** |
| `powdery_mildew` | 100 | 100 | yes (CC BY 4.0, source_documented) | no (watermark + review blockers) | PRESENT — REVIEW PENDING |
| `downy_mildew` | 100 | 100 | yes (CC BY 4.0, source_documented) | no (watermark + review blockers) | PRESENT — REVIEW PENDING |
| `grey_mould` | 0 | 0 | — | no | **MISSING** |
| `black_spot` | 100 | 100 | yes (CC BY 4.0, source_documented) | no (watermark + review blockers) | PRESENT — REVIEW PENDING |
| **TOTAL** | **400** | **400** | | | |

---

## 15. Exact Next Steps (in priority order)

### Step 1 — Resolve the cross-class near-duplicate (URGENT)
Manually view both files:
- `data/rose/source/black_spot/Black Spot_2288.jpg`
- `data/rose/source/healthy/Fresh Leaf_3115.JPG`

If they are the same leaf image with two different class labels, one image must be removed and its manifest row deleted. Update `duplicate_status` and `review_status` accordingly.

### Step 2 — Resolve same-class near-duplicates in powdery_mildew (8 pairs)
Manually view the 8 same-class pairs listed in §8. For each:
- If they are the same image: remove one, delete its manifest row.
- If they are distinct images that happen to be visually similar: update `duplicate_status=reviewed_distinct` in both manifest rows.

### Step 3 — Resolve watermark / embedded-rights status for all 400 images
Open each image and assess whether a visible watermark or embedded-rights claim is present.
Update `watermark_status` to one of:
- `not_present` — no watermark visible
- `rights_cleared` — watermark/rights verified as cleared under CC BY 4.0
- `not_applicable` — image type where watermark not relevant

**The powdery_mildew class is the highest-risk class** (100 of its 100 images are flagged `review_required` or `not_assessed`). If Alamy-watermarked images are confirmed in that class, those specific images must be removed and replaced before splitting.

### Step 4 — Complete pending image review for 102 rows
Open each `review_status=pending_review` image and confirm it is:
- A rose leaf
- Shows the labelled condition visually
- Has no quality or labelling concern
Update `review_status` to `source_documented` or `rejected` as appropriate.
Rejected images must be removed from `data/rose/source/<class>/` and their manifest rows deleted.

### Step 5 — Acquire images for spider_mite, thrips, and grey_mould
Minimum: 100 genuine, original, labelled images per missing class from a source that:
- Provides a verifiable URL and persistent identifier (DOI preferred)
- Uses a compatible open licence (CC BY 4.0, CC0, or equivalent)
- Labels images specifically as spider mite (Tetranychus urticae or named spider mite species), thrips (Thysanoptera order confirmed), or grey mould / Botrytis cinerea — not generic "insect damage", "leaf holes", or "dry leaf"
- Is rose-specific or provides per-image confirmation that the depicted plant is Rosa
- Separates original images from augmented copies

Candidate sources to investigate further (not yet verified as meeting all criteria above):
- For `grey_mould`: Kaggle ISPGULDisease_RoseDiseaC8TTV — reportedly includes Botrytis spp. on Rosa damascena (522 images); licence is "Other (specified in description)". Contact the creator to verify licence terms before downloading.
- For `spider_mite` / `thrips`: No rose-specific dataset was found in this search. Options include: (a) direct field photography with expert labelling; (b) a future Mendeley/Zenodo dataset that provides species-level pest labels for Rosa.

### Step 6 — Re-run validation
After completing Steps 1–5:
```powershell
python dataset_tools.py validate `
  --data-dir data/rose/source `
  --output-dir reports/dataset
```
Confirm: 7 classes populated, 0 near-duplicates unresolved, 0 pending-review rows, 0 watermark-unresolved rows.

### Step 7 — Create the split manifest (only after Step 6 passes cleanly)
```powershell
python dataset_tools.py split `
  --data-dir data/rose `
  --source-dir data/rose/source `
  --source-manifest data/rose/source_manifest.csv `
  --output data/rose/split_manifest.csv `
  --seed 42
```

### Step 8 — Train the model (only after Step 7 succeeds)
```powershell
python train_model.py `
  --data-dir data/rose `
  --output-dir models `
  --version v1 `
  --dataset-version rose-data-1 `
  --seed 42 `
  --epochs 30 `
  --batch-size 32 `
  --confidence-threshold 0.60
```

**DO NOT run Step 8 until Steps 1–7 are complete and you have explicitly confirmed the dataset is ready.**
