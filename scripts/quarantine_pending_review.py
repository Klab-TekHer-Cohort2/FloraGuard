"""
Move the 4 ambiguous black_spot images to data/rose/excluded/black_spot/.
Update source_manifest.csv (remove rows) and excluded_manifest.csv (add rows).
Originals are preserved in data/rose/source_v1/black_spot/ (read-only backup).
"""
import csv, shutil
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
SOURCE = PROJECT / "data" / "rose" / "source"
EXCLUDED = PROJECT / "data" / "rose" / "excluded"
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"
EXCL_MANIFEST = PROJECT / "data" / "rose" / "excluded_manifest.csv"
CHANGE_LOG = PROJECT / "reports" / "dataset" / "dataset_change_log.csv"
TODAY = "2026-12-04"

# The 4 ambiguous black_spot images
QUARANTINE_PATHS = {
    "source/black_spot/Black Spot_276.jpg",
    "source/black_spot/Black Spot_1358.JPG",
    "source/black_spot/Black Spot_1628.JPG",
    "source/black_spot/Black Spot_1658.JPG",
}

with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
    rd = csv.DictReader(f)
    fields = rd.fieldnames
    rows = list(rd)

with EXCL_MANIFEST.open(newline="", encoding="utf-8-sig") as f:
    rd2 = csv.DictReader(f)
    excl_fields = rd2.fieldnames
    excl_rows = list(rd2)

kept, quarantined = [], []
for row in rows:
    if row["path"] in QUARANTINE_PATHS:
        # Move physical file
        src = PROJECT / "data" / "rose" / row["path"]
        if src.is_file():
            dst_dir = EXCLUDED / "black_spot"
            dst_dir.mkdir(parents=True, exist_ok=True)
            shutil.move(str(src), str(dst_dir / src.name))
            print(f"  moved: {src.name}")
        # Update row for excluded manifest
        row = dict(row)
        row["review_status"] = "pending_review"
        row["review_flags"] = row["review_flags"] + ";quarantined_2026-12-04_pending_expert_label_review"
        quarantined.append(row)
    else:
        kept.append(row)

# Write updated manifests
with MANIFEST.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(kept)

with EXCL_MANIFEST.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=excl_fields)
    w.writeheader()
    w.writerows(excl_rows + quarantined)

# Change log
with CHANGE_LOG.open("a", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    for row in quarantined:
        w.writerow([
            "v1.2", TODAY, "QUARANTINE_LABEL_REVIEW", row["path"],
            "Black Spot", "black_spot",
            "Moved to excluded/black_spot/ pending expert label confirmation",
            "Visual error review: image does not show classic black spot morphology; "
            "model predicted downy_mildew with high confidence; label ambiguous",
            "Mendeley 8jtfk9szbg/3", "CC BY 4.0", "AI_VISUAL_REVIEW_2026-12-04",
            "Original preserved in source_v1/black_spot/; reversible",
        ])

print(f"\nQuarantined: {len(quarantined)} black_spot images")
print(f"Source manifest rows remaining: {len(kept)}")
print(f"Excluded manifest rows total: {len(excl_rows) + len(quarantined)}")
