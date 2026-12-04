"""
Apply visual review decisions from the 5 black_spot→downy_mildew error review.
Also documents the iNaturalist host-plant limitation formally.
Does NOT delete any image. Flags questionable labels in the manifest.
All changes are audited in the change log.

Decisions:
  Black Spot_276.jpg   : label suspicious (tiny tip mark, mostly healthy-looking)
                         → review_flags += 'label_suspect_possible_mislabel'
                         → review_status = 'pending_review'  (pull from training)
  Black Spot_1358.JPG  : label ambiguous (severe chlorosis, model's downy_mildew plausible)
                         → review_flags += 'label_ambiguous_chlorosis_pattern'
                         → review_status = 'pending_review'
  Black Spot_1658.JPG  : label ambiguous (similar pattern to 1358)
                         → review_flags += 'label_ambiguous_chlorosis_pattern'
                         → review_status = 'pending_review'
  Black Spot_1628.JPG  : label ambiguous (mixed yellowing/darkening)
                         → review_flags += 'label_ambiguous_mixed_symptoms'
                         → review_status = 'pending_review'
  Black Spot_1478.JPG  : label CORRECT (clear dark circular lesion visible)
                         → review_flags += 'label_verified_classic_black_spot_morphology'
                         → review_status stays reviewed_keep
                         → model_error = genuine model confusion, not label error

For the iNaturalist classes (spider_mite, thrips, grey_mould):
  All 424 iNat rows get an additional flag documenting the host-plant limitation explicitly:
  'plant_host_unconfirmed_rosa_documented_2026-12-04'
  (This is already in review_flags as plant_host_unconfirmed_rosa — this adds a dated record)
"""

import csv
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"
CHANGE_LOG = PROJECT / "reports" / "dataset" / "dataset_change_log.csv"
TODAY = "2026-12-04"

# Black spot error review decisions
BS_DECISIONS = {
    "source/black_spot/Black Spot_276.jpg": {
        "flag": "label_suspect_possible_mislabel;error_review_2026-12-04",
        "status": "pending_review",
        "note": "Visual review: tiny tip mark only, no clear black spot lesions. Source label may be wrong. Pull from training until expert confirms.",
    },
    "source/black_spot/Black Spot_1358.JPG": {
        "flag": "label_ambiguous_chlorosis_pattern;error_review_2026-12-04",
        "status": "pending_review",
        "note": "Visual review: severe yellow-brown chlorosis without clear circular black spot lesions. Model prediction (downy_mildew) plausible. Expert confirmation needed.",
    },
    "source/black_spot/Black Spot_1658.JPG": {
        "flag": "label_ambiguous_chlorosis_pattern;error_review_2026-12-04",
        "status": "pending_review",
        "note": "Visual review: similar chlorosis pattern to 1358. Label ambiguous. Pending expert review.",
    },
    "source/black_spot/Black Spot_1628.JPG": {
        "flag": "label_ambiguous_mixed_symptoms;error_review_2026-12-04",
        "status": "pending_review",
        "note": "Visual review: mixed yellowing and darkening, not classic black spot morphology. Pending expert review.",
    },
    "source/black_spot/Black Spot_1478.JPG": {
        "flag": "label_verified_classic_black_spot_morphology;error_review_2026-12-04",
        "status": "reviewed_keep",
        "note": "Visual review: clear small dark circular lesion confirmed. Source label CORRECT. This is a genuine model error, not a label problem.",
    },
}

INAT_HOST_FLAG = "plant_host_unconfirmed_rosa_documented_2026-12-04"

with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
    rd = csv.DictReader(f)
    fields = rd.fieldnames
    rows = list(rd)

changed = 0
inat_flagged = 0

for row in rows:
    path = row["path"]

    # Apply black spot error review decisions
    if path in BS_DECISIONS:
        dec = BS_DECISIONS[path]
        existing_flags = row["review_flags"] or ""
        # avoid duplicate flags
        new_flags = [f for f in dec["flag"].split(";") if f not in existing_flags]
        row["review_flags"] = (existing_flags + ";" if existing_flags else "") + ";".join(new_flags)
        row["review_status"] = dec["status"]
        changed += 1
        print(f"  BS review: {Path(path).name} -> {dec['status']}")

    # Document iNat host-plant limitation with dated flag
    if "inaturalist" in row.get("source_name", "").lower():
        existing_flags = row["review_flags"] or ""
        if INAT_HOST_FLAG not in existing_flags:
            row["review_flags"] = (existing_flags + ";" if existing_flags else "") + INAT_HOST_FLAG
            inat_flagged += 1

with MANIFEST.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(rows)

print(f"\nBlack spot decisions applied: {changed}")
print(f"iNat host-plant flag added: {inat_flagged} rows")

# Append to change log
with CHANGE_LOG.open("a", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    for path, dec in BS_DECISIONS.items():
        w.writerow([
            "v1.1", TODAY, "ERROR_REVIEW", path,
            "Black Spot", "black_spot",
            f"review_status -> {dec['status']}; flags += {dec['flag'].split(';')[0]}",
            dec["note"],
            "Mendeley 8jtfk9szbg/3", "CC BY 4.0", "AI_VISUAL_REVIEW_2026-12-04",
            "Based on visual inspection of black_spot→downy_mildew misclassification errors",
        ])
    w.writerow([
        "v1.1", TODAY, "INAT_HOST_DOCUMENTATION", "ALL_424_INAT_IMAGES",
        "spider_mite/thrips/grey_mould", "spider_mite/thrips/grey_mould",
        f"Added flag {INAT_HOST_FLAG} to all iNaturalist rows",
        "Formal documentation that Rosa host plant is unconfirmed for all iNaturalist images",
        "iNaturalist", "CC-BY/CC-BY-SA/CC0/CC-BY-NC", "PROVENANCE_DOCUMENTATION",
        "Organism taxon confirmed; host plant (Rosa) not confirmed in source metadata",
    ])

print("Change log updated.")
