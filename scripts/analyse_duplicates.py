"""
Programmatic duplicate analysis for FloraGuard source dataset.
Computes SHA-256 and perceptual dHash for all 9 known near-duplicate pairs.

Outputs:
  reports/dataset/duplicate_analysis.json
  reports/dataset/duplicate_analysis.md
"""
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageOps

PROJECT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_DIR = PROJECT_DIR / "reports" / "dataset"

CLASS_NAMES = {"healthy", "spider_mite", "thrips", "powdery_mildew",
               "downy_mildew", "grey_mould", "black_spot"}

KNOWN_PAIRS = [
    ("source/black_spot/Black Spot_2288.jpg",
     "source/healthy/Fresh Leaf_3115.JPG"),
    ("source/powdery_mildew/POWDERY_MILDEW_141.jpg",
     "source/powdery_mildew/r_371.jpg"),
    ("source/powdery_mildew/POWDERY_MILDEW_37.jpg",
     "source/powdery_mildew/r_171.jpg"),
    ("source/powdery_mildew/POWDERY_MILDEW_4.jpg",
     "source/powdery_mildew/r_561.jpg"),
    ("source/powdery_mildew/r_1.jpg",
     "source/powdery_mildew/rr_34.jpg"),
    ("source/powdery_mildew/r_161.jpg",
     "source/powdery_mildew/r_471.jpg"),
    ("source/powdery_mildew/r_221.jpg",
     "source/powdery_mildew/rr_124.jpg"),
    ("source/powdery_mildew/r_321.jpg",
     "source/powdery_mildew/rr_54.jpg"),
    ("source/powdery_mildew/r_481.jpg",
     "source/powdery_mildew/r_661.jpg"),
]


def sha256_of(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def dhash_of(path):
    with Image.open(path) as img:
        img = ImageOps.exif_transpose(img).convert("L").resize((9, 8))
    px = img.tobytes()
    val = 0
    for row in range(8):
        off = row * 9
        for col in range(8):
            val = (val << 1) | int(px[off + col] > px[off + col + 1])
    return val


def class_of(path):
    return next((p.name for p in path.parents if p.name in CLASS_NAMES), "unknown")


def analyse(rel_a, rel_b):
    pa = PROJECT_DIR / "data" / "rose" / rel_a
    pb = PROJECT_DIR / "data" / "rose" / rel_b
    r = {
        "file_a": rel_a, "file_b": rel_b,
        "class_a": class_of(pa), "class_b": class_of(pb),
        "exists_a": pa.is_file(), "exists_b": pb.is_file(),
        "sha256_a": None, "sha256_b": None,
        "exact_duplicate": False,
        "size_a": None, "size_b": None, "sizes_match": False,
        "dhash_a": None, "dhash_b": None, "hamming": None,
        "cross_class": class_of(pa) != class_of(pb),
        "determination": None, "action": None,
    }
    if not r["exists_a"] or not r["exists_b"]:
        r["determination"] = "FILE_MISSING"
        r["action"] = "Verify file paths"
        return r
    r["sha256_a"] = sha256_of(pa)
    r["sha256_b"] = sha256_of(pb)
    r["exact_duplicate"] = r["sha256_a"] == r["sha256_b"]
    r["size_a"] = pa.stat().st_size
    r["size_b"] = pb.stat().st_size
    r["sizes_match"] = r["size_a"] == r["size_b"]
    try:
        dha = dhash_of(pa)
        dhb = dhash_of(pb)
        r["dhash_a"] = dha
        r["dhash_b"] = dhb
        r["hamming"] = bin(dha ^ dhb).count("1")
    except Exception as e:
        r["dhash_error"] = str(e)

    h = r["hamming"]
    exact = r["exact_duplicate"]
    cross = r["cross_class"]

    if exact and cross:
        r["determination"] = "EXACT_DUPLICATE_CROSS_CLASS"
        r["action"] = ("HUMAN_ACTION_REQUIRED: Byte-identical file in two different "
                       "classes. One label is definitively wrong. Human must decide "
                       "which class is correct and remove the incorrectly labelled copy.")
    elif exact and not cross:
        r["determination"] = "EXACT_DUPLICATE_SAME_CLASS"
        r["action"] = ("SAFE_TO_REMOVE_ONE: Byte-identical files in same class. "
                       "Remove one; keep the other. No label ambiguity.")
    elif h is not None and h <= 2 and cross:
        r["determination"] = "NEAR_DUPLICATE_CROSS_CLASS_LABEL_REVIEW"
        r["action"] = ("HUMAN_ACTION_REQUIRED: Near-identical images (hamming="
                       + str(h) + ") in different classes. Human must visually "
                       "inspect both and confirm correct label before either "
                       "image can enter training.")
    elif h is not None and h <= 2 and not cross:
        r["determination"] = "NEAR_DUPLICATE_SAME_CLASS_LIKELY_SAME_CAPTURE"
        r["action"] = ("HUMAN_ACTION_REQUIRED: Very similar images (hamming="
                       + str(h) + ") in same class. Likely same capture session. "
                       "Human should visually confirm and remove one.")
    elif h is not None and h <= 6 and cross:
        r["determination"] = "PERCEPTUALLY_SIMILAR_CROSS_CLASS_REVIEW"
        r["action"] = ("HUMAN_ACTION_REQUIRED: Moderately similar images (hamming="
                       + str(h) + ") in different classes. Human must visually "
                       "confirm both are correctly labelled.")
    elif h is not None and h <= 6 and not cross:
        r["determination"] = "PERCEPTUALLY_SIMILAR_SAME_CLASS_REVIEW"
        r["action"] = ("HUMAN_ACTION_RECOMMENDED: Moderately similar images (hamming="
                       + str(h) + ") in same class. Human visual confirmation "
                       "recommended before setting duplicate_status=reviewed_distinct.")
    else:
        if cross:
            r["determination"] = "PERCEPTUALLY_DISTINCT_CROSS_CLASS"
            r["action"] = ("HUMAN_ACTION_RECOMMENDED: Flagged as near-duplicate but "
                           "hashes differ significantly (hamming=" + str(h) + "). "
                           "Cross-class pair still requires human visual confirmation "
                           "that both labels are correct.")
        else:
            r["determination"] = "PERCEPTUALLY_DISTINCT_SAME_CLASS"
            r["action"] = ("HUMAN_ACTION_RECOMMENDED: Flagged as near-duplicate but "
                           "hashes differ significantly (hamming=" + str(h) + "). "
                           "Human visual confirmation recommended; likely safe to set "
                           "duplicate_status=reviewed_distinct.")
    return r


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    results = []
    for rel_a, rel_b in KNOWN_PAIRS:
        print(f"Analysing: {Path(rel_a).name} vs {Path(rel_b).name}")
        r = analyse(rel_a, rel_b)
        results.append(r)
        print(f"  exact={r['exact_duplicate']}  hamming={r['hamming']}  "
              f"cross_class={r['cross_class']}  -> {r['determination']}")

    (OUTPUT_DIR / "duplicate_analysis.json").write_text(
        json.dumps(results, indent=2), encoding="utf-8")

    lines = [
        "# FloraGuard Duplicate Analysis Report",
        "",
        "Generated by: scripts/analyse_duplicates.py",
        f"Total pairs analysed: {len(results)}",
        f"Exact duplicates: {sum(1 for r in results if r['exact_duplicate'])}",
        f"Cross-class pairs: {sum(1 for r in results if r['cross_class'])}",
        "",
        "## Pair Results",
        "",
    ]
    for r in results:
        lines += [
            f"### {Path(r['file_a']).name} vs {Path(r['file_b']).name}",
            f"- class_a: `{r['class_a']}` | class_b: `{r['class_b']}`",
            f"- cross_class: {r['cross_class']}",
            f"- sha256_a: `{r['sha256_a']}`",
            f"- sha256_b: `{r['sha256_b']}`",
            f"- exact_duplicate: **{r['exact_duplicate']}**",
            f"- size_a: {r['size_a']} bytes | size_b: {r['size_b']} bytes | sizes_match: {r['sizes_match']}",
            f"- hamming_distance: {r['hamming']}",
            f"- **Determination: {r['determination']}**",
            f"- **Action: {r['action']}**",
            "",
        ]

    (OUTPUT_DIR / "duplicate_analysis.md").write_text(
        "\n".join(lines), encoding="utf-8")
    print(f"\nSaved reports/dataset/duplicate_analysis.json")
    print(f"Saved reports/dataset/duplicate_analysis.md")


if __name__ == "__main__":
    main()
