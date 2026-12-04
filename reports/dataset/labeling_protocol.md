# FloraGuard Labeling Protocol

Version: 1.0
Date: 2025
Applies to: data/rose/source/ and any future image acquisitions

---

## 1. Purpose

This protocol defines the evidence required to assign each of the seven
FloraGuard target classes to a rose image. It is designed to prevent
label fabrication, generic symptom mapping, and scientifically
indefensible class assignments.

---

## 2. Required Metadata Fields Per Image

Every image entering the FloraGuard training dataset must have the
following fields documented in source_manifest.csv:

| Field | Description |
|---|---|
| `path` | Relative path from data/rose/ |
| `source_type` | `public_dataset`, `field_collection`, `institutional_collection` |
| `source_name` | Full dataset or collection name |
| `creator` | Author(s) or institution |
| `source_url` | Accessible URL to the source |
| `doi` | DOI if available |
| `license` | Exact licence string (e.g. CC BY 4.0) |
| `original_class` | Label as given by the original source |
| `mapped_class` | FloraGuard target class |
| `label_support` | `source_documented` or `expert_verified` |
| `image_scope` | See Section 4 |
| `group_id` | Capture session ID if known; else empty |
| `group_id_status` | `capture_group`, `dataset_level_only`, or `unavailable` |
| `checksum` | SHA-256 of the image file |
| `width` | Pixel width |
| `height` | Pixel height |
| `review_status` | See Section 6 |
| `source_verified` | `true` or `false` |
| `duplicate_status` | `none_detected`, `reviewed_distinct`, `confirmed_duplicate` |
| `review_flags` | Semicolon-separated flags |
| `label_evidence` | Free text describing the evidence for the label |
| `expert_review` | `not_independently_performed`, `pending`, or reviewer name/institution |
| `watermark_status` | `not_present`, `rights_cleared`, `not_applicable`, `not_assessed`, `review_required` |
| `augmentation_status` | `original` or description of augmentation applied |

---

## 3. Class Definitions and Required Label Evidence

### 3.1 `healthy`

**Definition:** A rose plant part showing no visible signs of disease,
pest infestation, or significant physical damage.

**Acceptable image scopes:** rose_flower, rose_bud, rose_leaf, rose_stem,
whole_rose_plant, rose_bouquet, other_rose_part

**Required evidence:**
- Source explicitly labels the image as healthy, fresh, or disease-free
- OR an expert reviewer confirms absence of disease/pest symptoms
- The plant part must be identifiable as Rosa

**NOT acceptable:**
- A rose flower image with no disease label from a species-only dataset
- An image labelled "healthy" without source documentation
- An image where health status is inferred from visual appearance alone
  without source or expert confirmation

---

### 3.2 `black_spot`

**Definition:** Rose leaves or stems showing symptoms of Diplocarpon rosae
(black spot disease): circular black/dark lesions with fringed margins,
often with yellowing of surrounding tissue.

**Acceptable image scopes:** rose_leaf, rose_stem, whole_rose_plant

**Required evidence:**
- Source explicitly labels the image as black spot on Rosa
- OR mycological/pathological confirmation by a qualified expert
- The source must document that the label refers to Diplocarpon rosae
  or rose black spot specifically, not generic dark spots

**NOT acceptable:**
- Generic "dark spots on leaf" without disease identification
- Black spot on non-Rosa species mapped to this class

---

### 3.3 `powdery_mildew`

**Definition:** Rose plant parts showing symptoms of powdery mildew
(Podosphaera pannosa or similar): white/grey powdery fungal growth on
leaf surfaces, buds, or stems.

**Acceptable image scopes:** rose_leaf, rose_bud, rose_stem, whole_rose_plant

**Required evidence:**
- Source explicitly labels the image as powdery mildew on Rosa
- OR mycological confirmation by a qualified expert

**NOT acceptable:**
- White residue or dust on leaves without disease identification
- Powdery mildew on non-Rosa species mapped to this class without
  explicit scope documentation

---

### 3.4 `downy_mildew`

**Definition:** Rose leaves or stems showing symptoms of downy mildew
(Peronospora sparsa): angular yellow/brown lesions on upper leaf surface
with grey/purple sporulation on the underside.

**Acceptable image scopes:** rose_leaf, rose_stem, whole_rose_plant

**Required evidence:**
- Source explicitly labels the image as downy mildew on Rosa
- OR mycological confirmation by a qualified expert

**NOT acceptable:**
- Generic yellowing or browning without disease identification
- Downy mildew on non-Rosa species

---

### 3.5 `grey_mould`

**Definition:** Rose plant parts showing symptoms of grey mould
(Botrytis cinerea): grey/brown fuzzy fungal growth, typically on
flowers, buds, canes, or foliage under humid conditions.

**Acceptable image scopes:** rose_flower, rose_bud, rose_leaf, rose_stem,
whole_rose_plant, rose_bouquet

**Required evidence:**
- Source explicitly labels the image as grey mould, Botrytis, or
  Botrytis cinerea on Rosa
- OR mycological confirmation by a qualified expert

**NOT acceptable:**
- Generic mould without species identification
- Dry or brown leaves without fungal identification
- "Botrytis" on non-Rosa species without explicit scope documentation
- Any image where the grey mould label is inferred from visual
  appearance alone

---

### 3.6 `spider_mite`

**Definition:** Rose leaves showing symptoms of spider mite infestation
(Tetranychus urticae or other confirmed spider mite species): stippling,
bronzing, fine webbing on leaf undersides, or visible mites.

**Acceptable image scopes:** rose_leaf, whole_rose_plant

**Required evidence:**
- Source explicitly identifies the pest as spider mite (Tetranychus
  urticae or named spider mite species) on Rosa
- OR entomological/acarological confirmation by a qualified expert
- The label must refer to the mite itself or confirmed mite damage,
  not generic insect damage

**NOT acceptable:**
- "Insect hole" — describes a physical symptom, not a confirmed pest
- "Insects infected" — generic composite label
- "Spider" without species confirmation (spiders are not spider mites)
- Generic leaf damage without pest identification
- Any non-Rosa host

---

### 3.7 `thrips`

**Definition:** Rose plant parts showing symptoms of thrips infestation
(Thysanoptera order, typically Frankliniella occidentalis or similar):
silvery/brown streaking on petals, distorted buds, scarring on leaves.

**Acceptable image scopes:** rose_flower, rose_bud, rose_leaf,
whole_rose_plant, rose_bouquet

**Required evidence:**
- Source explicitly identifies the pest as thrips (Thysanoptera order
  or named thrips species) on Rosa
- OR entomological confirmation by a qualified expert

**NOT acceptable:**
- Generic insect damage
- "Insect hole" or "leaf hole"
- "Insects infected" without species identification
- Any non-Rosa host

---

## 4. Image Scope Definitions

| Scope | Description |
|---|---|
| `rose_flower` | Open or partially open rose bloom |
| `rose_bud` | Unopened or partially opened rose bud |
| `rose_leaf` | Individual rose leaf or leaflet |
| `rose_stem` | Rose stem or cane |
| `whole_rose_plant` | Whole plant or multiple plant parts visible |
| `rose_bouquet` | Cut rose bouquet |
| `other_rose_part` | Other identifiable rose part |
| `uncertain` | Plant part not clearly identifiable |
| `not_rose` | Image does not show Rosa |

---

## 5. Label Confidence Levels

| Level | Meaning |
|---|---|
| `source_documented` | Label comes from the original dataset's documented class structure with creator-reported expert involvement |
| `expert_verified` | Label independently confirmed by a qualified plant pathologist, agronomist, or entomologist |
| `review_required` | Evidence is insufficient; image must not enter training until resolved |

---

## 6. Review Status Values

| Status | Meaning |
|---|---|
| `source_documented` | Provenance, checksum, licence, and source label verified |
| `expert_reviewed` | Independent expert has confirmed the label |
| `reviewed_keep` | Human reviewer has inspected the image and confirmed it is acceptable |
| `pending_review` | Image requires human review before it can enter training |
| `rejected` | Image has been rejected; must be removed from source/ |
| `scope_mismatch` | Image scope does not match the class policy |

---

## 7. Watermark Status Values

| Status | Meaning |
|---|---|
| `not_present` | Human visual inspection confirmed no visible watermark |
| `rights_cleared` | Watermark or embedded rights claim present but cleared under the documented licence |
| `not_applicable` | Image type where watermark is not applicable |
| `not_assessed` | Visual inspection not yet performed |
| `review_required` | Potential watermark or rights issue flagged; requires human inspection |

---

## 8. What Constitutes Sufficient Evidence for Each Class

| Class | Minimum evidence | Preferred evidence |
|---|---|---|
| `healthy` | Source-documented healthy/fresh label on Rosa | Expert-confirmed absence of disease/pest |
| `black_spot` | Source-documented black spot label on Rosa | Mycological confirmation |
| `powdery_mildew` | Source-documented powdery mildew label on Rosa | Mycological confirmation |
| `downy_mildew` | Source-documented downy mildew label on Rosa | Mycological confirmation |
| `grey_mould` | Source-documented Botrytis/grey mould label on Rosa | Mycological confirmation |
| `spider_mite` | Source-documented spider mite (named species) label on Rosa | Acarological confirmation |
| `thrips` | Source-documented thrips (Thysanoptera) label on Rosa | Entomological confirmation |

---

## 9. Prohibited Mappings

The following mappings are explicitly prohibited regardless of visual
similarity or source label wording:

| Source label | Prohibited target | Reason |
|---|---|---|
| Insect hole | spider_mite | Physical symptom, not pest identification |
| Insect hole | thrips | Physical symptom, not pest identification |
| Insects infected | spider_mite | Generic composite label |
| Insects infected | thrips | Generic composite label |
| Spider | spider_mite | Spider ≠ spider mite; different taxonomy |
| Mould | grey_mould | Generic; requires species identification |
| Dry leaf | grey_mould | Physical appearance, not disease identification |
| Generic damaged leaf | any disease | Damage cause unidentified |
| Rose flower (species only) | healthy | Species label ≠ health status label |
| Leaf hole | spider_mite or thrips | Physical symptom, not pest identification |

---

## 10. Field Collection Protocol

If images are collected in the field to fill missing classes:

1. Photograph the affected plant part clearly.
2. Record GPS coordinates (zone-level only, not farm-specific).
3. Record date, time, and weather conditions.
4. Record the rose variety if known.
5. Have a qualified plant pathologist or agricultural expert confirm
   the diagnosis before assigning a class label.
6. Record the expert's name, institution, and confirmation method.
7. Assign a unique capture group ID to images from the same session.
8. Compute SHA-256 checksum immediately after capture.
9. Document augmentation status as `original`.
10. Do not use the image in training until all manifest fields are
    complete and review_status is set to `expert_reviewed`.
