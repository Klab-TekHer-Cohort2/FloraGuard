"""Full training readiness check — Task 1 & 2."""
import csv
import json
import subprocess
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent

# ── Task 1: run live validation ───────────────────────────────────────────────
result = subprocess.run(
    [sys.executable, "dataset_tools.py", "validate",
     "--data-dir", "data/rose/source",
     "--output-dir", "reports/dataset"],
    cwd=PROJECT, capture_output=True, text=True
)
if result.returncode != 0:
    print("VALIDATION ERROR:", result.stderr[:500])
    sys.exit(1)

report = json.loads(Path(PROJECT / "reports/dataset/dataset_validation.json").read_text(encoding="utf-8"))

print("=" * 55)
print("TASK 1 — CURRENT DATASET (live validation)")
print("=" * 55)
print(f"Total files reviewed : {report['total_files_reviewed']}")
print(f"Valid images         : {report['valid_images']}")
print(f"Corrupted            : {len(report['corrupted_images'])}")
print(f"Invalid format       : {len(report['invalid_images'])}")
print(f"Exact duplicate grps : {len(report['exact_duplicate_groups'])}")
print(f"Near-dup pairs       : {len(report['possible_near_duplicate_pairs'])}")
print()
print("Images per class:")
for cls, cnt in report["counts_per_class"].items():
    flag = "✅" if cnt >= 1 else "❌ EMPTY"
    print(f"  {cls:<20} {cnt:>4}  {flag}")
print(f"\nMissing classes: {report['missing_classes']}")

# ── Manifest audit ────────────────────────────────────────────────────────────
with Path(PROJECT / "data/rose/source_manifest.csv").open(newline="", encoding="utf-8-sig") as f:
    rows = list(csv.DictReader(f))

from collections import Counter
wm   = Counter(r["watermark_status"] for r in rows)
rev  = Counter(r["review_status"]     for r in rows)
dup  = Counter(r["duplicate_status"]  for r in rows)
sver = sum(1 for r in rows if r.get("source_verified","").lower() in {"true","1","yes"})

print()
print("Manifest audit:")
print(f"  Total rows          : {len(rows)}")
print(f"  source_verified=true: {sver}")
print(f"  watermark_status    : {dict(wm)}")
print(f"  review_status       : {dict(rev)}")
print(f"  duplicate_status    : {dict(dup)}")

# ── Task 2: attempt split ─────────────────────────────────────────────────────
print()
print("=" * 55)
print("TASK 2 — SPLIT GATE CHECK")
print("=" * 55)
split_result = subprocess.run(
    [sys.executable, "dataset_tools.py", "split",
     "--data-dir", "data/rose",
     "--source-dir", "data/rose/source",
     "--source-manifest", "data/rose/source_manifest.csv",
     "--output", "data/rose/split_manifest.csv",
     "--seed", "42"],
    cwd=PROJECT, capture_output=True, text=True
)
if split_result.returncode == 0:
    print("SPLIT: PASSED")
    if Path(PROJECT / "data/rose/split_manifest.csv").exists():
        with Path(PROJECT / "data/rose/split_manifest.csv").open(newline="", encoding="utf-8-sig") as f:
            splits = list(csv.DictReader(f))
        sc = Counter((r["split"], r["class_name"]) for r in splits)
        print(f"Total split rows: {len(splits)}")
        for s in ["train","validation","test"]:
            print(f"  {s}: {sum(v for (sp,_),v in sc.items() if sp==s)}")
else:
    err = (split_result.stderr or split_result.stdout).strip()
    print(f"SPLIT: BLOCKED")
    print(f"Reason: {err[:300]}")
    if report["missing_classes"]:
        print()
        print("FINAL 7-CLASS TRAINING BLOCKED")
        print("Missing:", ", ".join(report["missing_classes"]))
