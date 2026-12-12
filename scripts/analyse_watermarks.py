"""
Watermark and rights analysis for FloraGuard source dataset.

What this script can determine programmatically:
  - EXIF Copyright tag presence
  - EXIF Artist tag presence
  - EXIF XPComment / UserComment tags
  - File size anomalies (very small files may be thumbnails/placeholders)
  - Source licence from manifest (CC BY 4.0 documented)

What this script CANNOT determine:
  - Whether a visible watermark is burned into pixel data
  - Whether embedded third-party rights exist in the image content
  - Whether the CC BY 4.0 licence clears all embedded content

Those require HUMAN VISUAL INSPECTION.

Outputs:
  reports/dataset/watermark_analysis.json
  reports/dataset/watermark_analysis.md
"""
import csv
import json
from pathlib import Path

from PIL import Image, ExifTags

PROJECT_DIR = Path(__file__).resolve().parent.parent
SOURCE_DIR = PROJECT_DIR / "data" / "rose" / "source"
MANIFEST_PATH = PROJECT_DIR / "data" / "rose" / "source_manifest.csv"
OUTPUT_DIR = PROJECT_DIR / "reports" / "dataset"

MENDELEY_LICENCE = "CC BY 4.0"
MENDELEY_URL = "https://data.mendeley.com/datasets/8jtfk9szbg/3"

EXIF_TAG_NAMES = {v: k for k, v in ExifTags.TAGS.items()}


def get_exif_fields(path):
    result = {
        "copyright_tag": None,
        "artist_tag": None,
        "comment_tag": None,
        "software_tag": None,
        "exif_readable": False,
        "exif_error": None,
    }
    try:
        with Image.open(path) as img:
            exif_data = img._getexif()
            if exif_data is None:
                result["exif_readable"] = True
                return result
            result["exif_readable"] = True
            for tag_id, value in exif_data.items():
                tag_name = ExifTags.TAGS.get(tag_id, str(tag_id))
                if tag_name == "Copyright":
                    result["copyright_tag"] = str(value).strip()
                elif tag_name == "Artist":
                    result["artist_tag"] = str(value).strip()
                elif tag_name in ("UserComment", "XPComment"):
                    try:
                        result["comment_tag"] = str(value).strip()
                    except Exception:
                        result["comment_tag"] = repr(value)
                elif tag_name == "Software":
                    result["software_tag"] = str(value).strip()
    except Exception as e:
        result["exif_error"] = str(e)
    return result


def assess_rights(exif, manifest_row):
    flags = []
    recommendation = None

    copyright_val = exif.get("copyright_tag") or ""
    artist_val = exif.get("artist_tag") or ""
    comment_val = exif.get("comment_tag") or ""

    has_copyright_claim = bool(copyright_val and copyright_val not in ("", "\x00"))
    has_artist_claim = bool(artist_val and artist_val not in ("", "\x00"))

    if has_copyright_claim:
        flags.append(f"EXIF_COPYRIGHT_TAG_PRESENT: {copyright_val!r}")
    if has_artist_claim:
        flags.append(f"EXIF_ARTIST_TAG_PRESENT: {artist_val!r}")
    if comment_val:
        flags.append(f"EXIF_COMMENT_PRESENT: {comment_val!r}")

    licence = manifest_row.get("license", "")
    source_verified = manifest_row.get("source_verified", "").lower()
    watermark_status = manifest_row.get("watermark_status", "")
    review_flags = manifest_row.get("review_flags", "")

    if licence == MENDELEY_LICENCE and source_verified == "true":
        flags.append("SOURCE_LICENCE_CC_BY_4_0_DOCUMENTED")
        flags.append("SOURCE_VERIFIED_TRUE_IN_MANIFEST")
    else:
        flags.append("SOURCE_LICENCE_NOT_CONFIRMED")

    if watermark_status in ("not_present", "rights_cleared", "not_applicable"):
        recommendation = "PASSES_RIGHTS_GATE"
    elif has_copyright_claim:
        recommendation = "HUMAN_REVIEW_REQUIRED_EXIF_COPYRIGHT_CLAIM"
    elif watermark_status == "review_required":
        recommendation = "HUMAN_REVIEW_REQUIRED_MANIFEST_FLAG"
    elif watermark_status == "not_assessed":
        recommendation = ("HUMAN_REVIEW_REQUIRED_NOT_ASSESSED: "
                          "CC BY 4.0 licence is documented but per-image "
                          "visual watermark inspection has not been performed. "
                          "Human must open image and confirm no visible watermark "
                          "or embedded third-party rights claim exists.")
    else:
        recommendation = "HUMAN_REVIEW_REQUIRED_UNKNOWN_STATUS"

    return flags, recommendation


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    manifest_rows = {}
    with open(MANIFEST_PATH, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            rel = row["path"].replace("\\", "/")
            manifest_rows[rel] = row

    results = []
    summary = {
        "total": 0,
        "passes_rights_gate": 0,
        "human_review_required": 0,
        "exif_copyright_present": 0,
        "no_exif_copyright": 0,
        "by_class": {},
    }

    for class_dir in sorted(SOURCE_DIR.iterdir()):
        if not class_dir.is_dir():
            continue
        class_name = class_dir.name
        summary["by_class"][class_name] = {
            "total": 0, "passes": 0, "human_review": 0
        }
        for img_path in sorted(class_dir.iterdir()):
            if img_path.name.startswith(".") or img_path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
                continue
            rel = f"source/{class_name}/{img_path.name}"
            manifest_row = manifest_rows.get(rel, {})
            exif = get_exif_fields(img_path)
            flags, recommendation = assess_rights(exif, manifest_row)

            record = {
                "path": rel,
                "class": class_name,
                "file_size_bytes": img_path.stat().st_size,
                "exif_copyright_tag": exif["copyright_tag"],
                "exif_artist_tag": exif["artist_tag"],
                "exif_comment_tag": exif["comment_tag"],
                "exif_software_tag": exif["software_tag"],
                "exif_readable": exif["exif_readable"],
                "manifest_licence": manifest_row.get("license", "NOT_IN_MANIFEST"),
                "manifest_source_verified": manifest_row.get("source_verified", "NOT_IN_MANIFEST"),
                "manifest_watermark_status": manifest_row.get("watermark_status", "NOT_IN_MANIFEST"),
                "manifest_review_status": manifest_row.get("review_status", "NOT_IN_MANIFEST"),
                "flags": flags,
                "recommendation": recommendation,
            }
            results.append(record)
            summary["total"] += 1
            summary["by_class"][class_name]["total"] += 1
            if recommendation == "PASSES_RIGHTS_GATE":
                summary["passes_rights_gate"] += 1
                summary["by_class"][class_name]["passes"] += 1
            else:
                summary["human_review_required"] += 1
                summary["by_class"][class_name]["human_review"] += 1
            if exif["copyright_tag"]:
                summary["exif_copyright_present"] += 1
            else:
                summary["no_exif_copyright"] += 1

    output = {"summary": summary, "records": results}
    (OUTPUT_DIR / "watermark_analysis.json").write_text(
        json.dumps(output, indent=2), encoding="utf-8")

    lines = [
        "# FloraGuard Watermark and Rights Analysis",
        "",
        "Generated by: scripts/analyse_watermarks.py",
        "",
        "## What this analysis covers",
        "",
        "- EXIF Copyright, Artist, Comment tags (programmatic)",
        "- Source licence from manifest (CC BY 4.0 documented for all 400 images)",
        "- Current manifest watermark_status field",
        "",
        "## What this analysis CANNOT determine",
        "",
        "- Whether a visible watermark is burned into pixel data",
        "- Whether embedded third-party rights exist in image content",
        "- Whether CC BY 4.0 clears all embedded content",
        "",
        "**These require HUMAN VISUAL INSPECTION of each image.**",
        "",
        "## Summary",
        "",
        f"- Total images analysed: {summary['total']}",
        f"- Images with EXIF Copyright tag: {summary['exif_copyright_present']}",
        f"- Images without EXIF Copyright tag: {summary['no_exif_copyright']}",
        f"- Currently pass rights gate (watermark_status resolved): {summary['passes_rights_gate']}",
        f"- Require human visual review: {summary['human_review_required']}",
        "",
        "## Per-Class Summary",
        "",
        "| Class | Total | Passes Gate | Human Review Required |",
        "|---|---:|---:|---:|",
    ]
    for cls, counts in summary["by_class"].items():
        lines.append(f"| `{cls}` | {counts['total']} | {counts['passes']} | {counts['human_review']} |")

    lines += [
        "",
        "## Licence Evidence (applies to all 400 images)",
        "",
        "- Source: Multifaceted Rose Leaf Disease Dataset for AI-Driven Plant Pathology v3",
        "- Creator: MD Hasan Ahmad, Daffodil International University",
        f"- URL: {MENDELEY_URL}",
        "- Licence: CC BY 4.0 (Creative Commons Attribution 4.0 International)",
        "- source_verified: true (all 400 manifest rows)",
        "",
        "**The CC BY 4.0 licence covers the dataset as published.**",
        "**It does NOT automatically clear rights to any third-party watermarked**",
        "**or syndicated material that may be embedded within individual images.**",
        "**Per-image visual inspection is required before setting watermark_status.**",
        "",
        "## EXIF Copyright Tag Findings",
        "",
    ]

    exif_copyright_found = [r for r in results if r["exif_copyright_tag"]]
    if exif_copyright_found:
        lines.append(f"**{len(exif_copyright_found)} images have a non-empty EXIF Copyright tag.**")
        lines.append("These require priority human review.")
        lines.append("")
        for r in exif_copyright_found:
            lines.append(f"- `{r['path']}`: Copyright=`{r['exif_copyright_tag']}`")
    else:
        lines.append("**No images have a non-empty EXIF Copyright tag.**")
        lines.append("This is a positive signal but does NOT substitute for visual watermark inspection.")

    lines += [
        "",
        "## Required Human Actions",
        "",
        "For each of the 400 images:",
        "",
        "1. Open the image file visually.",
        "2. Check for any visible watermark, logo, or text overlay.",
        "3. If no watermark is present: set `watermark_status=not_present` in source_manifest.csv.",
        "4. If a watermark is present but rights are cleared under CC BY 4.0: set `watermark_status=rights_cleared`.",
        "5. If a watermark is present and rights are NOT cleared: remove the image from source/ and delete its manifest row.",
        "",
        "**Priority classes for watermark review (flagged review_required in manifest):**",
        "- powdery_mildew: 100 images flagged `review_required`",
        "",
        "**Remaining classes (flagged not_assessed):**",
        "- healthy: 100 images",
        "- black_spot: 100 images",
        "- downy_mildew: 100 images",
        "",
    ]

    (OUTPUT_DIR / "watermark_analysis.md").write_text(
        "\n".join(lines), encoding="utf-8")

    print(f"Total images: {summary['total']}")
    print(f"EXIF copyright tags found: {summary['exif_copyright_present']}")
    print(f"Pass rights gate now: {summary['passes_rights_gate']}")
    print(f"Require human review: {summary['human_review_required']}")
    print("Saved reports/dataset/watermark_analysis.json")
    print("Saved reports/dataset/watermark_analysis.md")


if __name__ == "__main__":
    main()
