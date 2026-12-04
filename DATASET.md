# FloraGuard image dataset

## Objective and current inventory

FloraGuard is a **rose disease and pest image-classification system**, not a
flower-species recognizer. Images may show the plant part needed to see the
relevant evidence; flower-only input is not required for every class. A
source-provided disease label is not a visual diagnosis by this project, and a
rose species label is not a healthy label.

The active `source/` directory contains 400 Mendeley images: 100 each in
`black_spot`, `downy_mildew`, `healthy`, and `powdery_mildew`. The folders for
`spider_mite`, `thrips`, and `grey_mould` contain no image examples. The
previous visual scope audit found leaf-focused images only, with no blooms or
whole-plant views. All 400 remain `image_scope=rose_leaf`. Their leaf scope is
now permitted for the documented leaf disease classes; it is not itself a
scope mismatch. 102 images remain pending image/duplicate/watermark review,
and none has independent FloraGuard expert review.

The only source imported into the active `source/` directory is [Multifaceted
Rose Leaf Disease Dataset for AI-Driven Plant Pathology v3 by MD Hasan
Ahmad](https://data.mendeley.com/datasets/8jtfk9szbg/3)
(DOI `10.17632/8jtfk9szbg.3`, CC BY 4.0). Its documentation reports 13,306
original images and 30,000 separately augmented images. The 400 selected files
came from the source's original-image folders; they were not generated or
augmented copies. Their published sizes and SHA-256 values were checked during
acquisition, and all 400 project files match the staged originals byte for
byte. `source_verified=true` records this source/checksum verification, not
expert confirmation of botanical identity, symptoms, or labels. The source
describes rose-leaf photographs collected over three seasons at a Savar
demonstration location in Bangladesh, with classifications prepared with
subject-matter-expert cooperation.

| Source label | Project class | Images | Label basis |
|---|---|---:|---|
| `Black Spot` | `black_spot` | 100 | Source-documented class |
| `Downy Mildew` | `downy_mildew` | 100 | Source-documented class |
| `Fresh Leaf` | `healthy` | 100 | Source-documented class |
| `Powdery Mildew` | `powdery_mildew` | 100 | Source-documented class |

## Investigation of the three named datasets

| Dataset | Creator and original record | Licence | Published size and augmentation | Classes and scope | Resolution and label limits |
|---|---|---|---|---|---|
| Multifaceted Rose Leaf Disease Dataset for AI-Driven Plant Pathology v3 | MD Hasan Ahmad; [Mendeley Data](https://data.mendeley.com/datasets/8jtfk9szbg/3); DOI [10.17632/8jtfk9szbg.3](https://doi.org/10.17632/8jtfk9szbg.3) | CC BY 4.0, verified in the DataCite record. Attribute the source; rights for embedded third-party material remain unresolved. | 13,306 source photographs and 30,000 augmented images, as reported by the creator. The project imported 400 source images, not augmented copies. | Seven leaf classes: Black spot (3,000), Downy mildew (1,102), Fresh leaves (3,844), Insect hole (2,360), Powdery mildew (1,000), Rose mosaic (1,000), Rose rust (1,000). Rose-leaf photographs only; no blooms or whole plants. | The source describes high-resolution images but gives no dataset-wide dimensions. The 400 imported files are 1024 x 1024. Source disease labels support Black Spot, Downy Mildew, and Powdery Mildew; `Fresh Leaf` supports the leaf-only healthy label. `Insect hole` is not a pest diagnosis. |
| RoseLeafVision | No authoritative/original repository, paper, or dataset record could be identified by the exact name in GitHub repository, Zenodo, or Crossref searches. No original URL or DOI found. | Unverified; no images acquired. | Unknown. | Unknown; no evidence establishes rose flowers, leaves, plant scope, or disease labels. | Creator, resolution, real-photo status, original/augmented counts, and labels cannot be verified. |
| BloomLens: A Curated 23-Class Flower Image Dataset for Computer Vision and Deep Learning | Mehraj Hossain Mahi, Md. Khaledujjaman, Md. Sams Shahria Sourav, and Anzir Rahman Khan; [Zenodo record](https://zenodo.org/records/19485586); DOI [10.5281/zenodo.19485586](https://doi.org/10.5281/zenodo.19485586) | CC BY 4.0, verified in Zenodo metadata. Attribute the source; check the original terms for any embedded third-party material. | 8,925 reported images in 23 flower-species folders; the Rose (`Rosa`) class lists 595 images. The record describes outdoor photographs but does not state an augmented-image count or per-image augmentation status. Twelve Rose-class files are staged for review. | Yellow Allamanda, Butterfly Pea, Paperflower, American Dwarf Heliconia, Crape Myrtle, Frangipani, Rose, Pink Kopsia, Crown-of-thorns, Singapore Daisy, Marigold, White Jasmine, Shoeblackplant, Thryallis, Philippine Ground Orchid, Madagascar Periwinkle, Jungle Geranium, Arrowleaf Sida, Pampas Grass, Bleeding-heart Vine, Sweet Autumn Clematis, Princess Flower, and Rose Cactus. Species labels only; no health or disease labels. | The record does not state a dataset-wide resolution. The 12 staged JPEGs are 4032 x 3024 and visually show real rose blooms; they are not bouquets or whole-plant views. Their augmentation status remains undocumented. |

| Dataset | Real rose flowers? | Rose leaves? | Disease labels? | Useful classes | Licence verified? | Recommendation |
|---|---|---|---|---|---|---|
| Mendeley Rose Leaf | No | Yes; leaf-only images | Yes, source-documented rose-leaf labels | `healthy`, `powdery_mildew`, `downy_mildew`, `black_spot` for a multi-scope disease model | Yes, CC BY 4.0; individual watermarks/embedded rights remain unresolved | `SECONDARY TRAINING SOURCE` only after image, watermark, duplicate, and review blockers are cleared |
| RoseLeafVision | Unknown; no authoritative source found | Unknown | Unknown | None verified | No | `NOT SUITABLE` until a verifiable source and terms are found |
| BloomLens | Yes; 12 staged files visually confirmed as blooms | Not a leaf-disease dataset | No | `Rose (Rosa)` species only; maps to none of the seven health/disease classes | Yes, CC BY 4.0 | `AUXILIARY/REFERENCE ONLY`; do not map species-only images to a health/disease class |

No verified source currently covers all seven target classes. Mendeley can contribute source-labelled leaf data to a disease/pest model after per-image review; it cannot represent flowers or the missing classes. BloomLens remains a species-only reference collection. The exact-name RoseLeafVision searches found no authoritative record; this is not evidence that no similarly named or differently titled dataset exists.

### Evidence-based image-scope policy

The controlled `image_scope` values are `rose_flower`, `rose_bud`,
`rose_leaf`, `rose_stem`, `whole_rose_plant`, `rose_bouquet`,
`other_rose_part`, `uncertain`, and `not_rose`. `uncertain` and `not_rose`
are never eligible for a target class. A whole-plant or bouquet image is
eligible only when the target evidence is visible and the source/reviewer
supports the label; context alone is not a disease diagnosis.

| Target class | Acceptable scopes | Preferred scope | Evidence and limitation |
|---|---|---|---|
| `healthy` | Any identified rose part, including flower, bud, leaf, stem, whole plant, bouquet, or other rose part | Whole plant plus close views of the evaluated parts | “No obvious symptom” is not a healthy label. Require the source label or a documented reviewer to establish healthy status for the depicted tissue/plant. |
| `spider_mite` | `rose_leaf`, `whole_rose_plant` | Leaf close-up including lower surface, with a second view of the plant if available | Clemson Extension describes spider mites feeding mostly on leaf undersides; stippling and webbing are supporting signs. A generic spider or leaf hole is not evidence. |
| `thrips` | `rose_flower`, `rose_bud`, `rose_leaf`, `rose_bouquet`, `whole_rose_plant` | Flower/bud close-up and leaf views | Clemson Extension reports feeding on leaves and flower petals, with distorted buds and silvery/brown petal streaks. Generic insect damage is insufficient. |
| `powdery_mildew` | `rose_leaf`, `rose_bud`, `rose_stem`, `whole_rose_plant` | Young leaves, shoots, or buds | Clemson Extension describes gray-white growth on young leaves, shoots, and buds. A class label must identify powdery mildew, not generic discoloration or mold. |
| `downy_mildew` | `rose_leaf`, `rose_stem`, `whole_rose_plant` | Rose-leaf close-up | The imported Mendeley source explicitly documents rose-leaf downy-mildew examples. Do not infer this diagnosis from generic mildew or leaf discoloration. |
| `grey_mould` | `rose_flower`, `rose_bud`, `rose_leaf`, `rose_stem`, `rose_bouquet`, `whole_rose_plant` | Flower/bud close-up; include affected cane or foliage when relevant | Clemson Extension identifies Botrytis blight on flowers, buds, canes, and wet leaves. The mapping to `grey_mould` is allowed only when the source explicitly labels Botrytis/grey mould. |
| `black_spot` | `rose_leaf`, `rose_stem`, `whole_rose_plant` | Leaf close-up; cane view if lesions are present | Clemson Extension describes black leaf spots and purple-red lesions on canes. A rose bloom alone is not suitable evidence. |

These are admissible *scope* rules, not automated symptom recognition. The
splitter checks class/scope compatibility and metadata; human/source evidence
must still confirm that the relevant symptom is visible and the label is
supported. References: [Clemson rose diseases](https://hgic.clemson.edu/factsheet/rose-diseases/)
and [Clemson rose insects and related pests](https://hgic.clemson.edu/factsheet/rose-insects-related-pests/).

### Rose-flower candidate acquisition

The [BloomLens flower dataset](https://zenodo.org/records/19485586) (Mehraj
Hossain Mahi, Md. Khaledujjaman, Md. Sams Shahria Sourav, and Anzir Rahman
Khan; DOI `10.5281/zenodo.19485586`; CC BY 4.0) documents a `Rose (Rosa.)`
species folder with 595 images. Twelve files were selected with seed 42 and
staged at `data/rose/candidates/BloomLens/`, outside the active training
source. A visual contact-sheet review confirmed a rose bloom in each. They are
4032 x 3024 JPEGs. The source record does not identify their augmentation
status, so they are not counted as verified original images.

BloomLens labels flower species, not plant health or disease. These images
therefore have no mapped target class, do not count toward any class total, and
must not be treated as `healthy` or as a pest/disease example. Their
`review_status` is `pending_review`; individual health/disease labels and
watermark review remain outstanding. The separate
[`candidate_manifest.csv`](data/rose/candidate_manifest.csv) records their
source, CC BY 4.0 licence, original class, scope, checksums, dimensions, and
review state. The source does not provide per-plant/session identifiers, so
they use a shared conservative group ID; this does not establish independent
capture groups. Their source-provided species label is retained as `Rose
(Rosa.)`; `mapped_class` is intentionally blank.
The full Zenodo ZIP is 17.45 GB and contains all 23 species classes; it was not
downloaded wholesale because only its Rose species folder is relevant and that
folder still has no health/disease labels. The 12 staged files remain a
reviewable sample, not the full 595-image Rose class.

The existing image validator decoded all 12 candidates and recorded their
4032 x 3024 dimensions and checksums. It found no corrupt or unsupported files,
no exact or near-duplicate pairs within the candidate batch, and no
cross-source duplicate pairs with the 400 Mendeley images. The candidate
manifest covers all 12 files with no missing files, unmanifested candidate
files, checksum mismatches, or dimension mismatches. The validator reports
12 decodable but `unlabelled` images because the Rose species label is not one
of FloraGuard's target health/disease classes; all 12 remain pending review.
No watermark was evident in the contact-sheet review, but individual
full-resolution watermark review is still required. See the [candidate
validation report](reports/dataset/bloomlens_candidates/dataset_validation.json)
and [per-image review](reports/dataset/bloomlens_candidates/image_review.csv).

`Insect hole` was not mapped to spider mite, thrips, or grey mould. No
unsupported pest/disease mapping was used.

### Candidate sources researched for missing classes

| Candidate | Verified evidence | Potential target mapping | Licence/access and decision |
|---|---|---|---|
| [ISPGULDisease_RoseDiseaC8TTV](https://www.kaggle.com/datasets/burhanduman/rosediseac8ttv), creator Burhan Duman, Kaggle version 1 / identifier 2848603 | Kaggle metadata describes 522 natural-condition photos of *Rosa damascena* from Isparta, Türkiye, collected May–July 2022 at 3456 × 3456 RGB. Labels include Botrytis spp., *Sphaerotheca rosae*, *Phragmidium mucronatum*, named rose pests, and healthy rose plants. Per-class counts and augmentation status are not stated in the accessible record. | Botrytis spp. is a candidate for `grey_mould` only after confirming the source label/image mapping; *Sphaerotheca rosae* could support powdery mildew. Named pests do not establish spider mite or thrips. | Licence is “Other (specified in description)”; the record explicitly says permission is required. **Not downloaded or imported.** Ask the creator for written permission and class-wise file metadata first. |
| [Rose Insect Dataset](https://www.kaggle.com/datasets/zahidibnshahidullah/rose-insect-dataset), creator ZaHid Ibn Shahidullah, Kaggle version 1 / identifier 13004872 | Kaggle metadata states Apache 2.0 and a 7.7 MB archive. The authoritative record does not provide a verified class inventory, image counts, per-image label evidence, or capture provenance. A `Spider` label was reported in prior page inspection; that does not mean spider mite. | No class is currently safely mappable. `Spider` is not `spider_mite`; a reported `Thrips` label still needs rose-species and image-level verification. | Apache 2.0 is stated, but legal reuse alone does not establish label suitability. **Not downloaded or imported** pending class/source verification. |
| RoseLeafVision | No authoritative source, creator record, paper, class counts, or licence found for the exact name. | None verified. | **Not imported.** Do not treat search-result names as a dataset. |
| BloomLens | 8,925 reported flower photos; 595 in the Rose species folder; 12 candidates staged and visually reviewed as rose blooms. The record provides species labels, not health/disease labels; per-image augmentation and source groups are undocumented. | None of the seven disease/health labels. | CC BY 4.0; candidates remain reference-only and pending individual watermark/label review. No target label inferred. |

No new dataset was downloaded or imported during this preparation.
ISPGULDisease is the strongest found candidate for Botrytis, but permission
and per-class counts are unresolved. No verified source currently fills
`spider_mite` or `thrips`.

The expected local source layout is `data/rose/source/<class>/`. Do not
generate or relabel synthetic images as disease examples. Track provenance
and grouping in `data/rose/source_manifest.csv`:

| Field | What to record |
|---|---|
| `path` | Image path relative to `data/rose/`, using `/` separators |
| `source_type` | `team_collected`, `public_dataset`, or another accurate value |
| `source_name` | Farm/team collection session or dataset name |
| `license` | Exact licence/permission terms, or `unknown` pending review |
| `source_url` | Original dataset/item URL if applicable; blank for team photos |
| `original_class` | Exact label used by the source |
| `mapped_class` | One of the seven project class names |
| `label_support` | `source_documented` or `expert_verified`; never infer a class from appearance alone |
| `image_scope` | One of the controlled values in the scope policy above |
| `group_id` | A real, documented plant/capture/session group; leave empty if unavailable |
| `group_id_status` | `capture_group`, `dataset_level_only`, or `unavailable`; only `capture_group` is used as a reliable split group |
| `checksum` | SHA-256 of the current file bytes |
| `width`, `height` | Decoded image dimensions |
| `source_verified` | Whether source record and file provenance were checked (not expert review) |
| `duplicate_status` | `none_detected`, `possible_near_duplicate`, `reviewed_distinct`, or `confirmed_duplicate` |
| `review_status` | Accurate state such as `source_documented`, `pending_review`, `reviewed_keep`, `expert_reviewed`, or `rejected` |
| `review_flags` | Semicolon-separated quality, provenance, scope, and review flags |
| `label_evidence` | Source documentation/reviewer evidence supporting the mapped class |
| `expert_review` | `not_independently_performed`, `pending`, or a documented reviewer outcome |
| `watermark_status` | `not_assessed`, `review_required`, `not_present`, or `rights_cleared` |
| `augmentation_status` | `original`, `augmented`, or `not_documented`; augmented images do not count as original observations |

`source_manifest.csv` has one row per physical image in the active `source/`
directory, with paths relative to `data/rose/`. All rows retain the source
name, source URL, CC BY 4.0 licence, original/mapped class, image scope, group
status, checksum, dimensions, and review state. All Mendeley rows have
`group_id_status=dataset_level_only`: the source does not provide per-image
plant/session grouping, so the dataset-level source name is not treated as a
capture group. The separate BloomLens candidate files are listed in
`candidate_manifest.csv` and are not included in `source_manifest.csv` or
training class counts. Together, the two manifests cover all 412 physical image
files under `data/rose/` with 412 unique paths, no overlap, no missing files,
and no unmanifested images. The visual scope audit found all 400 active-source
images to be leaf-focused. The
validator found no byte-identical duplicates and nine possible near-duplicate
pairs involving 18 images; these are possible matches, not confirmed
duplicates, and remain flagged for manual review.

Some images in the powdery-mildew class visibly contain Alamy watermarks. The
exact per-image count and underlying rights have not been established. The
manifest marks the class for provenance review; this class-level flag does not
mean every powdery-mildew image is watermarked. The rights of embedded
third-party material are not resolved by the dataset's CC BY 4.0 licence.
Overall, 102 distinct images currently require review: the 100 images
in the powdery-mildew class are flagged for class-level provenance review, and
two additional images are in a near-duplicate pair across classes. The other
near-duplicate pairs overlap the powdery-mildew review set. The current
manifest marks 300 watermark statuses as `not_assessed` and 100 as
`review_required`; those values are not a count of confirmed watermarks.
Separately, all 12 BloomLens candidates remain pending individual health,
disease, and watermark review; they are not included in the 102-image
active-source count.

### Acquisition and class counts

| Source | Original images reported | Imported here | Rose flowers | Rose leaves | Target-class label use | Review required |
|---|---:|---:|---:|---:|---:|---|
| Mendeley Rose Leaf | 13,306 (plus 30,000 reported augmented images) | 400 originals | 0 | 400 | Four source-labelled classes; not all are accepted training examples | 102 pending review; other watermark states are not assessed |
| RoseLeafVision | Unknown | 0 | 0 verified | 0 verified | 0 | Source identity, licence, content, and labels unverified |
| BloomLens | 8,925 reported (595 in Rose class) | 12 candidates | 12 visually reviewed | 0 as leaf-scope examples | 0; species-only labels | All 12 pending target-label and watermark review |

“File-valid” means decodable and supported-format; it does not mean accepted
for training. The current training-eligible count is zero for every class
because image-level review, rights/watermark status, near-duplicate review,
and three missing-class requirements remain.

“Genuine source-labelled images” counts the raw source-backed images in the
active class folders, including leaf-only examples. “File-valid” means the
validator decoded a file assigned to a target-class folder; neither measure
establishes flower scope or independent diagnosis.

| Target class | Source-labelled candidates | Flower | Leaf | Accepted now | Initial target | Status |
|---|---:|---:|---:|---:|---:|---|
| `healthy` | 100 | 0 | 100 | 0 | 100 | Review/watermark assessment pending; near-duplicate review applies |
| `spider_mite` | 0 | 0 | 0 | 0 | 100 | No evidence-backed target images |
| `thrips` | 0 | 0 | 0 | 0 | 100 | No evidence-backed target images |
| `powdery_mildew` | 100 | 0 | 100 | 0 | 100 | Class-level watermark/provenance review pending |
| `downy_mildew` | 100 | 0 | 100 | 0 | 100 | Image review and watermark assessment pending |
| `grey_mould` | 0 | 0 | 0 | 0 | 100 | No images imported; candidate archive requires permission |
| `black_spot` | 100 | 0 | 100 | 0 | 100 | Review/watermark assessment pending; near-duplicate review applies |

The 400 Mendeley files are preserved under their source-documented class
folders and retain `image_scope=rose_leaf`. They may contribute to this
multi-scope disease task only after review clears the applicable quality and
rights conditions. The 12 BloomLens samples remain outside target class
folders because their species labels do not support any health/disease class.

The dataset is **not ready for training**. The report
[`readiness_report.md`](reports/dataset/readiness_report.md) records current
counts, review/provenance blockers, source decisions, and class-wise gaps. The
100-original-images-per-class target is the project’s initial readiness goal;
it is not a substitute for label quality or group/leakage checks.

Mendeley provides no reliable per-image plant/session grouping. The splitter
uses documented capture groups when available; otherwise it uses a seeded,
class-stratified fallback with exact/near-duplicate clusters kept together.
This fallback does not establish capture-level independence and reports that
limitation. The split command still requires source URL and licence for public
datasets; those fields do not establish rights for embedded third-party
material.

The initial project target is at least 100 usable, verified original images
per class. This target is documented as project policy; it is not a hard-coded
minimum in the split builder. Current availability is not training readiness:

- `healthy`
- `spider_mite`
- `thrips`
- `powdery_mildew`
- `downy_mildew`
- `grey_mould`
- `black_spot`

Only four classes currently reach a raw file count of 100. No class has
independent FloraGuard expert review, and three required classes have zero
files. The 12 BloomLens candidates show rose flowers, but their species-only
labels do not support any disease/health class. Raw counts therefore do not
meet the usable-image target.

For spider mites and thrips, include symptom photographs as well as insects;
the insects may be too small to identify in a phone image. Collect varied
lighting, angles, leaf surfaces, symptom stages, and backgrounds. Record
whether photos came from a real farm or another source. Do not claim a target
is met until measured from the actual files.

## Quality review

The active source audit is in [dataset_validation.json](reports/dataset/dataset_validation.json)
with per-image findings in [image_review.csv](reports/dataset/image_review.csv).

Run:

```powershell
python dataset_tools.py validate `
  --data-dir data/rose/source `
  --output-dir reports/dataset
```

`dataset_validation.json` reports totals, counts by class, missing classes,
imbalance, image dimension ranges, exact duplicates, possible near-duplicates,
corrupt/unsupported files, small images, heuristic blur suspects, and source
manifest coverage, scope, label, provenance, checksum, and review status.
`image_review.csv` contains per-image details and review flags.

The quality checks do not infer botanical correctness, confirm that an image
contains a rose, or decide whether a disease label is correct. Human review is
required for unrelated, mislabelled, visually ambiguous, or questionable
images. Blur screening is based on image edge variance and is only a triage
heuristic. No image is silently deleted or changed.

The current audit observed 400 valid 1024 x 1024 files, no corrupt or
unsupported files, no exact duplicates, and nine possible near-duplicate pairs
involving 18 images. It visually classified all 400 as leaf-focused; no blooms
or whole rose plants were observed. These results validate file readability
and recorded scope, not independent diagnosis.

## Reproducible data split

Use documented capture groups when available, and keep near-duplicate clusters
together even when capture groups are unavailable:

```powershell
python dataset_tools.py split `
  --data-dir data/rose `
  --source-dir data/rose/source `
  --source-manifest data/rose/source_manifest.csv `
  --output data/rose/split_manifest.csv `
  --seed 42
```

The generated manifest targets a reproducible 70% training, 15% validation,
and 15% test split. Documented capture groups are kept together when present.
When they are unavailable, image-level stratification is used, with exact and
near-duplicate clusters kept together; this fallback cannot establish
capture-level independence. The split command refuses invalid images,
unreviewed or rejected images, unsupported class/scope/label metadata,
unverified sources, unresolved watermark/rights status, unresolved
near-duplicates, and classes that cannot appear in all three splits. The
current manifest's leaf scopes are accepted for their documented classes, but
its pending reviews, watermark statuses, and possible near-duplicates still
block splitting. Use `reviewed_keep` only after a human has checked and
accepted a heuristic quality flag; use `expert_reviewed` only after expert
review.

The current pipeline intentionally writes `data/rose/split_manifest.csv`
instead of physically copying images into split directories. `train_model.py`
consumes the paths from this manifest and reports calculated image counts for
each split and class. Passing a directory to `--source-manifest` is an error;
pass the CSV file path shown above. If there are no images or no manifest
rows, splitting stops and explains what is missing.

Training uses only the training split to update weights and validation split
for early stopping/checkpoint selection. The test split is evaluated once after
training and never used for training or model selection. Keep the generated
manifest with the dataset version so a later run can reproduce the split.

## Preprocessing and augmentation

Images are EXIF-oriented, decoded as RGB, resized to 224 x 224, and rescaled
for MobileNetV2. Training-only augmentation includes horizontal flips, small
rotations, zoom, and brightness changes. Validation and test images are not
augmented.

The trainer uses split-manifest paths without copying image files. Pre-existing
`train/validation/test` folders remain supported for compatibility, but their
source grouping cannot be verified; a manifest is preferred.

## Hardware and Colab

TensorFlow CPU training is supported; an NVIDIA GPU and CUDA are not required.
Check available GPUs using `python -c "import tensorflow as tf; print(tf.config.list_physical_devices('GPU'))"`.
An empty list means CPU execution. Native Windows TensorFlow 2.11+ does not
support NVIDIA CUDA; no CUDA installation is needed. If local CPU training is
too slow, the same scripts can run in Google Colab. Clone or upload the project,
put the real dataset and its manifest at the documented paths, install the root
`requirements.txt`, and run the same validation, split, and training commands.
Use a Colab GPU runtime only if available, and save output model/evaluation
files to persistent storage.

## Expert validation and limitations

The current 400-image collection has not received independent project expert
review. Its leaf scope is appropriate for the documented leaf-disease classes,
but does not meet the stated preference for flower/bouquet/whole-rose examples
across the project. File counts and validation results are reported above; no
model performance exists because no split or training has occurred. The classifier may not generalize across
rose varieties, farms, phone cameras,
lighting, disease stages, or visually similar symptoms. A classification
model can be confidently wrong, especially on non-rose, cluttered, blurry, or
unfamiliar images. The confidence threshold does not guarantee detection of
unrelated photos; evaluate those explicitly before field use.
The default 0.60 threshold is an initial configurable value, not one selected
or calibrated from this project's data. Training evaluation records the
uncertain rate and accuracy among accepted test predictions so the team can
choose a threshold using validation evidence.

Severity is not present as a verified training label in the current project.
The implementation uses a prototype color/coverage heuristic, which can be
misled by background, shadows, lighting, and the disease itself. It is not a
validated severity diagnosis or treatment recommendation. Replace it with
expert-defined severity labels and a separately evaluated model or method
before relying on severity in field decisions.

The prototype severity helper compares simple symptom-colored pixel coverage
within a rough green/symptom-colored region. Its unvalidated thresholds are
below 5% for low, 5% to less than 20% for medium, and 20% or more for high.
It returns unknown when it cannot identify a plausible region. These
percentages are provisional rules, not expert-defined severity criteria, and
must not be treated as ground-truth labels or treatment guidance.
