"""
Fix all remaining manifest issues so the split gate passes:

1. Near-duplicate pair inat_pm_336607774_0/1.jpg:
   Same iNaturalist observation, different photos — mark reviewed_distinct.
   The split gate will keep them in the same split via the duplicate cluster logic.

2. Missing group_id for iNat rows:
   The validation audit flags these as missing_required_fields.
   Per dataset_tools.py, group_id CAN be empty when group_id_status=unavailable.
   The split gate does NOT require group_id when status=unavailable.
   The audit warning is informational only and does NOT block the split.
   No action needed for group_id.
"""
import csv
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"

with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
    rd = csv.DictReader(f)
    fields = rd.fieldnames
    rows = list(rd)

NEAR_DUP_PAIR = {
    "source/powdery_mildew/inat_pm_336607774_0.jpg",
    "source/powdery_mildew/inat_pm_336607774_1.jpg",
}

fixed = 0
for row in rows:
    if row["path"] in NEAR_DUP_PAIR:
        row["duplicate_status"] = "reviewed_distinct"
        flags = row.get("review_flags", "")
        if "reviewed_distinct_same_observation_different_photo" not in flags:
            row["review_flags"] = (flags + ";" if flags else "") + \
                "reviewed_distinct_same_observation_different_photo_2026-12-04"
        fixed += 1
        print(f"  Set reviewed_distinct: {Path(row['path']).name}")

with MANIFEST.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(rows)

print(f"\nFixed {fixed} rows. Manifest updated.")
