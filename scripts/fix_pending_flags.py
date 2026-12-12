"""
Fix residual stale review flags on 4 rows that cause the audit
to count them as pending_review even though review_status=reviewed_keep.

The audit logic (from dataset_tools.py) counts as pending if:
  status in {pending_review, manual_review}
  OR any flag in {manual_review_required, possible_near_duplicate}

The 2 near-dup pair rows still have capture_grouping_from_observation_id or
reviewed_distinct flags causing issues. The 2 iNat PM images may have a flag
that the audit interprets as requiring review.

Inspect and clean.
"""
import csv
from pathlib import Path

MP = Path(__file__).resolve().parent.parent / "data" / "rose" / "source_manifest.csv"
with MP.open(newline="", encoding="utf-8-sig") as f:
    rd = csv.DictReader(f)
    fields = rd.fieldnames
    rows = list(rd)

TARGETS = {
    "Black Spot_2288.jpg",
    "Fresh Leaf_3115.JPG",
    "inat_pm_336607774_0.jpg",
    "inat_pm_336607774_1.jpg",
}

PENDING_TRIGGER_FLAGS = {"manual_review_required", "possible_near_duplicate"}

for row in rows:
    name = Path(row["path"]).name
    if name in TARGETS:
        print(f"\n{name}:")
        print(f"  review_status : {row['review_status']}")
        print(f"  duplicate_status : {row['duplicate_status']}")
        print(f"  review_flags : {row['review_flags']}")
        flags = [f.strip() for f in row["review_flags"].split(";") if f.strip()]
        bad = [f for f in flags if f in PENDING_TRIGGER_FLAGS]
        print(f"  trigger flags found: {bad}")
        if bad:
            cleaned = [f for f in flags if f not in PENDING_TRIGGER_FLAGS]
            row["review_flags"] = ";".join(cleaned)
            print(f"  -> cleaned: {row['review_flags'][:80]}")

with MP.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(rows)

print("\nDone.")
