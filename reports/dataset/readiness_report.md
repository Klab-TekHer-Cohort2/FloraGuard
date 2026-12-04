# FloraGuard Dataset Readiness Report

## Status

**DATASET NOT READY FOR TRAINING.** No split was created and no model was
trained. Current blockers are unresolved image/provenance review and three
target classes with no examples. The intended problem is multi-scope rose
disease/pest classification, not flower-only disease classification.

## Inventory and validation

| Source | Reported source size | Imported/staged here | Rose flowers | Rose leaves | Disease-label use | Current disposition |
|---|---:|---:|---:|---:|---|---|
| Multifaceted Rose Leaf Disease Dataset v3 (Mendeley) | 13,306 originals; 30,000 augmented images reported | 400 originals | 0 | 400 | Source-documented leaf labels for four target classes | Retain as leaf-scope candidates; none is currently split-ready |
| BloomLens (Zenodo) | 8,925 images; 595 in the Rose species class reported | 12 candidates | 12 visually reviewed blooms | 0 | Species-only; supports no disease/health target | Keep outside training classes |
| RoseLeafVision | Unverified | 0 | Unknown | Unknown | None verified | Do not use absent an authoritative source |

The two manifests account for 412 physical images in total: 400 active
Mendeley source images and 12 separate BloomLens candidates.

The active source validation was regenerated from `data/rose/source/`.
It found 400/400 valid 1024 x 1024 images; no corrupt/invalid or
unsupported-format images; no exact duplicate groups; and nine possible
near-duplicate pairs involving 18 images. All source paths are covered exactly
once by the source manifest, with no missing/unmanifested files, checksum
mismatches, unsupported source labels, or scope-policy violations.

The 400 Mendeley rows are all `rose_leaf`, `source_verified=true`,
`label_support=source_documented`, and `augmentation_status=original`.
The source provides no capture-level group identifiers. All 400 rows have
`group_id_status=dataset_level_only`; this is not reliable capture provenance.
The source manifest records 298 `source_documented` review statuses and 102
`pending_review` statuses. Watermark status is `not_assessed` for 300 images
and `review_required` for 100. These counts describe review states, not
confirmed watermark presence.

The separate candidate manifest covers the 12 BloomLens files. All are
`rose_flower`, retain the source species label, have no mapped target class,
and are pending review. Augmentation is undocumented and individual watermark
review is incomplete. Their `source_verified` value verifies source/file
provenance, not health, disease, or expert labels.

## Class counts

“Raw candidates” are source-labelled images in active target folders.
“Accepted now” means eligible to enter a training split under the current
metadata gates; it does not mean merely decodable or licensed.

| Target class | Raw candidates | Flower | Leaf | Accepted now | Initial project target | Gap/status |
|---|---:|---:|---:|---:|---:|---|
| `healthy` | 100 | 0 | 100 | 0 | 100 | Clear pending review and watermark status; replace any rejected images |
| `spider_mite` | 0 | 0 | 0 | 0 | 100 | No evidence-backed examples; at least 100 needed |
| `thrips` | 0 | 0 | 0 | 0 | 100 | No evidence-backed examples; at least 100 needed |
| `powdery_mildew` | 100 | 0 | 100 | 0 | 100 | Resolve class-level watermark/embedded-rights review; replace any rejected images |
| `downy_mildew` | 100 | 0 | 100 | 0 | 100 | Clear image review and watermark assessment; replace any rejected images |
| `grey_mould` | 0 | 0 | 0 | 0 | 100 | No images imported; at least 100 needed |
| `black_spot` | 100 | 0 | 100 | 0 | 100 | Clear image review and watermark assessment; replace any rejected images |

The 12 BloomLens flowers are not included in these counts: species-only labels
cannot be mapped to `healthy` or a disease/pest class. They can support flower
recognition/reference work only, not this classifier's target labels.

The initial 100-original-images-per-class objective is project policy in
`DATASET.md`, not a hard-coded threshold in `dataset_tools.py`. The split
builder requires every class to be representable in train, validation, and
test; it does not enforce 100 images per class. Until the project formally
changes that policy, the concrete acquisition gap is at least 100 usable
originals for each of `spider_mite`, `thrips`, and `grey_mould`. For the other
four classes, clear the existing candidates and replace any rejected files so
each class still has 100 usable originals.

## Actual split/readiness gates

`dataset_tools.py:create_split_manifest` is the readiness gate. It accepts
`source_documented` or `expert_verified` label support, but does not require
independent expert confirmation. It checks mapped class against the class
folder, class-specific scope policy, `source_verified`, checksum, public-source
licence/URL, review state, watermark/embedded-rights state, and duplicate
status. It permits a split without capture groups by stratifying at image
level; exact and detected near-duplicate clusters are kept together. That
fallback cannot establish capture-level independence.

Current code-level blockers:

1. **Unresolved watermark/rights status:** the split builder allows only
   `not_present`, `rights_cleared`, or `not_applicable`. All 400 current rows
   are `not_assessed` or `review_required`, so no active image currently
   passes this gate. The source's CC BY 4.0 licence does not by itself resolve
   rights to embedded third-party/watermarked material.
2. **Pending image review:** 102 source rows have `review_status=pending_review`.
   Pending rows are explicitly rejected until reviewed. The 102 includes the
   powdery-mildew class-level provenance review set and additional
   near-duplicate review rows; do not interpret it as 102 confirmed bad
   images.
3. **Possible near-duplicates:** 18 rows belong to nine possible pairs and
   are marked `possible_near_duplicate`. The split builder requires
   duplicate review to be resolved before splitting. The validator has found
   no byte-identical duplicates.
4. **Missing classes:** `spider_mite`, `thrips`, and `grey_mould` have zero
   source-folder images. A seven-class split cannot be created without them.

**Not blockers under the current implementation:** all 400 leaf scopes pass
the class-specific scope policy; all have source-documented labels and
verified source/checksum metadata; and missing capture groups trigger a
stratified fallback rather than a hard failure. These facts do not override
the actual review, rights, duplicate, or missing-class blockers above.

## Source decisions and additional acquisition

- **Mendeley:** CC BY 4.0 is documented and the imported files are reported as
  original images, not augmented copies. The source documentation supports the
  four imported leaf labels; it does not establish independent FloraGuard
  expert review or clear embedded third-party watermarks. Keep the files and
  resolve individual/class-level review before using them.
- **BloomLens:** CC BY 4.0; real rose blooms are present in the 12 staged
  candidates, but there are no disease/health labels and augmentation status
  is undocumented. Do not assign them to a target class.
- **RoseLeafVision:** no authoritative creator/source record, licence, images,
  or labels verified. Do not import or use it.
- **ISPGULDisease_RoseDiseaC8TTV (Kaggle):** source metadata describes
  522 natural-condition *Rosa damascena* images and includes Botrytis spp.,
  but the licence is “Other (specified in description)” and the record
  requires permission. It was not downloaded. Request written permission and
  verified per-class inventory before considering it for `grey_mould`.
- **Rose Insect Dataset (Kaggle):** Apache 2.0 is reported, but authoritative
  class inventory, image-level labels, counts, and capture provenance are not
  established. A `Spider` label does not prove spider mite. It was not
  downloaded or mapped.

No imported, verified source currently fills `spider_mite` or `thrips`.
Do not map Mendeley's `Insect hole`, generic `Spider`, or generic insect
labels to either target without source-backed label evidence.

## Scope and scientific limitations

Requiring every image to show a rose flower would be the wrong rule for a
disease/pest classifier. Spider-mite feeding, powdery/downy mildew, and black
spot are primarily evaluated on leaves and sometimes stems; thrips affect
leaves, buds, and petals; Botrytis/grey mould can affect flowers, buds, canes,
and foliage. A class-specific multi-scope policy is documented in
`DATASET.md`. It permits rose leaves for the current leaf-disease classes and
does not force flower images into those categories.

This design supports diagnosis from a relevant rose part; it does not yet
ensure generalization to bouquet-only inputs. If the product must diagnose
gift bouquets, collect and separately measure flower/bouquet examples for
classes with visible evidence on those parts. BloomLens species-only photos
cannot substitute for labelled disease examples.

The 100-image goal remains a planning target, not a guarantee of statistical
adequacy. Source-labelled images are accepted by the code without independent
FloraGuard expert review, but expert verification remains a quality limitation
for scientific claims and deployment. Group-aware leakage checks are not
possible from Mendeley's dataset-level grouping; the fallback split must be
reported as lacking capture-level independence.

## Readiness decision

**DATASET NOT READY FOR TRAINING**

**Single most important next step:** complete image-level review of the
existing 400-image source set, including watermark/embedded-rights decisions
and the 18 possible near-duplicate images. This can establish which existing
source-labelled images are genuinely eligible before the team spends effort
acquiring more. Then fill the three empty classes to the stated 100-original
target with independently documented, licensed images.

After those review decisions, obtain appropriately labelled, licensed
originals for the three empty classes. Re-run validation and confirm class
counts and all split gates before creating a split. Do not train before those
checks pass.
