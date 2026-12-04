# FloraGuard — Training Blocker Report

**Date:** 2026-12-02  
**Validation run:** live (`dataset_tools.py validate`, `dataset_tools.py split`)  
**Result: FINAL 7-CLASS TRAINING BLOCKED**

---

## 1. Current verified image count per class

| Class | Images on disk | Watermark | Review status | Duplicate status |
|---|---:|---|---|---|
| `healthy` | 100 | not_present ✅ | reviewed_keep ✅ | clean ✅ |
| `black_spot` | 100 | not_present ✅ | reviewed_keep ✅ | clean ✅ |
| `downy_mildew` | 100 | not_present ✅ | reviewed_keep ✅ | clean ✅ |
| `powdery_mildew` | 68 | not_present ✅ | reviewed_keep ✅ | clean ✅ |
| `spider_mite` | **0** | — | — | — |
| `thrips` | **0** | — | — | — |
| `grey_mould` | **0** | — | — | — |
| **Total** | **368** | | | |

Excluded/quarantined (not deleted): 32 images in `data/rose/excluded/`  
Original backup: 400 images in `data/rose/source_v1/` (read-only)

---

## 2. Exact missing classes

- `spider_mite` — 0 images
- `thrips` — 0 images
- `grey_mould` — 0 images

---

## 3. Current dataset validation result

```
Total files reviewed : 368
Valid images         : 368
Corrupted            : 0
Invalid format       : 0
Exact duplicate grps : 0
Near-dup pairs       : 1 (resolved reviewed_distinct — no action needed)
```

All 368 images pass every quality check. The validation tool exits cleanly.

---

## 4. Split validation result

```
SPLIT GATE: BLOCKED
Error: Cannot split dataset; missing classes: spider_mite, thrips, grey_mould
```

Every other split gate passes:
- ✅ watermark_status = not_present (368/368)
- ✅ review_status = reviewed_keep (368/368)
- ✅ source_verified = true (368/368)
- ✅ duplicate_status resolved (368/368)
- ✅ checksums verified
- ✅ scope policy satisfied
- ✅ label_support = source_documented (368/368)
- ❌ Missing classes: spider_mite, thrips, grey_mould

---

## 5. Exact reason training cannot start

The FloraGuard model is specified as a **7-class classifier**. The split builder
hard-refuses to create a split when any of the 7 classes has zero images, because
training/validation/test sets must each contain all 7 classes. Training on 4 of 7
classes would produce a different model that cannot classify spider mite, thrips,
or grey mould — which are three of the most commercially damaging conditions for
cut rose growers.

The gate cannot be bypassed without violating the project's own rules.

---

## 6. What data is still required

Need **≥100 genuine, correctly-labelled, licence-compatible original images**
per missing class. Requirements for each image:

- Real photograph (not synthetic, not AI-generated)
- Shows a Rosa plant part (leaf, bud, petal, stem)
- Label confirmed by source documentation OR expert review
- Open licence (CC BY 4.0, CC0, or equivalent)
- Not a duplicate of an existing image
- Original (not an augmented copy)

### spider_mite
Tetranychus urticae (two-spotted spider mite) damage on rose leaves.
Visual evidence: fine yellow/white stippling on upper leaf surface, fine webbing
on leaf undersides, leaf bronzing in advanced cases.
**Best current lead:** Mendeley mdtpp2cmj4/1 "Insects Infected" (431 CC BY 4.0
originals) — requires a plant pathologist to review and confirm which images
specifically show spider mite damage (not thrips, not leaf holes from other insects).

### thrips
Thysanoptera (thrips) damage on rose petals, buds, or leaves.
Visual evidence: silvery/brown streaking on petals, distorted or failed bud
opening, small dark excrement spots on petals.
**Best current lead:** Same Mendeley mdtpp2cmj4/1 dataset above — expert
confirmation required to separate thrips from spider mite within that set.

### grey_mould
Botrytis cinerea on rose flowers, buds, or stems.
Visual evidence: fuzzy grey-brown spore masses on petals/buds, water-soaked
lesions turning brown, collapsed petals in humid conditions.
**Best current lead:** Kaggle ISPGULDisease_RoseDiseaC8TTV — reportedly
includes Botrytis spp. on Rosa damascena. Licence is "Other (specified in
description)" — written permission from the creator is required before
downloading. Contact: dataset page on Kaggle.

---

## 7. Are the existing 368 images ready for a future split?

**Yes — fully ready.** The moment the 3 missing classes are added with correct
manifest rows, the following single command creates the split with no further
preparation needed:

```powershell
python dataset_tools.py split `
  --data-dir data/rose `
  --source-dir data/rose/source `
  --source-manifest data/rose/source_manifest.csv `
  --output data/rose/split_manifest.csv `
  --seed 42
```

---

## 8. Exact next actions required

**Option A — Fastest (days, if you have access to the dataset):**
1. Go to https://data.mendeley.com/datasets/mdtpp2cmj4/1
2. Log into Mendeley and download the dataset manually (browser download only —
   the API does not expose direct file URLs without authentication)
3. Place the original "Insects Infected" folder images under a staging directory
4. Have a plant pathologist review them and label which show spider mite vs thrips
5. Add confirmed images to `data/rose/source/spider_mite/` and
   `data/rose/source/thrips/` and add manifest rows
6. For grey_mould: contact the Kaggle ISPGULDisease_RoseDiseaC8TTV creator for
   permission, or photograph confirmed Botrytis on roses directly

**Option B — Field photography:**
Photograph commercial cut roses showing confirmed grey mould on petals/buds,
spider mite stippling on leaf undersides, and thrips silver streaking on petals.
100 images per class, labelled by someone who can confirm the diagnosis.

**After adding images:**
```powershell
# 1. Add images to class folders + manifest rows
# 2. Validate
python dataset_tools.py validate --data-dir data/rose/source --source-manifest data/rose/source_manifest.csv --output-dir reports/dataset
# 3. Split
python dataset_tools.py split --data-dir data/rose --source-dir data/rose/source --source-manifest data/rose/source_manifest.csv --output data/rose/split_manifest.csv --seed 42
# 4. Train
python train_model.py --data-dir data/rose --output-dir models --version v1 --dataset-version rose-data-1 --seed 42 --epochs 30 --batch-size 32 --confidence-threshold 0.60 --activate
```

---

## The FloraGuard 7-class model has NOT been trained.

No model files exist. No evaluation metrics exist. No split manifest exists.
Training was not attempted because the dataset does not meet the minimum
requirements for a legitimate 7-class model.
