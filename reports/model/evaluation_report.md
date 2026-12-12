# FloraGuard v1 — Model Evaluation Report

**Report generated from existing training artifacts. The model was NOT re-run for this report.**
**All metrics are taken from floraguard_v1_evaluation.json produced during the original training run.**

---

## A. Model Evaluated

| Item | Value |
|---|---|
| Model file | `models/floraguard_v1.keras` |
| Metadata | `models/floraguard_v1_metadata.json` |
| Active model pointer | `models/active_model.json` |
| Architecture | MobileNetV2 (ImageNet weights, frozen base) |
| Output classes | 7 |
| Input size | 224 × 224 RGB |
| Model version | v1 |
| Training date (UTC) | 2026-12-03T16:17:34.486869+00:00 |
| Dataset version | rose-data-1 |
| Experiment ID | floraguard_v1_20261203T161732223728Z |

**Class order (index 0–6):**

0. `black_spot`
1. `downy_mildew`
2. `healthy`
3. `powdery_mildew`
4. `spider_mite`
5. `thrips`
6. `grey_mould`

---

## B. Test Split Evaluated

| Item | Value |
|---|---|
| Split manifest | `data/rose/split_manifest.csv` |
| Split method | validated split_manifest.csv; source groups and duplicate clusters are kept within one split |
| Test images | 237 |
| Train images | 339 |
| Validation images | 216 |

**Test images per class:**

| Class | Test images | Source |
|---|---:|---|
| `healthy` | 24 | Mendeley |
| `spider_mite` | 44 | iNaturalist |
| `thrips` | 53 | iNaturalist |
| `powdery_mildew` | 17 | Mendeley |
| `downy_mildew` | 31 | Mendeley |
| `grey_mould` | 41 | iNaturalist |
| `black_spot` | 27 | Mendeley |

---

## C. Overall Test Metrics

| Metric | Value |
|---|---|
| **Overall accuracy** | **0.9241 (92.41%)** |
| Macro precision | 0.9197 |
| Macro recall | 0.9102 |
| **Macro F1** | **0.9137** |
| Weighted precision | 0.9247 |
| Weighted recall | 0.9241 |
| **Weighted F1** | **0.9234** |
| Total test images | 237 |
| Correct predictions | 219 |
| Incorrect predictions | 18 |

---

## D. Per-Class Metrics

| Class | Precision | Recall | F1 | Support | Test source |
|---|---:|---:|---:|---:|---|
| `healthy` | 0.8800 | 0.9167 | 0.8980 | 24 | Mendeley |
| `spider_mite` | 0.9348 | 0.9773 | 0.9556 | 44 | iNaturalist† |
| `thrips` | 0.9615 | 0.9434 | 0.9524 | 53 | iNaturalist† |
| `powdery_mildew` | 1.0000 | 0.8824 | 0.9375 | 17 | Mendeley |
| `downy_mildew` | 0.8529 | 0.9355 | 0.8923 | 31 | Mendeley |
| `grey_mould` | 0.9756 | 0.9756 | 0.9756 | 41 | iNaturalist† |
| `black_spot` | 0.8333 | 0.7407 | 0.7843 | 27 | Mendeley |

† iNaturalist: organism taxon confirmed, Rosa host plant NOT confirmed in source metadata (`plant_host_unconfirmed_rosa`).

**Macro average:** Precision 0.9197 | Recall 0.9102 | F1 0.9137
**Weighted average:** Precision 0.9247 | Recall 0.9241 | F1 0.9234

---

## E. Confusion Matrix

| Actual \ Predicted | `black_spot` | `downy_mildew` | `healthy` | `powdery_mildew` | `spider_mite` | `thrips` | `grey_mould` |
|---|---|---|---|---|---|---|---|
| `black_spot` | **20** | 5 | 2 | 0 | 0 | 0 | 0 |
| `downy_mildew` | 2 | **29** | 0 | 0 | 0 | 0 | 0 |
| `healthy` | 2 | 0 | **22** | 0 | 0 | 0 | 0 |
| `powdery_mildew` | 0 | 0 | 1 | **15** | 0 | 1 | 0 |
| `spider_mite` | 0 | 0 | 0 | 0 | **43** | 1 | 0 |
| `thrips` | 0 | 0 | 0 | 0 | 2 | **50** | 1 |
| `grey_mould` | 0 | 0 | 0 | 0 | 1 | 0 | **40** |

*Rows = actual class. Columns = predicted class. Bold diagonal = correct predictions.*

---

## F. Major Failure Modes

### Error count by actual class

| Actual class | Total test | Errors | Error rate |
|---|---:|---:|---:|
| `healthy` | 24 | 2 | 8.3% |
| `spider_mite` | 44 | 1 | 2.3% |
| `thrips` | 53 | 3 | 5.7% |
| `powdery_mildew` | 17 | 2 | 11.8% |
| `downy_mildew` | 31 | 2 | 6.5% |
| `grey_mould` | 41 | 1 | 2.4% |
| `black_spot` | 27 | 7 | 25.9% |

### Most common confusions (actual → predicted)

| Actual | Predicted | Count | Note |
|---|---|---:|---|
| `black_spot` | `downy_mildew` | 5 | Both are leaf lesion diseases from Mendeley; similar dark-patch appearance |
| `black_spot` | `healthy` | 2 | Possibly early-stage or mild lesions below model detection |
| `downy_mildew` | `black_spot` | 2 | Reverse confusion — shared Mendeley leaf texture |
| `healthy` | `black_spot` | 2 | Low-confidence borderline leaves; both appear below threshold (uncertain) |
| `thrips` | `spider_mite` | 2 | Reverse; same iNat cross-confusion |
| `powdery_mildew` | `healthy` | 1 | Early-stage powdery mildew — white coating may be subtle |
| `powdery_mildew` | `thrips` | 1 | Unexpected cross; likely visual similarity in white/silver discolouration |
| `spider_mite` | `thrips` | 1 | Both iNat sources; insect damage symptoms overlap at this scale |
| `thrips` | `grey_mould` | 1 | iNat image — possibly ambiguous subject |
| `grey_mould` | `spider_mite` | 1 | iNat grey_mould misclassified as iNat spider_mite |

### All 18 misclassified images

| Actual | Predicted | Confidence | Uncertain (< 0.60) | Image |
|---|---|---:|---|---|
| `black_spot` | `downy_mildew` | 0.7634 | No | `Black Spot_1358.JPG` |
| `black_spot` | `downy_mildew` | 0.6872 | No | `Black Spot_1478.JPG` |
| `black_spot` | `downy_mildew` | 0.6990 | No | `Black Spot_1628.JPG` |
| `black_spot` | `downy_mildew` | 0.7239 | No | `Black Spot_1658.JPG` |
| `black_spot` | `healthy` | 0.7890 | No | `Black Spot_2108.jpg` |
| `black_spot` | `healthy` | 0.5102 | Yes | `Black Spot_2378.jpg` |
| `black_spot` | `downy_mildew` | 0.8903 | No | `Black Spot_276.jpg` |
| `downy_mildew` | `black_spot` | 0.5529 | Yes | `Downy_Mildew_100.jpg` |
| `downy_mildew` | `black_spot` | 0.5671 | Yes | `Downy_Mildew_849.jpg` |
| `healthy` | `black_spot` | 0.5104 | Yes | `Fresh Leaf_3230.jpg` |
| `healthy` | `black_spot` | 0.5877 | Yes | `Fresh Leaf_77.jpg` |
| `powdery_mildew` | `healthy` | 0.5131 | Yes | `POWDERY_MILDEW_144.jpg` |
| `powdery_mildew` | `thrips` | 0.6219 | No | `r_441.jpg` |
| `spider_mite` | `thrips` | 0.5588 | Yes | `inat_200329285_0.jpg` |
| `thrips` | `spider_mite` | 0.5488 | Yes | `inat_220095312_0.jpg` |
| `thrips` | `grey_mould` | 0.3661 | Yes | `inat_25537735_1.jpg` |
| `thrips` | `spider_mite` | 0.5809 | Yes | `inat_82465432_0.jpg` |
| `grey_mould` | `spider_mite` | 0.6505 | No | `inat_44688218_1.jpg` |

---

## G. Confidence and Uncertainty Results

| Metric | Value |
|---|---|
| Confidence threshold | 0.6 |
| Total test images | 237 |
| Predictions accepted (≥ 0.60) | 211 (89.0%) |
| Predictions returned as 'uncertain' (< 0.60) | 26 (11.0%) |
| Accuracy on accepted predictions only | 96.21% |

**Uncertainty breakdown by error type:**

- Errors that were UNCERTAIN (correctly deferred): 10 of 18 errors (55.6%)
- Errors that were CONFIDENT (wrong high-confidence prediction): 8 (44.4%)

Confident wrong predictions (highest risk — model is wrong AND certain):

| Actual | Predicted | Confidence |
|---|---|---:|
| `black_spot` | `downy_mildew` | 0.8903 |
| `black_spot` | `healthy` | 0.7890 |
| `black_spot` | `downy_mildew` | 0.7634 |
| `black_spot` | `downy_mildew` | 0.7239 |
| `black_spot` | `downy_mildew` | 0.6990 |
| `black_spot` | `downy_mildew` | 0.6872 |
| `grey_mould` | `spider_mite` | 0.6505 |
| `powdery_mildew` | `thrips` | 0.6219 |

---

## H. Source and Provenance Limitations

### By-source accuracy

| Source | Test images | Errors | Accuracy | Classes covered |
|---|---:|---:|---:|---|
| Mendeley 8jtfk9szbg/3 (CC BY 4.0) | 99 | 13 | 86.9% | black_spot, downy_mildew, healthy, powdery_mildew |
| iNaturalist CC-licensed | 138 | 5 | 96.4% | spider_mite, thrips, grey_mould |

### Critical data limitation — iNaturalist images

> **The iNaturalist images used for `spider_mite`, `thrips`, and `grey_mould` are confirmed at the
> organism/taxon level (Tetranychus urticae, Frankliniella occidentalis, Botrytis cinerea) but
> the source metadata does NOT confirm that the host plant is Rosa for all images.**
> The manifest records this as `plant_host_unconfirmed_rosa` for all 424 iNaturalist images.
>
> This means:
> - The model may have learned to recognise the pest/disease organism on non-rose hosts.
> - Performance on actual rose-host images of these three classes is unknown.
> - The by-source accuracy figures above cannot be treated as rose-specific performance.
> - Independent expert review of the iNaturalist images, confirming Rosa as the host,
>   is required before this model is used for production rose diagnosis.

### Label support

| Source | Label support | Expert review |
|---|---|---|
| Mendeley 8jtfk9szbg/3 | source_documented (creator reports subject-matter-expert cooperation) | not independently performed |
| iNaturalist | source_documented (research-grade community ID) | not independently performed |

---

## I. Model Readiness for Integration

| Criterion | Status | Notes |
|---|---|---|
| Model file exists and is activated | ✅ | `active_model.json` configured |
| All 7 classes present in test evaluation | ✅ | |
| Overall test accuracy ≥ 80% | ✅ | 92.4% |
| All class F1 ≥ 0.70 | ✅ | Lowest: black_spot 0.784 |
| Confidence threshold applied | ✅ | 11.0% deferred as uncertain |
| Accuracy on accepted predictions | ✅ | 96.2% |
| iNaturalist host-plant confirmation | ❌ | plant_host_unconfirmed_rosa |
| Independent expert label review | ❌ | not performed for any class |
| black_spot / downy_mildew confusion resolved | ⚠️ | 5 black_spot → downy_mildew errors |

**Recommendation:** The model is suitable for **integration testing and grower-facing beta use**
with the following conditions:
1. Predictions on `spider_mite`, `thrips`, and `grey_mould` must carry a disclaimer that
   training images for these classes were not confirmed as Rosa-host images.
2. The `uncertain` response (confidence < 0.60) must be shown to the user, not hidden.
3. The model is NOT suitable for agronomic decision-making without independent expert validation.

---

## J. Recommended Next AI/Data Steps

**Priority 1 (required before production deployment):**
- Expert review of iNaturalist images: confirm or reject Rosa as host plant for each image
  in `spider_mite`, `thrips`, and `grey_mould` classes. Remove any non-Rosa images.
- After removal, re-split and retrain if the class sizes change materially.

**Priority 2 (quality improvement):**
- Investigate the 5 high-confidence `black_spot` → `downy_mildew` errors (all from Mendeley).
  Review the 5 misclassified images manually — both are dark-lesion diseases on rose leaves
  from the same source; the boundary may be genuinely ambiguous in those specific images.
- Obtain more `powdery_mildew` images (only 68 in source, 17 in test).
  This is the smallest class and may be under-represented at inference time.

**Priority 3 (scientific rigour):**
- Independent agronomist review of a sample of predictions for each class.
- Calibration check: compare model confidence to actual accuracy at each confidence decile.
- Field test on actual FloraGuard user-submitted rose photos.

---

## Artifacts

| File | Description |
|---|---|
| `models/floraguard_v1.keras` | Trained model weights (epoch 17 best checkpoint) |
| `models/floraguard_v1_metadata.json` | Architecture, config, and evaluation |
| `models/floraguard_v1_evaluation.json` | Full evaluation metrics |
| `models/floraguard_v1_confusion_matrix.png` | Visual confusion matrix |
| `models/floraguard_v1_incorrect_predictions.csv` | All 18 misclassified images |
| `models/active_model.json` | Active model pointer |
| `reports/model/classification_report.csv` | Per-class metrics CSV |
| `reports/model/confusion_matrix.csv` | Confusion matrix CSV |
| `reports/model/per_source_metrics.csv` | Mendeley vs iNaturalist breakdown |
| `experiments/experiments.jsonl` | Append-only experiment log |