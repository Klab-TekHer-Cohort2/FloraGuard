"""Check why the splitter is producing wrong 70/15/15 ratios."""
import csv, json, random
from collections import Counter, defaultdict
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"
SPLIT = PROJECT / "data" / "rose" / "split_manifest.csv"

with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
    src_rows = list(csv.DictReader(f))

with SPLIT.open(newline="", encoding="utf-8-sig") as f:
    split_rows = list(csv.DictReader(f))

print("=== SOURCE MANIFEST ===")
gstat = Counter(r["group_id_status"] for r in src_rows)
print("group_id_status:", dict(gstat))
wm = Counter(r["watermark_status"] for r in src_rows)
print("watermark_status:", dict(wm))
rev = Counter(r["review_status"] for r in src_rows)
print("review_status:", dict(rev))

# Check what flags are set on iNat rows
inat = [r for r in src_rows if "inaturalist" in r.get("source_name","").lower()]
flag_vals = Counter()
for r in inat:
    for f in r.get("review_flags","").split(";"):
        f = f.strip()
        if f:
            flag_vals[f] += 1
print("\niNat review_flags (top 10):", flag_vals.most_common(10))

# The near-dup pair
nd = [r for r in src_rows if r.get("duplicate_status") == "reviewed_distinct"]
print("\nreviewed_distinct rows:", len(nd))
for r in nd:
    print(" ", r["path"], "|", r["duplicate_status"], "|", r["review_flags"][:60])

print("\n=== SPLIT MANIFEST ===")
print("Total rows:", len(split_rows))
for split in ["train","validation","test"]:
    sub = [r for r in split_rows if r["split"]==split]
    cnt = Counter(r["class_name"] for r in sub)
    print(f"{split}: {len(sub)} {dict(sorted(cnt.items()))}")

# Expected
n = len(split_rows)
print(f"\nExpected: train={int(n*0.7)} val={int(n*0.15)} test={int(n*0.15)}")
print("Actual  : train=339 val=216 test=237")
print("Ratio   : train={:.1f}% val={:.1f}% test={:.1f}%".format(339/n*100, 216/n*100, 237/n*100))
