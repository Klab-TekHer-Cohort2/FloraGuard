"""Check what powdery_mildew images we have and what more Mendeley could supply."""
import csv
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
src_pm = []
for mf in ["data/rose/source_manifest.csv", "data/rose/excluded_manifest.csv"]:
    p = PROJECT / mf
    with p.open(newline="", encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            if r["mapped_class"] == "powdery_mildew":
                src_pm.append(Path(r["path"]).name)

print(f"Total powdery_mildew processed (kept + excluded): {len(src_pm)}")

r_nums, rr_nums, pm_nums = [], [], []
for n in src_pm:
    stem = n.replace(".jpg","").replace(".JPG","")
    if stem.startswith("rr_"):
        v = stem.replace("rr_","")
        if v.isdigit(): rr_nums.append(int(v))
    elif stem.startswith("r_"):
        v = stem.replace("r_","")
        if v.isdigit(): r_nums.append(int(v))
    elif stem.startswith("POWDERY_MILDEW_"):
        v = stem.replace("POWDERY_MILDEW_","")
        if v.isdigit(): pm_nums.append(int(v))

if r_nums:  print(f"r_   range used: {min(r_nums)}-{max(r_nums)} ({len(r_nums)} files)")
if rr_nums: print(f"rr_  range used: {min(rr_nums)}-{max(rr_nums)} ({len(rr_nums)} files)")
if pm_nums: print(f"PM_  range used: {min(pm_nums)}-{max(pm_nums)} ({len(pm_nums)} files)")
print()
print("Mendeley 8jtfk9szbg/3 reports 1000 powdery_mildew originals.")
print(f"We have used {len(src_pm)} of them.")
print(f"Remaining in source (not downloaded): ~{1000 - len(src_pm)}")
print()
print("Additional powdery_mildew source available:")
print("  - Mendeley mdtpp2cmj4/1: no powdery_mildew class")
print("  - Mendeley 7z67nyc57w/1 (FlowerNet): has powdery_mildew, CC BY 4.0, 512x512")
print("  - Both require browser download from Mendeley.")
