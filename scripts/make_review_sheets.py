"""
Generate visual review sheets for the FloraGuard source dataset.

1. Contact sheets: every image in data/rose/source/<class>/ rendered as a
   labelled thumbnail in 5x5 grids (saved to reports/dataset/review_sheets/).
   Used for watermark / overlay visual inspection.

2. Pair sheets: each of the 9 known near-duplicate pairs rendered side by
   side at higher resolution for same-capture vs distinct review.

Thumbnails preserve the original aspect ratio and are not modified on disk.
"""
import csv
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

PROJECT_DIR = Path(__file__).resolve().parent.parent
SOURCE_DIR = PROJECT_DIR / "data" / "rose" / "source"
OUT_DIR = PROJECT_DIR / "reports" / "dataset" / "review_sheets"

PAIRS = [
    ("source/black_spot/Black Spot_2288.jpg", "source/healthy/Fresh Leaf_3115.JPG"),
    ("source/powdery_mildew/POWDERY_MILDEW_141.jpg", "source/powdery_mildew/r_371.jpg"),
    ("source/powdery_mildew/POWDERY_MILDEW_37.jpg", "source/powdery_mildew/r_171.jpg"),
    ("source/powdery_mildew/POWDERY_MILDEW_4.jpg", "source/powdery_mildew/r_561.jpg"),
    ("source/powdery_mildew/r_1.jpg", "source/powdery_mildew/rr_34.jpg"),
    ("source/powdery_mildew/r_161.jpg", "source/powdery_mildew/r_471.jpg"),
    ("source/powdery_mildew/r_221.jpg", "source/powdery_mildew/rr_124.jpg"),
    ("source/powdery_mildew/r_321.jpg", "source/powdery_mildew/rr_54.jpg"),
    ("source/powdery_mildew/r_481.jpg", "source/powdery_mildew/r_661.jpg"),
]

THUMB = 200          # contact-sheet thumbnail size (px)
GRID_COLS = 5
PAIR_SIZE = 480      # pair-sheet image size (px)

try:
    FONT = ImageFont.truetype("arial.ttf", 11)
    FONT_BIG = ImageFont.truetype("arial.ttf", 14)
except OSError:
    FONT = ImageFont.load_default()
    FONT_BIG = ImageFont.load_default()


def load_thumb(path: Path, box: int) -> Image.Image:
    with Image.open(path) as img:
        img = img.convert("RGB")
        img.thumbnail((box, box), Image.Resampling.LANCZOS)
        return img


def contact_sheets() -> list[Path]:
    written = []
    for class_dir in sorted(SOURCE_DIR.iterdir()):
        if not class_dir.is_dir():
            continue
        images = sorted(
            p for p in class_dir.iterdir()
            if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"} and not p.name.startswith(".")
        )
        if not images:
            continue
        rows = (len(images) + GRID_COLS - 1) // GRID_COLS
        cell = THUMB + 34
        sheet = Image.new("RGB", (GRID_COLS * cell, rows * cell), "white")
        draw = ImageDraw.Draw(sheet)
        draw.text((6, 4), f"CLASS: {class_dir.name}  ({len(images)} images)", fill="black", font=FONT_BIG)
        y_offset = 26
        for index, path in enumerate(images):
            col, row = index % GRID_COLS, index // GRID_COLS
            x, y = col * cell, y_offset + row * cell
            thumb = load_thumb(path, THUMB)
            sheet.paste(thumb, (x + (THUMB - thumb.width) // 2, y))
            draw.rectangle(
                [x, y, x + THUMB, y + THUMB], outline="#888888", width=1
            )
            draw.text((x + 2, y + THUMB + 3), f"{index + 1:02d} {path.name[:24]}", fill="black", font=FONT)
        out = OUT_DIR / f"contact_{class_dir.name}_01.png"
        sheet.save(out)
        written.append(out)
        print(f"wrote {out} ({len(images)} thumbnails)")
    return written


def pair_sheets() -> list[Path]:
    written = []
    for number, (rel_a, rel_b) in enumerate(PAIRS, start=1):
        pa = PROJECT_DIR / "data" / "rose" / rel_a
        pb = PROJECT_DIR / "data" / "rose" / rel_b
        sheet = Image.new("RGB", (PAIR_SIZE * 2 + 30, PAIR_SIZE + 70), "white")
        draw = ImageDraw.Draw(sheet)
        for slot, (path, rel) in enumerate([(pa, rel_a), (pb, rel_b)]):
            x = 10 + slot * (PAIR_SIZE + 10)
            if path.is_file():
                sheet.paste(load_thumb(path, PAIR_SIZE), (x, 40))
                draw.rectangle([x, 40, x + PAIR_SIZE, 40 + PAIR_SIZE], outline="#888888")
            draw.text((x, 6), f"[{slot + 1}] {Path(rel).name} ({Path(rel).parent.name})", fill="black", font=FONT_BIG)
            draw.text((x, 44 + PAIR_SIZE), f"{rel}", fill="#333333", font=FONT)
        draw.text((PAIR_SIZE * 2 - 120, 6), f"PAIR {number:02d}", fill="#aa0000", font=FONT_BIG)
        out = OUT_DIR / f"pair_{number:02d}.png"
        sheet.save(out)
        written.append(out)
        print(f"wrote {out}")
    return written


def index_csv() -> None:
    """Write an index of every thumbnail so a reviewer can map sheet cell -> path."""
    with (OUT_DIR / "sheet_index.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["class", "sheet", "cell", "path"])
        for sheet_path in sorted(OUT_DIR.glob("contact_*_01.png")):
            class_name = sheet_path.stem.replace("contact_", "").rsplit("_", 1)[0]
            images = sorted(
                p for p in (SOURCE_DIR / class_name).iterdir()
                if p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"} and not p.name.startswith(".")
            )
            for index, path in enumerate(images):
                writer.writerow([class_name, sheet_path.name, f"{index + 1:02d}", str(path)])


if __name__ == "__main__":
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    contact_sheets()
    pair_sheets()
    index_csv()
    print("done")
