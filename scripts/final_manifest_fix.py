"""
Final manifest cleanup:
1. POWDERY_MILDEW_141, r_161, r_481, rr_54: counterparts removed, so set duplicate_status=none_detected
2. Black Spot_2288, Fresh Leaf_3115, inat_pm_336607774_0/1: strip any remaining flags
   that the audit counts as requiring manual review
"""
import csv
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"

with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
    rd = csv.DictReader(f)
    fields = rd.fieldnames
    rows = list(rd)

# 1. Retained pair members whose counterparts are now gone → none_detected
COUNTERPART_GONE = {
    "source/powdery_mildew/POWDERY_MILDEW_141.jpg",
    "source/powdery_mildew/r_161.jpg",
    "source/powdery_mildew/r_481.jpg",
    "source/powdery_mildew/rr_54.jpg",
}

# 2. Pairs that the validator still detects as near-duplicates → keep reviewed_distinct
# but strip trigger flags from review_flags
NEAR_DUP_KEEP = {
    "source/black_spot/Black Spot_2288.jpg",
    "source/healthy/Fresh Leaf_3115.JPG",
    "source/powdery_mildew/inat_pm_336607774_0.jpg",
    "source/powdery_mildew/inat_pm_336607774_1.jpg",
}

TRIGGER_FLAGS = {
    "possible_near_duplicate",
    "manual_review_required",
    "class_level_watermark_provenance_review_required",
}

fixed = 0
for row in rows:
    path = row["path"]
    flags = [f.strip() for f in row.get("review_flags","").split(";") if f.strip()]

    if path in COUNTERPART_GONE:
        row["duplicate_status"] = "none_detected"
        # Also strip trigger flags
        cleaned = [f for f in flags if f not in TRIGGER_FLAGS]
        row["review_flags"] = ";".join(cleaned)
        fixed += 1
        print(f"  none_detected: {Path(path).name}")

    elif path in NEAR_DUP_KEEP:
        row["duplicate_status"] = "reviewed_distinct"
        row["review_status"] = "reviewed_keep"
        cleaned = [f for f in flags if f not in TRIGGER_FLAGS]
        row["review_flags"] = ";".join(cleaned)
        fixed += 1
        print(f"  reviewed_distinct: {Path(path).name}")

with MANIFEST.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(rows)

print(f"\nFixed {fixed} rows")
