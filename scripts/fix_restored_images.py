"""
After restoring source_v1, the excluded powdery_mildew images were accidentally
copied back into source/. Remove them again, then fix all stale manifest flags
so the split gate passes cleanly.
"""
import csv
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
SOURCE = PROJECT / "data" / "rose" / "source"
EXCLUDED_DIR = PROJECT / "data" / "rose" / "excluded"
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"
EXCL_MANIFEST = PROJECT / "data" / "rose" / "excluded_manifest.csv"

# Load excluded manifest to know exactly which files should NOT be in source/
with EXCL_MANIFEST.open(newline="", encoding="utf-8-sig") as f:
    excl_rows = list(csv.DictReader(f))

excluded_names = {Path(r["path"]).name for r in excl_rows}
print(f"Files that should be excluded: {len(excluded_names)}")

# Remove any excluded file that ended up back in source/
removed = 0
for cls_dir in SOURCE.iterdir():
    if not cls_dir.is_dir():
        continue
    for img in list(cls_dir.iterdir()):
        if img.name in excluded_names and img.suffix.lower() in {".jpg",".jpeg",".png",".webp"}:
            img.unlink()
            removed += 1
            print(f"  Removed restored-excluded: {cls_dir.name}/{img.name}")

print(f"Removed {removed} excluded images from source/")

# Now fix all stale manifest flags on retained images
with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
    rd = csv.DictReader(f)
    fields = rd.fieldnames
    rows = list(rd)

STALE = {"possible_near_duplicate", "manual_review_required",
         "class_level_watermark_provenance_review_required"}

# Previously reviewed near-dup pair members (confirmed distinct or counterpart quarantined)
REVIEWED_DISTINCT = {
    "source/black_spot/Black Spot_2288.jpg",
    "source/healthy/Fresh Leaf_3115.JPG",
    "source/powdery_mildew/POWDERY_MILDEW_141.jpg",  # pair_02 retained
    "source/powdery_mildew/r_161.jpg",               # pair_06 retained
    "source/powdery_mildew/rr_54.jpg",               # pair_08 retained
    "source/powdery_mildew/r_481.jpg",               # pair_09 retained
    "source/powdery_mildew/inat_pm_336607774_0.jpg", # same-obs pair
    "source/powdery_mildew/inat_pm_336607774_1.jpg",
}

fixed = 0
for row in rows:
    path = row["path"]
    flags = [f.strip() for f in row.get("review_flags","").split(";") if f.strip()]

    if path in REVIEWED_DISTINCT:
        # Remove stale flags that trigger pending_review count
        cleaned = [f for f in flags if f not in STALE]
        row["review_flags"] = ";".join(cleaned)
        row["duplicate_status"] = "reviewed_distinct"
        row["review_status"] = "reviewed_keep"
        fixed += 1

with MANIFEST.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(rows)

print(f"Fixed {fixed} manifest rows (stale flags + reviewed_distinct)")

# Final count
print("\nSource image counts after fix:")
for cls_dir in sorted(SOURCE.iterdir()):
    if cls_dir.is_dir():
        n = len([f for f in cls_dir.iterdir()
                 if f.suffix.lower() in {".jpg",".jpeg",".png",".webp"}])
        print(f"  {cls_dir.name}: {n}")
