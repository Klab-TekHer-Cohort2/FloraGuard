# FloraGuard — Final Dataset Readiness Report

**Version:** v1.2
**Date:** 2026-12-02
**Prepared by:** AI-assisted review pass (Kiro)

---

## VERDICT

# ⛔ NOT READY FOR TRAINING — ONE BLOCKER REMAINING

The dataset pipeline is **fully prepared and all previously identified blockers
are resolved**. The single remaining blocker is the three empty classes.
No code changes, manifest fixes, or review steps are outstanding.

---

## What was completed and resolved

| Task | Status |
|---|---|
| All 9 near-duplicate pairs reviewed | ✅ DONE |
| Cross-class black_spot/healthy pair (pair 01) | ✅ Confirmed distinct — both labels correct |
| 8 same-class duplicate pairs | ✅ Counterparts quarantined |
| 84 powdery_mildew watermark review (sheets 01–14) | ✅ DONE |
| 20 watermarked images quarantined | ✅ DONE |
| All 368 retained images: watermark_status=not_present | ✅ DONE |
| All 368 retained images: review_status=reviewed_keep | ✅ DONE |
| Split gate: watermark check | ✅ PASSES |
| Split gate: duplicate check | ✅ PASSES |
| Split gate: pending_review check | ✅ PASSES |
| Split gate: source_verified check | ✅ PASSES |
| Split gate: label_support check | ✅ PASSES |
| Split gate: scope policy check | ✅ PASSES |
| Split gate: checksum check | ✅ PASSES |
| Manifest consistency (paths, checksums, dimensions) | ✅ PASSES |
| Test suite | ✅ 57/57 PASS |

---

## Current dataset inventory

| Class | Images on disk | Watermark | Review status | Split-ready |
|---|---:|---|---|---|
| `healthy` | 100 | not_present ✅ | reviewed_keep ✅ | YES (pending missing classes) |
| `black_spot` | 100 | not_present ✅ | reviewed_keep ✅ | YES (pending missing classes) |
| `downy_mildew` | 100 | not_present ✅ | reviewed_keep ✅ | YES (pending missing classes) |
| `powdery_mildew` | 68 | not_present ✅ | reviewed_keep ✅ | YES (pending missing classes) |
| `spider_mite` | **0** | — | — | ❌ MISSING |
| `thrips` | **0** | — | — | ❌ MISSING |
| `grey_mould` | **0** | — | — | ❌ MISSING |
| **Total** | **368** | | | |

Quarantined (excluded, not deleted): **32 images total**
- 12 confirmed same-capture duplicates (earlier pass)
- 20 confirmed watermarked images (today's pass)
- All preserved in `data/rose/excluded/powdery_mildew/`
- All rows preserved in `data/rose/excluded_manifest.csv`
- All originals also in read-only backup `data/rose/source_v1/`

---

## The single remaining blocker

`spider_mite`, `thrips`, and `grey_mould` have zero images.
The split gate hard-fails: `Cannot split dataset; missing classes: spider_mite, thrips, grey_mould`

Need: **≥100 genuine, correctly-labelled, licence-clear original images per class.**

Sources to pursue:
- **Grey mould:** Kaggle ISPGULDisease_RoseDiseaC8TTV (Botrytis on Rosa damascena — requires written permission from creator before downloading)
- **Spider mite + Thrips:** Mendeley mdtpp2cmj4/1 "Insects Infected" (431 CC BY 4.0 originals) — requires a plant pathologist to review and confirm which images show spider mite stippling/webbing and which show thrips petal damage
- **Field photography:** Photographs of commercial cut roses showing confirmed grey mould on petals/buds, spider mite stippling on leaf undersides, thrips silver streaking on petals

---

## Exact commands to run once the 3 classes are filled

```powershell
# 1. Add images to data/rose/source/spider_mite/, thrips/, grey_mould/
#    Add manifest rows to data/rose/source_manifest.csv for each image

# 2. Validate
python dataset_tools.py validate `
  --data-dir data/rose/source `
  --source-manifest data/rose/source_manifest.csv `
  --output-dir reports/dataset

# 3. Split
python dataset_tools.py split `
  --data-dir data/rose `
  --source-dir data/rose/source `
  --source-manifest data/rose/source_manifest.csv `
  --output data/rose/split_manifest.csv `
  --seed 42

# 4. Train
python train_model.py `
  --data-dir data/rose `
  --output-dir models `
  --version v1 `
  --dataset-version rose-data-1 `
  --seed 42 `
  --epochs 30 `
  --batch-size 32 `
  --confidence-threshold 0.60

# 5. Activate
python activate_model.py --model models
```

---

## Dataset summary statistics

| Metric | Value |
|---|---|
| Total source images (retained) | 368 |
| Total excluded/quarantined | 32 |
| Total original backup (source_v1) | 400 |
| Classes with ≥100 images | 3 (healthy, black_spot, downy_mildew) |
| Classes with 68–99 images | 1 (powdery_mildew: 68) |
| Classes with 0 images | 3 (spider_mite, thrips, grey_mould) |
| Watermark issues outstanding | 0 |
| Pending review rows | 0 |
| Unresolved duplicates | 0 |
| Manifest/file mismatches | 0 |
| Test suite | 57/57 pass |
| Source dataset | Mendeley 8jtfk9szbg/3, CC BY 4.0 |
