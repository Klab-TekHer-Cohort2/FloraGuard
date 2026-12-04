import csv
from collections import Counter
from pathlib import Path

SM = Path("data/rose/split_manifest.csv")
with SM.open(newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))

print("Total split rows:", len(rows))
print("Columns:", rows[0].keys() if rows else "none")

for split in ["train", "validation", "test"]:
    sub = [r for r in rows if r.get("split") == split]
    cnt = Counter(r["class_name"] for r in sub)
    total = len(sub)
    print(f"{split}: {total} total -> {dict(cnt)}")

# Check 792 source images vs split rows
src = Path("data/rose/source")
src_count = sum(1 for p in src.rglob("*") if p.suffix.lower() in {".jpg",".jpeg",".png",".webp"})
print(f"\nSource images on disk: {src_count}")
print(f"Split manifest rows: {len(rows)}")
print(f"Difference (excluded): {src_count - len(rows)}")

# Expected 70/15/15
total = len(rows)
print(f"\nExpected 70/15/15 of {total}: train={int(total*0.7)} val={int(total*0.15)} test={int(total*0.15)}")
