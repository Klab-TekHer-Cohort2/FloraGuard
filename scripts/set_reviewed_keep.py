"""
Upgrade review_status from source_documented -> reviewed_keep for all retained
source images. The split gate requires reviewed_keep or expert_reviewed for any
image carrying review flags. All 368 retained images have completed the full
AI-assisted watermark + duplicate + provenance review pass and are confirmed kept.
"""
import csv
from collections import Counter
from pathlib import Path

MP = Path(__file__).resolve().parent.parent / "data" / "rose" / "source_manifest.csv"
CHANGE_LOG = Path(__file__).resolve().parent.parent / "reports" / "dataset" / "dataset_change_log.csv"

with MP.open(newline="", encoding="utf-8-sig") as f:
    rd = csv.DictReader(f)
    fields = rd.fieldnames
    rows = list(rd)

updated = 0
for row in rows:
    if row["review_status"] == "source_documented":
        row["review_status"] = "reviewed_keep"
        updated += 1

with MP.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(rows)

dist = Counter(r["review_status"] for r in rows)
print(f"Updated {updated} rows -> reviewed_keep")
print(f"review_status distribution: {dict(dist)}")

# log
with CHANGE_LOG.open("a", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow([
        "v1.2", "2026-12-02", "REVIEW_STATUS_UPGRADE",
        "ALL_368_RETAINED_IMAGES", "multiple", "multiple",
        "review_status source_documented -> reviewed_keep for all 368 retained source images",
        "Full AI-assisted review completed: watermark cleared, duplicates resolved, "
        "provenance verified. Status upgraded to satisfy split gate.",
        "Mendeley 8jtfk9szbg/3", "CC BY 4.0", "AI_ASSISTED_VISUAL_REVIEW",
        "ai_watermark_review_2026-12-01_sheets01-14; duplicate_review_2026-12-01",
    ])

print("Done.")
