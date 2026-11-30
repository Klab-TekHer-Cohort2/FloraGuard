# FloraGuard image dataset

## Current inventory and provenance

The FloraGuard training folders under `data/rose/source/` are still empty and
the checked-in source manifest is header-only. Separately, RoseLeafVision v1
has been downloaded and audited outside the repository. Its record identifies
the dataset as CC BY 4.0 (DOI: <https://doi.org/10.17632/yt96x47dc7.1>) and
reports Bangladesh as its origin; it is not Rwanda field data.

The external inventory contains 2,458 images: 1,967 in the publisher's Train
folder and 491 in Test. Source-folder counts are:

| Source label | Images |
|---|---:|
| Dry Leaf | 712 |
| Healthy Leaf | 668 |
| Insect Hole | 427 |
| Downy Mildew | 316 |
| Black Spot | 268 |
| Black Sport | 67 |

`Black Sport` is retained as a distinct source label until an agronomist
determines whether it is a typo or a separate category. All inventory rows
remain `needs_review`; no expert-confirmed labels or plant/session group IDs
are recorded. A separate file contains low-confidence assistant suggestions
for those 67 images only; these are not diagnoses or training labels. The
archive audit found all 2,458 images readable and no exact duplicates across
the supplied Train and Test folders, but this does not establish plant/session
grouping or label correctness.

The external dataset has not been imported into the FloraGuard training
folders, and no model has been trained from it. Its source labels do not cover
the full FloraGuard target taxonomy: there are no explicit source classes for
spider mite, thrips, powdery mildew, or grey mould. `Dry Leaf` and `Insect
Hole` must not be relabelled as target diseases without expert review.

The expected local source layout is `data/rose/source/<class>/`. Empty class
directories are provided as a scaffold. Images must be real and obtained with
permission. Do not generate or relabel synthetic images as disease examples.
Track provenance and grouping in `data/rose/source_manifest.csv`:

| Field | What to record |
|---|---|
| `path` | Image path relative to `data/rose/`, using `/` separators |
| `source_type` | `team_collected`, `public_dataset`, or another accurate value |
| `source_name` | Farm/team collection session or dataset name |
| `license` | Exact licence/permission terms, or `unknown` pending review |
| `source_url` | Original dataset/item URL if applicable; blank for team photos |
| `group_id` | Stable ID for the actual plant or photo session represented by the record |
| `group_basis` | `plant_record` or `session_record`, based on the record supporting the group |
| `group_evidence_ref` | Reference to the actual plant/session record; placeholders are rejected |
| `review_status` | Must be `expert_reviewed` before an image can enter a training split |

The manifest is a CSV file with one row per image. The checked-in file contains
only the header because no images have been imported into the training folders.
Supported extensions are `.jpg`, `.jpeg`, `.png`, and `.webp`.
Place each image inside its correctly labelled class folder and use a `path`
relative to `data/rose/`, such as `source/healthy/leaf-001.jpg`. Use accurate
provenance and stable group IDs. Group references must point to real plant or
session records; do not invent IDs or fill unknown evidence with placeholders.
The pipeline checks that references are present and consistently mapped, but
does not independently verify external records or expert decisions.

Before importing RoseLeafVision, record its provenance and required
attribution. The licence does not verify image labels or suitability for
FloraGuard. Ask an agronomist to review uncertain or ambiguous disease labels;
do not mark review complete until it has actually happened.
The split command requires a recorded licence and source URL for entries marked
`public_dataset` or `open_dataset`; this records provenance but does not itself
verify that the licence permits this use.

Target approximately 100 or more usable images per class for the initial
prototype:

- `healthy`
- `spider_mite`
- `thrips`
- `powdery_mildew`
- `downy_mildew`
- `grey_mould`
- `black_spot`

For spider mites and thrips, include symptom photographs as well as insects;
the insects may be too small to identify in a phone image. Collect varied
lighting, angles, leaf surfaces, symptom stages, and backgrounds. Record
whether photos came from a real farm or another source. Do not claim a target
is met until measured from the actual files.

## Quality review

Run:

```powershell
python dataset_tools.py validate `
  --data-dir data/rose/source `
  --output-dir reports/dataset
```

`dataset_validation.json` reports totals, counts by class, missing classes,
imbalance, image dimension ranges, exact duplicates, possible near-duplicates,
corrupt/unsupported files, small images, and heuristic blur suspects.
`image_review.csv` contains per-image details and review flags.

The quality checks do not infer botanical correctness, confirm that an image
contains a rose, or decide whether a disease label is correct. Human review is
required for unrelated, mislabelled, visually ambiguous, or questionable
images. Blur screening is based on image edge variance and is only a triage
heuristic. No image is silently deleted or changed.

## Group-aware data split

Use the source manifest's `group_id` to keep images from the same plant,
collection session, or near-identical photo sequence in a single split:

```powershell
python dataset_tools.py split `
  --data-dir data/rose `
  --source-dir data/rose/source `
  --source-manifest data/rose/source_manifest.csv `
  --output data/rose/split_manifest.csv `
  --seed 42
```

The generated manifest uses a reproducible 70% training, 15% validation, and
15% test target. Group assignments take precedence over exact proportions.
Exact byte-identical duplicates are forced into the same group. The split
command refuses to proceed unless every image's label has
`review_status=expert_reviewed`. Values such as `unreviewed`, `needs_review`,
`rejected`, `reviewed_keep`, `test_only`, and unknown statuses are not eligible
for training. An expert must verify the image label; also inspect and resolve
any image-quality flags before marking the record expert-reviewed. If there are
too few independent plants/sessions, collect more; do not weaken the test
boundary to make training run.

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

The trainer uses group-aware manifest paths without copying image files.
Training requires the generated group-aware split manifest. Pre-existing
`train/validation/test` folders without that manifest are not accepted because
their review status and source grouping cannot be verified by the pipeline.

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

No images have been accepted into the FloraGuard training set or
expert-reviewed, so no FloraGuard training metrics or model performance can
currently be reported. The external inventory counts above describe source
folders only, not verified target-class counts. The classifier may not
generalize across rose varieties, farms, phone cameras,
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
