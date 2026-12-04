"""
Change iNaturalist rows from capture_group -> unavailable so the
stratified-fallback splitter handles them individually, producing
balanced train/val/test splits instead of packing entire capture
groups into one split.
"""
import csv
from pathlib import Path

MP = Path(__file__).resolve().parent.parent / "data" / "rose" / "source_manifest.csv"

with MP.open(newline="", encoding="utf-8-sig") as f:
    rd = csv.DictReader(f)
    fields = rd.fieldnames
    rows = list(rd)

updated = 0
for r in rows:
    if "inaturalist" in r.get("source_name", "").lower():
        r["group_id_status"] = "unavailable"
        r["group_id"] = ""
        updated += 1

with MP.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    w.writerows(rows)

print(f"Updated {updated} iNat rows: group_id_status=unavailable, group_id cleared")
