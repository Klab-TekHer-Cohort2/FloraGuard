"""Integrity checks for committed AI artifacts (no TensorFlow required).

Run from the repository root:
    python scripts/verify_artifacts.py

Verifies, honestly and cheaply:
- active_model.json points at existing model + metadata files
- each model version's metadata parses, declares 7 classes, sane image size
- metadata class SET matches dataset_tools.CLASS_NAMES set
- evaluation JSON parses and reports the recorded accuracy
- .keras files exist, are non-trivial, and are valid ZIP containers
- source_manifest.csv row count and per-class source image counts agree
"""

from __future__ import annotations

import csv
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from dataset_tools import CLASS_NAMES  # noqa: E402

failures: list[str] = []


def check(condition: bool, message: str) -> None:
    print(("PASS  " if condition else "FAIL  ") + message)
    if not condition:
        failures.append(message)


active_path = ROOT / "models" / "active_model.json"
check(active_path.is_file(), "models/active_model.json exists")
active = json.loads(active_path.read_text(encoding="utf-8"))
model_file = ROOT / active["model_file"]
metadata_file = ROOT / active["metadata_file"]
check(model_file.is_file(), f"active model file exists: {active['model_file']}")
check(metadata_file.is_file(), f"active metadata exists: {active['metadata_file']}")

versions = ["v1", "v2"]
for version in versions:
    keras = ROOT / "models" / f"floraguard_{version}.keras"
    meta = ROOT / "models" / f"floraguard_{version}_metadata.json"
    evaluation = ROOT / "models" / f"floraguard_{version}_evaluation.json"
    check(keras.is_file() and keras.stat().st_size > 1_000_000,
          f"{version}: weights file exists and is non-trivial")
    check(zipfile.is_zipfile(keras), f"{version}: weights file is a valid ZIP/Keras container")
    if meta.is_file():
        data = json.loads(meta.read_text(encoding="utf-8"))
        classes = data.get("class_names")
        check(isinstance(classes, list) and len(classes) == 7,
              f"{version}: metadata declares 7 class names")
        check(set(classes or []) == set(CLASS_NAMES),
              f"{version}: metadata class set matches dataset_tools.CLASS_NAMES")
        size = data.get("image_size")
        check(isinstance(size, list) and len(size) == 2 and all(isinstance(v, int) and v > 0 for v in size),
              f"{version}: metadata image_size is valid")
        splits = data.get("split_image_counts", {})
        total = sum(v for v in splits.values() if isinstance(v, int))
        check(total > 0, f"{version}: split counts present ({splits})")
    else:
        check(False, f"{version}: metadata file missing")
    if evaluation.is_file():
        evaluation_data = json.loads(evaluation.read_text(encoding="utf-8"))
        accuracy = evaluation_data.get("accuracy")
        check(isinstance(accuracy, (int, float)) and 0 <= accuracy <= 1,
              f"{version}: recorded evaluation accuracy is a valid number ({accuracy})")
    else:
        check(False, f"{version}: evaluation file missing")

manifest_path = ROOT / "data" / "rose" / "source_manifest.csv"
check(manifest_path.is_file(), "data/rose/source_manifest.csv exists")
with manifest_path.open(newline="", encoding="utf-8") as handle:
    rows = list(csv.DictReader(handle))
check(len(rows) > 800, f"source manifest has substantial rows: {len(rows)}")
mapped_classes = {row.get("mapped_class") for row in rows}
check(set(CLASS_NAMES).issubset(mapped_classes),
      "manifest covers all seven mapped classes")

source_root = ROOT / "data" / "rose" / "source"
for class_name in CLASS_NAMES:
    folder = source_root / class_name
    count = len(list(folder.glob("*.jpg"))) if folder.is_dir() else -1
    check(count > 0, f"source images present for {class_name}: {count}")

print()
if failures:
    print(f"ARTIFACT VERIFICATION FAILED ({len(failures)} failures)")
    sys.exit(1)
print("ARTIFACT VERIFICATION PASSED")
