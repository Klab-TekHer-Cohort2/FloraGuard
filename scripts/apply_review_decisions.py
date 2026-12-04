"""
Apply the 2026-12-01 AI-assisted visual review decisions to the source manifest.

Actions (all reversible, nothing deleted):
1. QUARANTINE 12 powdery_mildew images (confirmed same-capture duplicates and
   watermarked images) -> data/rose/excluded/powdery_mildew/. Originals also
   remain in the read-only backup data/rose/source_v1/.
2. Move their manifest rows to data/rose/excluded_manifest.csv.
3. Update retained manifest rows:
   - 6 retained near-duplicate-pair members -> duplicate_status=reviewed_distinct
   - black_spot / downy_mildew / healthy classes + retained pair members ->
     watermark_status=not_present (AI-assisted contact-sheet review,
     flag ai_assisted_watermark_review_2026-12-01)
   - the 2 non-powdery pending-review rows -> review_status=source_documented
   - remaining 88 powdery_mildew rows keep review_required / pending_review
     (unresolved watermark status; queued for human full-resolution review)
4. Append every decision to reports/dataset/dataset_change_log.csv.
"""
import csv
import shutil
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
SOURCE = PROJECT / "data" / "rose" / "source"
EXCLUDED = PROJECT / "data" / "rose" / "excluded"
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"
EXCLUDED_MANIFEST = PROJECT / "data" / "rose" / "excluded_manifest.csv"
CHANGE_LOG = PROJECT / "reports" / "dataset" / "dataset_change_log.csv"

# Files to quarantine (relpath, reason)
QUARANTINE = {
    "source/powdery_mildew/r_371.jpg":  "confirmed_duplicate_of_POWDERY_MILDEW_141",
    "source/powdery_mildew/POWDERY_MILDEW_37.jpg": "confirmed_duplicate_of_r_171_plus_visible_watermark",
    "source/powdery_mildew/r_171.jpg": "confirmed_duplicate_of_POWDERY_MILDEW_37_plus_visible_watermark",
    "source/powdery_mildew/POWDERY_MILDEW_4.jpg": "confirmed_duplicate_of_r_561_plus_visible_watermark",
    "source/powdery_mildew/r_561.jpg": "confirmed_duplicate_of_POWDERY_MILDEW_4_plus_visible_watermark",
    "source/powdery_mildew/r_1.jpg":   "confirmed_duplicate_of_rr_34_plus_visible_watermark",
    "source/powdery_mildew/rr_34.jpg": "confirmed_duplicate_of_r_1_plus_visible_watermark",
    "source/powdery_mildew/r_471.jpg": "confirmed_duplicate_of_r_161",
    "source/powdery_mildew/r_221.jpg": "confirmed_duplicate_of_rr_124_plus_visible_watermark",
    "source/powdery_mildew/rr_124.jpg": "confirmed_duplicate_of_r_221_plus_visible_watermark",
    "source/powdery_mildew/r_321.jpg": "confirmed_duplicate_of_rr_54",
    "source/powdery_mildew/r_661.jpg": "confirmed_duplicate_of_r_481",
}

# Retained near-duplicate pair members -> reviewed_distinct
REVIEWED_DISTINCT = {
    "source/black_spot/Black Spot_2288.jpg":   "pair_01_confirmed_distinct_labels_correct",
    "source/healthy/Fresh Leaf_3115.JPG":      "pair_01_confirmed_distinct_labels_correct",
    "source/powdery_mildew/POWDERY_MILDEW_141.jpg": "pair_02_retained_counterpart_quarantined",
    "source/powdery_mildew/r_161.jpg":         "pair_06_retained_counterpart_quarantined",
    "source/powdery_mildew/rr_54.jpg":         "pair_08_retained_counterpart_quarantined",
    "source/powdery_mildew/r_481.jpg":         "pair_09_retained_counterpart_quarantined",
}

WATERMARK_FLAG = "ai_assisted_watermark_review_2026-12-01"
CLEAN_CLASSES = {"black_spot", "downy_mildew", "healthy"}  # contact-sheet review: no watermark text seen


def load_manifest():
    with MANIFEST.open(newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)


def class_of(path: str) -> str:
    return path.split("/")[1]


def main():
    fieldnames, rows = load_manifest()
    by_path = {r["path"]: r for r in rows}
    kept_rows, excluded_rows = [], []

    # 1) quarantine files + split manifest rows
    for rel, reason in QUARANTINE.items():
        src = PROJECT / "data" / "rose" / rel
        row = by_path.get(rel)
        if row is None:
            raise SystemExit(f"manifest row missing for {rel}")
        if src.is_file():
            dst = EXCLUDED / class_of(rel)
            dst.mkdir(parents=True, exist_ok=True)
            shutil.move(str(src), str(dst / src.name))
        row = dict(row)
        row["review_status"] = "rejected"
        row["review_flags"] = (row.get("review_flags", "") + ";" if row.get("review_flags") else "") + f"{reason};quarantined_2026-12-01"
        excluded_rows.append(row)

    # 2) update kept rows
    for row in rows:
        rel = row["path"]
        if rel in QUARANTINE:
            continue
        row = dict(row)
        if rel in REVIEWED_DISTINCT:
            row["duplicate_status"] = "reviewed_distinct"
            row["review_status"] = "source_documented"
            row["review_flags"] = (
                (row["review_flags"] + ";" if row["review_flags"] else "")
                + f"{REVIEWED_DISTINCT[rel]};{WATERMARK_FLAG}"
            )
            row["watermark_status"] = "not_present"
            if "possible_near_duplicate" in row["review_flags"]:
                row["review_flags"] = row["review_flags"].replace("possible_near_duplicate;", "").replace(";possible_near_duplicate", "")
        elif class_of(rel) in CLEAN_CLASSES:
            row["watermark_status"] = "not_present"
            if WATERMARK_FLAG not in (row.get("review_flags") or ""):
                row["review_flags"] = (
                    (row["review_flags"] + ";" if row["review_flags"] else "")
                    + WATERMARK_FLAG
                )
            if "manual_review_required" in (row.get("review_flags") or ""):
                row["review_flags"] = row["review_flags"].replace("manual_review_required;", "").replace(";manual_review_required", "")
        # powdery_mildew non-pair rows: leave watermark/review status as-is (review_required / pending_review)
        kept_rows.append(row)

    # 3) write manifests
    with MANIFEST.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(sorted(kept_rows, key=lambda r: r["path"]))
    with EXCLUDED_MANIFEST.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(excluded_rows)

    # 4) append change-log entries
    with CHANGE_LOG.open("a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        for rel, reason in QUARANTINE.items():
            writer.writerow([
                "v1.1", "2026-12-01", "QUARANTINE", rel, "Powdery Mildew", "powdery_mildew",
                f"Moved {rel} to data/rose/excluded/powdery_mildew/ and manifest row to excluded_manifest.csv",
                reason, "Mendeley 8jtfk9szbg/3", "CC BY 4.0", "AI_ASSISTED_VISUAL_REVIEW",
                "AI-assisted pair review (Kiro 2026-12-01); original preserved in source_v1 and excluded/; human confirmation available on request",
            ])
        for rel, note in REVIEWED_DISTINCT.items():
            writer.writerow([
                "v1.1", "2026-12-01", "DUPLICATE_RESOLUTION", rel, "various", "various",
                "Set duplicate_status=reviewed_distinct; watermark_status=not_present; review_status=source_documented",
                note, "Mendeley 8jtfk9szbg/3", "CC BY 4.0", "AI_ASSISTED_VISUAL_REVIEW",
                f"AI-assisted visual review (Kiro 2026-12-01); {WATERMARK_FLAG}",
            ])
        for cls in CLEAN_CLASSES:
            writer.writerow([
                "v1.1", "2026-12-01", "WATERMARK_REVIEW", f"ALL_{cls.upper()}_IMAGES", cls, cls,
                "Set watermark_status=not_present for all retained class images",
                "AI-assisted contact-sheet visual review found no watermark text overlays",
                "Mendeley 8jtfk9szbg/3", "CC BY 4.0", "AI_ASSISTED_VISUAL_REVIEW",
                f"Thumbnail-scale review (200px); full-resolution human confirmation recommended before final training; {WATERMARK_FLAG}",
            ])

    kept_pm = sum(1 for r in kept_rows if class_of(r["path"]) == "powdery_mildew")
    print(f"kept rows: {len(kept_rows)} (powdery_mildew: {kept_pm})")
    print(f"excluded rows: {len(excluded_rows)}")
    print(f"source images now: {sum(1 for p in SOURCE.rglob('*') if p.suffix.lower() in {'.jpg','.jpeg','.png','.webp'})}")


if __name__ == "__main__":
    main()
