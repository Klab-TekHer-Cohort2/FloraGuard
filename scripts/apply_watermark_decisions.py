"""
Apply the full 84-image powdery_mildew watermark review decisions.
Reviewed across sheets 01-14 (AI-assisted visual review, 2026-12-01).

KEEP  -> watermark_status=not_present, review_status=source_documented
REJECT -> quarantine to data/rose/excluded/powdery_mildew/, row -> excluded_manifest.csv
"""
import csv, shutil
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
SOURCE = PROJECT / "data" / "rose" / "source"
EXCLUDED = PROJECT / "data" / "rose" / "excluded"
MANIFEST = PROJECT / "data" / "rose" / "source_manifest.csv"
EXCL_MANIFEST = PROJECT / "data" / "rose" / "excluded_manifest.csv"
CHANGE_LOG = PROJECT / "reports" / "dataset" / "dataset_change_log.csv"

REVIEW_FLAG = "ai_watermark_review_2026-12-01_sheets01-14"

# All 84 pending powdery_mildew images with their decisions
# True = KEEP (watermark_status -> not_present), False = REJECT (quarantine)
DECISIONS = {
    # Sheet 01
    "source/powdery_mildew/POWDERY_MILDEW_104.jpg": True,
    "source/powdery_mildew/POWDERY_MILDEW_11.jpg":  True,
    "source/powdery_mildew/POWDERY_MILDEW_121.jpg": False,  # UMIS text
    "source/powdery_mildew/POWDERY_MILDEW_14.jpg":  True,
    "source/powdery_mildew/POWDERY_MILDEW_144.jpg": True,
    "source/powdery_mildew/POWDERY_MILDEW_24.jpg":  True,
    # Sheet 02
    "source/powdery_mildew/POWDERY_MILDEW_27.jpg":  False,  # faint "cle" text
    "source/powdery_mildew/POWDERY_MILDEW_41.jpg":  True,
    "source/powdery_mildew/POWDERY_MILDEW_44.jpg":  True,
    "source/powdery_mildew/POWDERY_MILDEW_51.jpg":  False,  # faint "s"
    "source/powdery_mildew/POWDERY_MILDEW_57.jpg":  False,  # alamy
    "source/powdery_mildew/POWDERY_MILDEW_77.jpg":  True,
    # Sheet 03
    "source/powdery_mildew/POWDERY_MILDEW_84.jpg":  True,
    "source/powdery_mildew/POWDERY_MILDEW_94.jpg":  False,  # alamy
    "source/powdery_mildew/r_101.jpg":              True,
    "source/powdery_mildew/r_107.jpg":              True,
    "source/powdery_mildew/r_127.jpg":              False,  # faint "d"
    "source/powdery_mildew/r_134.jpg":              True,
    # Sheet 04
    "source/powdery_mildew/r_147.jpg":              False,  # faint "g"
    "source/powdery_mildew/r_151.jpg":              False,  # faint "e"
    "source/powdery_mildew/r_181.jpg":              True,
    "source/powdery_mildew/r_191.jpg":              True,
    "source/powdery_mildew/r_201.jpg":              True,
    "source/powdery_mildew/r_21.jpg":               False,  # faint watermark bottom-right
    # Sheet 05
    "source/powdery_mildew/r_211.jpg":              True,
    "source/powdery_mildew/r_231.jpg":              True,
    "source/powdery_mildew/r_241.jpg":              True,
    "source/powdery_mildew/r_251.jpg":              True,
    "source/powdery_mildew/r_261.jpg":              True,
    "source/powdery_mildew/r_271.jpg":              True,
    # Sheet 06
    "source/powdery_mildew/r_281.jpg":              False,  # alamy
    "source/powdery_mildew/r_291.jpg":              True,
    "source/powdery_mildew/r_301.jpg":              True,
    "source/powdery_mildew/r_311.jpg":              True,
    "source/powdery_mildew/r_331.jpg":              True,
    "source/powdery_mildew/r_341.jpg":              False,  # umsis
    # Sheet 07
    "source/powdery_mildew/r_351.jpg":              True,
    "source/powdery_mildew/r_361.jpg":              True,
    "source/powdery_mildew/r_381.jpg":              True,
    "source/powdery_mildew/r_391.jpg":              True,
    "source/powdery_mildew/r_401.jpg":              True,
    "source/powdery_mildew/r_411.jpg":              True,
    # Sheet 08
    "source/powdery_mildew/r_421.jpg":              False,  # faint "d"
    "source/powdery_mildew/r_431.jpg":              True,
    "source/powdery_mildew/r_441.jpg":              True,
    "source/powdery_mildew/r_451.jpg":              False,  # faint "o"
    "source/powdery_mildew/r_461.jpg":              True,
    "source/powdery_mildew/r_491.jpg":              False,  # faint "d"
    # Sheet 09
    "source/powdery_mildew/r_501.jpg":              True,
    "source/powdery_mildew/r_502.jpg":              True,
    "source/powdery_mildew/r_511.jpg":              True,
    "source/powdery_mildew/r_521.jpg":              False,  # alamy
    "source/powdery_mildew/r_531.jpg":              True,
    "source/powdery_mildew/r_541.jpg":              True,
    # Sheet 10
    "source/powdery_mildew/r_551.jpg":              True,
    "source/powdery_mildew/r_571.jpg":              True,
    "source/powdery_mildew/r_581.jpg":              True,
    "source/powdery_mildew/r_591.jpg":              True,
    "source/powdery_mildew/r_601.jpg":              False,  # alamy
    "source/powdery_mildew/r_61.jpg":               False,  # faint "s"
    # Sheet 11
    "source/powdery_mildew/r_611.jpg":              True,
    "source/powdery_mildew/r_621.jpg":              True,
    "source/powdery_mildew/r_631.jpg":              True,
    "source/powdery_mildew/r_641.jpg":              True,
    "source/powdery_mildew/r_651.jpg":              True,
    "source/powdery_mildew/r_671.jpg":              False,  # alamy + "s"
    # Sheet 12
    "source/powdery_mildew/r_681.jpg":              True,
    "source/powdery_mildew/r_691.jpg":              True,
    "source/powdery_mildew/r_7.jpg":                True,
    "source/powdery_mildew/r_71.jpg":               True,
    "source/powdery_mildew/r_74.jpg":               True,
    "source/powdery_mildew/r_81.jpg":               True,
    # Sheet 13
    "source/powdery_mildew/rr_114.jpg":             True,
    "source/powdery_mildew/rr_117.jpg":             True,
    "source/powdery_mildew/rr_131.jpg":             True,
    "source/powdery_mildew/rr_137.jpg":             True,
    "source/powdery_mildew/rr_17.jpg":              True,
    "source/powdery_mildew/rr_31.jpg":              True,
    # Sheet 14
    "source/powdery_mildew/rr_47.jpg":              False,  # faint "e"
    "source/powdery_mildew/rr_64.jpg":              True,
    "source/powdery_mildew/rr_67.jpg":              True,
    "source/powdery_mildew/rr_87.jpg":              False,  # umsis
    "source/powdery_mildew/rr_91.jpg":              True,
    "source/powdery_mildew/rr_97.jpg":              True,
}

assert len(DECISIONS) == 84, f"Expected 84 decisions, got {len(DECISIONS)}"

KEEP = {k for k, v in DECISIONS.items() if v}
REJECT = {k for k, v in DECISIONS.items() if not v}

print(f"KEEP: {len(KEEP)}  REJECT: {len(REJECT)}")


def load_csv(path):
    with path.open(newline="", encoding="utf-8-sig") as f:
        r = csv.DictReader(f)
        return r.fieldnames, list(r)


def main():
    fields, rows = load_csv(MANIFEST)
    excl_fields, excl_rows = load_csv(EXCL_MANIFEST)

    kept, quarantined = [], []
    for row in rows:
        rel = row["path"]
        if rel not in DECISIONS:
            kept.append(row)
            continue
        row = dict(row)
        if DECISIONS[rel]:  # KEEP
            row["watermark_status"] = "not_present"
            row["review_status"] = "source_documented"
            flags = [f for f in row.get("review_flags", "").split(";") if f and f not in
                     {"class_level_watermark_provenance_review_required", "manual_review_required"}]
            flags.append(REVIEW_FLAG)
            row["review_flags"] = ";".join(flags)
            kept.append(row)
        else:  # REJECT
            row["review_status"] = "rejected"
            flags = list(filter(None, row.get("review_flags", "").split(";")))
            flags.append(f"visible_watermark_confirmed;{REVIEW_FLAG};quarantined_2026-12-01")
            row["review_flags"] = ";".join(flags)
            quarantined.append(row)
            # move file
            src = PROJECT / "data" / "rose" / rel
            if src.is_file():
                dst_dir = EXCLUDED / "powdery_mildew"
                dst_dir.mkdir(parents=True, exist_ok=True)
                shutil.move(str(src), str(dst_dir / src.name))

    # write manifests
    with MANIFEST.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(sorted(kept, key=lambda r: r["path"]))

    with EXCL_MANIFEST.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=excl_fields)
        w.writeheader()
        w.writerows(excl_rows + quarantined)

    # append change log
    with CHANGE_LOG.open("a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        for row in quarantined:
            w.writerow([
                "v1.2", "2026-12-01", "QUARANTINE_WATERMARK", row["path"],
                "Powdery Mildew", "powdery_mildew",
                "Moved to excluded/powdery_mildew/; manifest row to excluded_manifest.csv",
                "Visible watermark text confirmed during AI-assisted visual review (sheets 01-14)",
                "Mendeley 8jtfk9szbg/3", "CC BY 4.0", "AI_ASSISTED_VISUAL_REVIEW",
                f"{REVIEW_FLAG}; original preserved in source_v1/",
            ])
        for row in kept:
            if row["path"] in KEEP:
                w.writerow([
                    "v1.2", "2026-12-01", "WATERMARK_CLEARED", row["path"],
                    "Powdery Mildew", "powdery_mildew",
                    "watermark_status=not_present; review_status=source_documented",
                    "No watermark text visible in AI-assisted visual review",
                    "Mendeley 8jtfk9szbg/3", "CC BY 4.0", "AI_ASSISTED_VISUAL_REVIEW",
                    REVIEW_FLAG,
                ])

    print(f"kept rows total: {len(kept)}")
    print(f"excluded rows total: {len(excl_rows) + len(quarantined)}")
    print(f"powdery_mildew kept: {sum(1 for r in kept if 'powdery_mildew' in r['path'])}")
    print(f"powdery_mildew rejected this pass: {len(quarantined)}")


if __name__ == "__main__":
    main()
