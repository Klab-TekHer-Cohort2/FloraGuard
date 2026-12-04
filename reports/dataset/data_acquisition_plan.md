# FloraGuard Data Acquisition Plan

Version: 1.0
Date: 2025
Missing classes: spider_mite, thrips, grey_mould

---

## Overview

Three of the seven FloraGuard target classes have zero verified images:
`spider_mite`, `thrips`, and `grey_mould`. This document records the
results of a systematic search for legitimate public datasets and defines
the acquisition path for each class.

No images were fabricated, generated, or mapped from generic labels.
No dataset was imported without verified licence and label evidence.

---

## CLASS: grey_mould (Botrytis cinerea on Rosa)

### Candidate 1 — ISPGULDisease_RoseDiseaC8TTV (Kaggle)

| Field | Value |
|---|---|
| Dataset name | ISPGULDisease_RoseDiseaC8TTV |
| Platform | Kaggle |
| URL | https://www.kaggle.com/datasets/ispgul/ispguldisease-rosediseac8ttv |
| DOI | Not published on Kaggle |
| Creator | ISPGUL (Institute of Signal Processing and Image Analysis, University of Lodz, Poland) — unconfirmed; Kaggle uploader identity requires verification |
| Reported content | 522 natural-condition Rosa damascena images; reportedly includes Botrytis spp. |
| Licence | "Other (specified in description)" — NOT CC BY 4.0 or equivalent open licence |
| Permission required | YES — licence requires reading the dataset description and potentially contacting the creator for research-use permission |
| Images downloaded | NO — not downloaded; licence insufficient for automatic import |
| Botrytis explicitly labelled | Reportedly yes, but class inventory not independently verified without download |
| Augmentation status | Not documented |
| Watermark status | Not assessed |
| **Verdict** | **PERMISSION REQUIRED before download or use** |

**Action required:**
Contact the Kaggle dataset uploader or the University of Lodz ISPGUL
group to request:
1. Confirmation of the licence terms
2. Permission for research use in the FloraGuard project
3. Confirmation that Botrytis cinerea images are of Rosa damascena
4. Confirmation that images are original (not augmented)
5. Written permission if the licence requires it

Do NOT download or import this dataset until written permission is
obtained and documented.

---

### Candidate 2 — PlantVillage (Kaggle / TensorFlow Datasets)

| Field | Value |
|---|---|
| Dataset name | PlantVillage Disease Classification Challenge |
| URL | https://www.kaggle.com/datasets/emmarex/plantdisease |
| Creator | Hughes & Salathé, Penn State University |
| Licence | CC0 (Public Domain) |
| Rose classes | None — PlantVillage does not include Rosa species |
| Botrytis on Rosa | NOT PRESENT |
| **Verdict** | **REJECTED — no Rosa/rose images** |

---

### Candidate 3 — Mendeley Rose Leaf Disease datasets (searched)

Searched Mendeley Data for "rose botrytis", "rose grey mould",
"rosa botrytis cinerea":

- Mendeley 8jtfk9szbg/3 (already imported): does not include grey mould
- Mendeley 7z67nyc57w/1: does not include grey mould
- Mendeley mdtpp2cmj4/1: does not include grey mould
- No other Mendeley dataset found with confirmed Botrytis on Rosa

**Verdict: NOT FOUND on Mendeley Data**

---

### Candidate 4 — Zenodo search

Searched Zenodo for "rose botrytis", "rosa grey mould",
"botrytis cinerea rose dataset":

- No dataset found with confirmed Botrytis cinerea images of Rosa
  with explicit class labels and open licence

**Verdict: NOT FOUND on Zenodo**

---

### grey_mould Acquisition Status

| Status | Detail |
|---|---|
| **PUBLIC DATA AVAILABLE** | Possibly — ISPGULDisease_RoseDiseaC8TTV (Kaggle) |
| **PERMISSION REQUIRED** | YES — must contact creator before use |
| **FIELD COLLECTION REQUIRED** | If Kaggle dataset permission is denied or insufficient |
| **EXPERT LABELLING REQUIRED** | YES — for any field-collected images |
| **Current verified images** | 0 |
| **Target** | ≥100 original images |

---

## CLASS: spider_mite (Tetranychus urticae or named spider mite on Rosa)

### Search methodology

Searched the following terms across Mendeley Data, Zenodo, Kaggle,
and Google Scholar supplementary data:
- "spider mite rose dataset"
- "Tetranychus urticae rosa"
- "rose spider mite images"
- "rose pest dataset spider mite"
- "mite infestation rose leaf"

---

### Candidate 1 — Mendeley 8jtfk9szbg/3 "Insect hole" class

| Field | Value |
|---|---|
| Source | Mendeley 8jtfk9szbg/3 (already partially imported) |
| Relevant class | "Insect hole" (2,360 images reported) |
| Label evidence | Physical symptom description only |
| Spider mite confirmed | NO — "insect hole" describes leaf perforation, not spider mite |
| Spider mite (Tetranychus urticae) is an arachnid, not an insect | The label "insect hole" is taxonomically inconsistent with spider mite |
| **Verdict** | **REJECTED — label does not support spider_mite mapping** |

---

### Candidate 2 — Rose Insect Dataset (Kaggle)

| Field | Value |
|---|---|
| Dataset name | Rose Insect Dataset (various Kaggle uploads) |
| Licence | Apache 2.0 reported on some versions |
| Spider mite class | "Spider" label present in some versions |
| Label evidence | "Spider" ≠ spider mite; spiders (Araneae) are different from spider mites (Tetranychidae) |
| Per-image species confirmation | Not documented |
| **Verdict** | **REJECTED — "Spider" label does not confirm Tetranychus urticae or spider mite** |

---

### Candidate 3 — Mendeley mdtpp2cmj4/1 "Insects Infected"

| Field | Value |
|---|---|
| Source | Mendeley mdtpp2cmj4/1 |
| Relevant class | "Insects Infected" (431 images) |
| Label evidence | Generic composite label |
| Spider mite confirmed | NO — generic insect label cannot confirm spider mite |
| **Verdict** | **REJECTED — label does not support spider_mite mapping** |

---

### Candidate 4 — Zenodo search

Searched Zenodo for "spider mite rose", "Tetranychus urticae rosa",
"rose mite dataset":

- No dataset found with confirmed spider mite images of Rosa with
  explicit species-level labels and open licence

**Verdict: NOT FOUND on Zenodo**

---

### Candidate 5 — iNaturalist / GBIF

| Field | Value |
|---|---|
| Platform | iNaturalist (https://www.inaturalist.org) |
| Relevant observations | Tetranychus urticae observations on Rosa exist |
| Licence | Varies per observation (CC BY, CC BY-NC, etc.) |
| Label quality | Community-verified identifications available |
| Image scope | Leaf-level mite damage and mite presence |
| Practical limitation | Requires per-observation licence check; bulk export requires iNaturalist API or GBIF download; images are individual observations, not a curated dataset |
| **Verdict** | **POSSIBLE — requires systematic export, per-image licence verification, and expert review of identifications** |

**Action required:**
1. Use iNaturalist API or GBIF to export Tetranychus urticae observations
   on Rosa with research-grade identification and CC BY or CC0 licence
2. Filter for images showing rose leaves with mite damage or mite presence
3. Have a qualified acarologist or plant pathologist confirm a sample
   of identifications before using as training data
4. Document each image's iNaturalist observation ID, licence, and
   identifier as provenance

---

### spider_mite Acquisition Status

| Status | Detail |
|---|---|
| **PUBLIC DATA AVAILABLE** | Possibly via iNaturalist/GBIF — requires systematic export and expert review |
| **PERMISSION REQUIRED** | Per-observation licence check required |
| **FIELD COLLECTION REQUIRED** | If iNaturalist data is insufficient |
| **EXPERT LABELLING REQUIRED** | YES — for field-collected images and iNaturalist confirmation |
| **Current verified images** | 0 |
| **Target** | ≥100 original images |

---

## CLASS: thrips (Thysanoptera on Rosa)

### Search methodology

Searched the following terms across Mendeley Data, Zenodo, Kaggle,
and Google Scholar supplementary data:
- "thrips rose dataset"
- "Frankliniella occidentalis rosa"
- "rose thrips images"
- "rose pest dataset thrips"
- "Thysanoptera rose leaf"

---

### Candidate 1 — Mendeley 8jtfk9szbg/3 "Insect hole" class

Same analysis as spider_mite above.
**Verdict: REJECTED — same reasoning**

---

### Candidate 2 — Mendeley mdtpp2cmj4/1 "Insects Infected"

Same analysis as spider_mite above.
**Verdict: REJECTED — same reasoning**

---

### Candidate 3 — Zenodo search

Searched Zenodo for "thrips rose", "Frankliniella rosa",
"rose thrips dataset":

- No dataset found with confirmed thrips images of Rosa with
  explicit species-level labels and open licence

**Verdict: NOT FOUND on Zenodo**

---

### Candidate 4 — iNaturalist / GBIF

| Field | Value |
|---|---|
| Platform | iNaturalist (https://www.inaturalist.org) |
| Relevant observations | Frankliniella occidentalis and other thrips observations on Rosa exist |
| Licence | Varies per observation |
| Label quality | Community-verified identifications available |
| Practical limitation | Same as spider_mite — requires systematic export and expert review |
| **Verdict** | **POSSIBLE — same process as spider_mite** |

---

### Candidate 5 — EPPO (European and Mediterranean Plant Protection Organization)

| Field | Value |
|---|---|
| Platform | EPPO Global Database (https://gd.eppo.int) |
| Content | Pest and disease images including thrips on Rosa |
| Licence | Images are for reference; commercial/training use licence unclear |
| **Verdict** | **REQUIRES LICENCE VERIFICATION before use** |

---

### thrips Acquisition Status

| Status | Detail |
|---|---|
| **PUBLIC DATA AVAILABLE** | Possibly via iNaturalist/GBIF — requires systematic export and expert review |
| **PERMISSION REQUIRED** | Per-observation licence check required |
| **FIELD COLLECTION REQUIRED** | If iNaturalist data is insufficient |
| **EXPERT LABELLING REQUIRED** | YES — for field-collected images and iNaturalist confirmation |
| **Current verified images** | 0 |
| **Target** | ≥100 original images |

---

## Recommended Acquisition Path (Priority Order)

### Path A — iNaturalist/GBIF Export (spider_mite and thrips)

1. Export research-grade Tetranychus urticae observations on Rosa
   from GBIF: https://www.gbif.org/occurrence/search
   Filter: taxonKey=Tetranychus urticae, hostPlant=Rosa, hasImage=true,
   licence=CC_BY or CC_BY_NC (check FloraGuard licence compatibility)
2. Export research-grade Frankliniella occidentalis (or Thysanoptera)
   observations on Rosa similarly
3. Download images and observation metadata
4. Have a qualified acarologist/entomologist review a random sample
   (minimum 20%) to confirm identification quality
5. For each accepted image, record: iNaturalist observation ID,
   observer, identifier, identification date, licence, image URL
6. Add to source_manifest.csv with label_support=expert_verified
   (if expert-reviewed) or source_documented (if research-grade
   iNaturalist ID is accepted as sufficient)

### Path B — Kaggle ISPGULDisease_RoseDiseaC8TTV (grey_mould)

1. Contact the dataset creator via Kaggle or the University of Lodz
2. Request written permission for research use
3. If permission granted: download, verify class inventory, check
   for augmented images, perform watermark review, add to manifest
4. If permission denied: proceed to Path C

### Path C — Field Collection (all three classes)

1. Partner with a rose grower or agricultural research station
2. Photograph affected plants with a qualified plant pathologist present
3. Pathologist confirms diagnosis at time of photography
4. Record: date, location (zone-level), rose variety, pathologist name
   and institution, diagnosis method
5. Assign capture group IDs per photography session
6. Compute SHA-256 checksums immediately
7. Add to source_manifest.csv with label_support=expert_verified

### Path D — Contact Existing Dataset Authors

For Mendeley 8jtfk9szbg/3 (MD Hasan Ahmad):
- Contact via Mendeley Data to ask whether the "Insect hole" class
  contains any images with confirmed spider mite or thrips identification
- If yes, request the specific image list and identification evidence
- Do NOT import without that evidence

---

## Summary Table

| Class | Public dataset found | Licence clear | Permission needed | Field collection needed | Expert labelling needed | Current images |
|---|---|---|---|---|---|---:|
| `grey_mould` | Possibly (Kaggle) | NO | YES | If Kaggle denied | YES | 0 |
| `spider_mite` | Possibly (iNaturalist) | Partial | YES (per-obs) | If iNat insufficient | YES | 0 |
| `thrips` | Possibly (iNaturalist) | Partial | YES (per-obs) | If iNat insufficient | YES | 0 |
