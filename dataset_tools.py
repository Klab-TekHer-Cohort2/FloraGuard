import argparse
import csv
import hashlib
import json
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

from PIL import Image, ImageFilter, ImageStat


CLASS_NAMES = (
    "healthy",
    "spider_mite",
    "thrips",
    "powdery_mildew",
    "downy_mildew",
    "grey_mould",
    "black_spot",
)
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}
IMAGE_SCOPES = {
    "rose_flower",
    "rose_bud",
    "rose_leaf",
    "rose_stem",
    "whole_rose_plant",
    "rose_bouquet",
    "other_rose_part",
    "uncertain",
    "not_rose",
}
CLASS_ACCEPTED_SCOPES = {
    "healthy": {
        "rose_flower",
        "rose_bud",
        "rose_leaf",
        "rose_stem",
        "whole_rose_plant",
        "rose_bouquet",
        "other_rose_part",
    },
    "spider_mite": {"rose_leaf", "whole_rose_plant"},
    "thrips": {
        "rose_flower",
        "rose_bud",
        "rose_leaf",
        "whole_rose_plant",
        "rose_bouquet",
    },
    "powdery_mildew": {
        "rose_leaf",
        "rose_bud",
        "rose_stem",
        "whole_rose_plant",
    },
    "downy_mildew": {"rose_leaf", "rose_stem", "whole_rose_plant"},
    "grey_mould": {
        "rose_flower",
        "rose_bud",
        "rose_leaf",
        "rose_stem",
        "whole_rose_plant",
        "rose_bouquet",
    },
    "black_spot": {"rose_leaf", "rose_stem", "whole_rose_plant"},
}
GROUP_ID_STATUSES = {"capture_group", "dataset_level_only", "unavailable"}
SPLIT_FRACTIONS = {"train": 0.70, "validation": 0.15, "test": 0.15}
PROJECT_DIR = Path(__file__).resolve().parent


def _scope_is_acceptable(class_name: str, image_scope: str) -> bool:
    return image_scope in CLASS_ACCEPTED_SCOPES.get(class_name, set())


def _class_for_path(path: Path) -> str | None:
    return next((parent.name for parent in path.parents if parent.name in CLASS_NAMES), None)


def _difference_hash(image: Image.Image) -> int:
    pixels = image.convert("L").resize(
        (9, 8), Image.Resampling.LANCZOS
    ).tobytes()
    value = 0
    for row in range(8):
        offset = row * 9
        for column in range(8):
            value = (value << 1) | int(
                pixels[offset + column] > pixels[offset + column + 1]
            )
    return value


def _inspect_image(path: Path, blur_threshold: float) -> dict:
    result = {
        "path": str(path),
        "class_name": _class_for_path(path),
        "status": "ok",
        "format": None,
        "width": None,
        "height": None,
        "bytes": path.stat().st_size,
        "sha256": None,
        "difference_hash": None,
        "blur_score": None,
        "review_flags": [],
    }
    if path.suffix.lower() not in IMAGE_SUFFIXES:
        result["status"] = "invalid_format"
        result["review_flags"].append("unsupported_extension")
        return result
    if result["class_name"] is None:
        result["status"] = "unlabelled"
        result["review_flags"].append("no_class_folder")

    try:
        with Image.open(path) as image:
            image.verify()
        with Image.open(path) as image:
            result["format"] = image.format
            result["width"], result["height"] = image.size
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                result["status"] = "invalid_format"
                result["review_flags"].append("unsupported_image_format")
                return result
            if min(image.size) < 64:
                result["review_flags"].append("very_small_image")
            rgb_image = image.convert("RGB")
            result["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
            result["difference_hash"] = _difference_hash(rgb_image)
            edge_image = rgb_image.convert("L").filter(ImageFilter.FIND_EDGES)
            result["blur_score"] = round(float(ImageStat.Stat(edge_image).var[0]), 3)
            if result["blur_score"] < blur_threshold:
                result["review_flags"].append("possible_blur")
    except (OSError, ValueError, Image.DecompressionBombError) as error:
        result["status"] = "corrupted"
        result["review_flags"].append(f"unreadable_image: {error}")
    return result


def _duplicate_groups(records: list[dict], distance_limit: int = 4) -> tuple[list, list]:
    valid = [
        record
        for record in records
        if record["sha256"] is not None and record["difference_hash"] is not None
    ]
    exact_buckets = defaultdict(list)
    for record in valid:
        exact_buckets[record["sha256"]].append(record["path"])
    exact = [paths for paths in exact_buckets.values() if len(paths) > 1]

    near = []
    hashed = [record for record in valid if record["difference_hash"] is not None]
    for index, first in enumerate(hashed):
        for second in hashed[index + 1 :]:
            if first["sha256"] == second["sha256"]:
                continue
            if (first["difference_hash"] ^ second["difference_hash"]).bit_count() <= distance_limit:
                near.append([first["path"], second["path"]])
    return exact, near


def validate_dataset(
    data_dir: Path,
    blur_threshold: float = 10.0,
    source_manifest: Path | None = None,
    selected_classes: tuple[str, ...] | None = None,
) -> tuple[dict, list[dict]]:
    data_dir = data_dir.resolve()
    if not data_dir.is_dir():
        raise FileNotFoundError(f"Dataset directory not found: {data_dir}")

    selected_classes = tuple(selected_classes or CLASS_NAMES)
    candidate_files = []
    for path in data_dir.rglob("*"):
        if not path.is_file():
            continue
        if path.name.startswith("."):
            continue
        if _class_for_path(path) in selected_classes or (
            _class_for_path(path) is None and path.suffix.lower() in IMAGE_SUFFIXES
        ):
            candidate_files.append(path)
    records = [_inspect_image(path, blur_threshold) for path in sorted(candidate_files)]

    counts = Counter(
        record["class_name"]
        for record in records
        if record["class_name"] is not None and record["status"] == "ok"
    )
    nonzero_counts = [counts[name] for name in selected_classes if counts[name]]
    exact_duplicates, near_duplicates = _duplicate_groups(records)
    review_flags = defaultdict(list)
    records_by_path = {record["path"]: record for record in records}
    for record in records:
        for flag in record["review_flags"]:
            review_flags[record["path"]].append(flag)
    for group in exact_duplicates:
        for path in group:
            review_flags[path].append("exact_duplicate")
            records_by_path[path]["review_flags"].append("exact_duplicate")
    for pair in near_duplicates:
        for path in pair:
            review_flags[path].append("possible_near_duplicate")
            records_by_path[path]["review_flags"].append("possible_near_duplicate")

    dimensions = [
        (record["width"], record["height"])
        for record in records
        if record["width"] is not None and record["height"] is not None
    ]
    report = {
        "dataset_dir": str(data_dir),
        "total_files_reviewed": len(records),
        "valid_images": sum(
            record["status"] in {"ok", "unlabelled"} for record in records
        ),
        "counts_per_class": {name: counts[name] for name in selected_classes},
        "missing_classes": [name for name in selected_classes if counts[name] == 0],
        "class_imbalance_ratio": (
            round(max(nonzero_counts) / min(nonzero_counts), 3)
            if nonzero_counts
            else None
        ),
        "dimensions": {
            "minimum_width": min((item[0] for item in dimensions), default=None),
            "minimum_height": min((item[1] for item in dimensions), default=None),
            "maximum_width": max((item[0] for item in dimensions), default=None),
            "maximum_height": max((item[1] for item in dimensions), default=None),
        },
        "corrupted_images": [
            record["path"] for record in records if record["status"] == "corrupted"
        ],
        "invalid_images": [
            record["path"]
            for record in records
            if record["status"] == "invalid_format"
        ],
        "unlabelled_images": [
            record["path"]
            for record in records
            if record["status"] == "unlabelled"
        ],
        "exact_duplicate_groups": exact_duplicates,
        "possible_near_duplicate_pairs": near_duplicates,
        "small_image_paths": [
            record["path"]
            for record in records
            if "very_small_image" in record["review_flags"]
        ],
        "possible_blurry_paths": [
            record["path"]
            for record in records
            if "possible_blur" in record["review_flags"]
        ],
        "review_flags_by_path": dict(review_flags),
        "blur_score_note": (
            "Pillow edge-variance screening heuristic only; review flagged images "
            "manually. No images were modified or deleted."
        ),
    }
    if source_manifest is not None:
        _audit_source_manifest(data_dir, source_manifest, report, records)
    return report, records


def _audit_source_manifest(
    data_dir: Path,
    manifest_path: Path,
    report: dict,
    records: list[dict],
) -> None:
    required_fields = {
        "path",
        "source_type",
        "source_name",
        "source_url",
        "license",
        "original_class",
        "mapped_class",
        "label_support",
        "image_scope",
        "group_id",
        "group_id_status",
        "checksum",
        "review_status",
        "source_verified",
        "width",
        "height",
        "duplicate_status",
        "review_flags",
        "label_evidence",
        "expert_review",
        "watermark_status",
        "augmentation_status",
    }
    manifest_path = manifest_path.expanduser().resolve()
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Source manifest not found: {manifest_path}")
    with manifest_path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        if not reader.fieldnames or not required_fields.issubset(reader.fieldnames):
            raise ValueError(
                "Source manifest must contain: "
                + ", ".join(sorted(required_fields))
            )
        rows = list(reader)

    data_dir = data_dir.resolve()
    manifest_root = manifest_path.parent
    records_by_path = {Path(record["path"]).resolve(): record for record in records}
    path_values_by_key = defaultdict(list)
    manifest_paths = set()
    missing_files = []
    invalid_paths = []
    checksum_mismatches = []
    missing_fields = []
    unsupported_labels = []
    scope_policy_violations = []
    scope_counts = Counter()
    status_counts = Counter()
    group_id_status_counts = Counter()
    watermark_status_counts = Counter()
    duplicate_status_counts = Counter()
    source_verified_count = 0
    source_unverified_paths = set()
    scope_mismatch_paths = set()
    pending_review_paths = set()
    manual_review_paths = set()
    duplicate_status_mismatches = []
    dimension_mismatches = []

    metadata_fields = (
        "source_type",
        "source_name",
        "source_url",
        "license",
        "original_class",
        "mapped_class",
        "label_support",
        "image_scope",
        "group_id",
        "group_id_status",
        "checksum",
        "source_verified",
        "review_status",
        "duplicate_status",
        "label_evidence",
        "expert_review",
        "watermark_status",
        "augmentation_status",
    )
    field_population = {
        field: {
            "populated": sum(bool((row.get(field) or "").strip()) for row in rows),
            "missing": sum(not bool((row.get(field) or "").strip()) for row in rows),
        }
        for field in sorted(required_fields)
    }
    exact_duplicate_paths = {
        path for group in report["exact_duplicate_groups"] for path in group
    }
    near_duplicate_paths = {
        path for pair in report["possible_near_duplicate_pairs"] for path in pair
    }
    for row_number, row in enumerate(rows, start=2):
        relative = (row.get("path") or "").strip().replace("\\", "/")
        if not relative:
            invalid_paths.append(f"row:{row_number}:empty_path")
            continue
        path = (manifest_root / Path(relative)).resolve()
        try:
            path.relative_to(data_dir)
        except ValueError:
            invalid_paths.append(relative)
            continue

        normalized_relative = Path(relative).as_posix()
        path_values_by_key[str(path).casefold()].append(normalized_relative)
        manifest_paths.add(path)
        missing = [
            field
            for field in required_fields - {"path"}
            if not (row.get(field) or "").strip()
        ]
        if missing:
            missing_fields.append(
                {"path": normalized_relative, "fields": sorted(missing)}
            )
        if not path.is_file():
            missing_files.append(normalized_relative)
            continue

        record = records_by_path.get(path)
        if record is None:
            continue
        if row.get("checksum") and row["checksum"].strip() != (record["sha256"] or ""):
            checksum_mismatches.append(normalized_relative)

        mapped_class = (row.get("mapped_class") or "").strip()
        label_support = (row.get("label_support") or "").strip()
        folder_class = record["class_name"]
        if (
            mapped_class not in CLASS_NAMES
            or mapped_class != folder_class
            or label_support not in {"source_documented", "expert_verified"}
        ):
            unsupported_labels.append(
                {
                    "path": normalized_relative,
                    "original_class": (row.get("original_class") or "").strip(),
                    "mapped_class": mapped_class,
                    "folder_class": folder_class,
                    "label_support": label_support,
                }
            )
        image_scope = (row.get("image_scope") or "").strip()
        if image_scope not in IMAGE_SCOPES or not _scope_is_acceptable(
            mapped_class, image_scope
        ):
            scope_policy_violations.append(
                {
                    "path": normalized_relative,
                    "mapped_class": mapped_class,
                    "image_scope": image_scope,
                }
            )
        if (
            (row.get("width") or "").strip() != str(record["width"])
            or (row.get("height") or "").strip() != str(record["height"])
        ):
            dimension_mismatches.append(normalized_relative)

        for field in metadata_fields:
            record[field] = (row.get(field) or "").strip()
        manifest_flags = [
            flag.strip()
            for flag in (row.get("review_flags") or "").split(";")
            if flag.strip()
        ]
        record["review_flags"].extend(
            flag for flag in manifest_flags if flag not in record["review_flags"]
        )
        report["review_flags_by_path"][record["path"]] = list(record["review_flags"])

        scope = record["image_scope"]
        status = record["review_status"]
        duplicate_status = record["duplicate_status"]
        if scope:
            scope_counts[scope] += 1
        group_id_status = (row.get("group_id_status") or "").strip()
        if group_id_status:
            group_id_status_counts[group_id_status] += 1
        watermark_status = (row.get("watermark_status") or "").strip()
        if watermark_status:
            watermark_status_counts[watermark_status] += 1
        if status:
            status_counts[status] += 1
        if duplicate_status:
            duplicate_status_counts[duplicate_status] += 1
        expected_duplicate_status = (
            "confirmed_duplicate"
            if str(path) in exact_duplicate_paths
            else "possible_near_duplicate"
            if str(path) in near_duplicate_paths
            else "none_detected"
        )
        if (
            duplicate_status != expected_duplicate_status
            and not (
                duplicate_status == "reviewed_distinct"
                and expected_duplicate_status == "possible_near_duplicate"
            )
        ):
            duplicate_status_mismatches.append(
                {
                    "path": normalized_relative,
                    "manifest_status": duplicate_status,
                    "validator_status": expected_duplicate_status,
                }
            )
        if str(record["source_verified"]).lower() in {"true", "1", "yes"}:
            source_verified_count += 1
        else:
            source_unverified_paths.add(str(path))
        if status == "scope_mismatch" or "scope_mismatch" in manifest_flags:
            scope_mismatch_paths.add(str(path))
        if status in {"pending_review", "manual_review"} or any(
            flag in {"manual_review_required", "possible_near_duplicate"}
            for flag in record["review_flags"]
        ):
            pending_review_paths.add(str(path))
        if status == "manual_review" or "manual_review_required" in record["review_flags"]:
            manual_review_paths.add(str(path))

    duplicate_paths = sorted({
        relative
        for relatives in path_values_by_key.values()
        if len(relatives) > 1
        for relative in relatives
    })
    actual_paths = set(records_by_path)
    physical_image_paths = {
        path for path in actual_paths if path.suffix.lower() in IMAGE_SUFFIXES
    }
    unmanifested_files = sorted(
        str(path) for path in actual_paths - manifest_paths
    )
    report["source_manifest_audit"] = {
        "manifest_path": str(manifest_path),
        "rows": len(rows),
        "unique_paths": len(path_values_by_key),
        "physical_image_files": len(physical_image_paths),
        "manifested_image_files": len(physical_image_paths & manifest_paths),
        "duplicate_paths": duplicate_paths,
        "duplicate_manifest_row_count": sum(
            len(relatives) - 1
            for relatives in path_values_by_key.values()
            if len(relatives) > 1
        ),
        "missing_files": sorted(missing_files),
        "unmanifested_files": unmanifested_files,
        "invalid_paths": sorted(invalid_paths),
        "field_population": field_population,
        "missing_required_fields": missing_fields,
        "checksum_mismatches": sorted(checksum_mismatches),
        "dimension_mismatches": sorted(dimension_mismatches),
        "unsupported_labels": unsupported_labels,
        "scope_policy_violations": scope_policy_violations,
        "duplicate_status_mismatches": duplicate_status_mismatches,
        "image_scope_counts": dict(sorted(scope_counts.items())),
        "review_status_counts": dict(sorted(status_counts.items())),
        "group_id_status_counts": dict(sorted(group_id_status_counts.items())),
        "watermark_status_counts": dict(sorted(watermark_status_counts.items())),
        "duplicate_status_counts": dict(sorted(duplicate_status_counts.items())),
        "source_verified_count": source_verified_count,
        "source_unverified_paths": sorted(source_unverified_paths),
        "scope_mismatch_count": len(scope_mismatch_paths),
        "scope_mismatch_paths": sorted(scope_mismatch_paths),
        "pending_review_count": len(pending_review_paths),
        "pending_review_paths": sorted(pending_review_paths),
        "manual_review_count": len(manual_review_paths),
        "manual_review_paths": sorted(manual_review_paths),
    }


def write_validation_report(report: dict, records: list[dict], output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    (output_dir / "dataset_validation.json").write_text(
        json.dumps(report, indent=2),
        encoding="utf-8",
    )
    fields = [
        "path",
        "class_name",
        "status",
        "format",
        "width",
        "height",
        "bytes",
        "sha256",
        "source_type",
        "source_name",
        "source_url",
        "license",
        "original_class",
        "mapped_class",
        "label_support",
        "image_scope",
        "group_id",
        "checksum",
        "source_verified",
        "review_status",
        "duplicate_status",
        "blur_score",
        "review_flags",
    ]
    with (output_dir / "image_review.csv").open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        for record in records:
            row = {key: record.get(key, "") for key in fields if key != "review_flags"}
            row["review_flags"] = ";".join(record["review_flags"])
            writer.writerow(row)


def _read_source_manifest(data_dir: Path, manifest_path: Path) -> list[dict]:
    expected_fields = {
        "path",
        "source_type",
        "source_name",
        "license",
        "source_url",
        "group_id",
        "group_id_status",
        "review_status",
        "mapped_class",
        "label_support",
        "image_scope",
        "checksum",
        "source_verified",
        "review_flags",
        "watermark_status",
    }
    with manifest_path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        if not reader.fieldnames or not expected_fields.issubset(reader.fieldnames):
            raise ValueError(
                "Source manifest must contain: " + ", ".join(sorted(expected_fields))
            )
        entries = []
        seen_paths = set()
        for row_number, row in enumerate(reader, start=2):
            relative = (row["path"] or "").strip().replace("\\", "/")
            group_id = (row["group_id"] or "").strip()
            group_id_status = (row["group_id_status"] or "").strip()
            if not relative:
                raise ValueError(
                    f"{manifest_path}:{row_number} requires path"
                )
            if group_id_status not in GROUP_ID_STATUSES:
                raise ValueError(
                    f"{manifest_path}:{row_number} has invalid group_id_status "
                    f"{group_id_status!r}; expected one of "
                    f"{', '.join(sorted(GROUP_ID_STATUSES))}"
                )
            if group_id_status == "capture_group" and not group_id:
                raise ValueError(
                    f"{manifest_path}:{row_number} requires group_id for a "
                    "documented capture_group"
                )
            path = (data_dir / Path(relative)).resolve()
            if not path.is_relative_to(data_dir.resolve()):
                raise ValueError(f"Manifest path escapes dataset directory: {relative}")
            if relative in seen_paths:
                raise ValueError(f"Duplicate path in source manifest: {relative}")
            seen_paths.add(relative)
            entries.append(
                {
                    "path": path,
                    "relative_path": Path(relative).as_posix(),
                    "group_id": group_id,
                    "group_id_status": group_id_status,
                    "source_type": (row["source_type"] or "").strip(),
                    "source_name": (row["source_name"] or "").strip(),
                    "license": (row["license"] or "").strip(),
                    "source_url": (row["source_url"] or "").strip(),
                    "original_class": (row.get("original_class") or "").strip(),
                    "mapped_class": (row.get("mapped_class") or "").strip(),
                    "label_support": (row.get("label_support") or "").strip(),
                    "image_scope": (row.get("image_scope") or "").strip(),
                    "checksum": (row.get("checksum") or "").strip(),
                    "source_verified": (row.get("source_verified") or "").strip(),
                    "review_flags": [
                        flag.strip()
                        for flag in (row.get("review_flags") or "").split(";")
                        if flag.strip()
                    ],
                    "duplicate_status": (row.get("duplicate_status") or "").strip(),
                    "review_status": (row["review_status"] or "").strip(),
                    "watermark_status": (row.get("watermark_status") or "").strip(),
                }
            )
    return entries


def create_split_manifest(
    data_dir: Path,
    source_dir: Path,
    source_manifest: Path,
    output_path: Path,
    seed: int,
    selected_classes: tuple[str, ...] | None = None,
) -> dict:
    data_dir = data_dir.resolve()
    source_dir = source_dir.expanduser().resolve()
    source_manifest = source_manifest.expanduser().resolve()
    selected_classes = tuple(selected_classes or CLASS_NAMES)
    unknown_classes = sorted(set(selected_classes) - set(CLASS_NAMES))
    if unknown_classes or len(set(selected_classes)) != len(selected_classes):
        raise ValueError(f"Invalid selected classes: {unknown_classes or selected_classes}")
    expected_classes = ", ".join(selected_classes)
    if not source_dir.is_dir():
        raise FileNotFoundError(
            f"Source image directory not found: {source_dir}. Expected folders "
            f"for these classes: {expected_classes}."
        )

    validation_report, inspected = validate_dataset(
        source_dir, selected_classes=selected_classes
    )
    valid_image_count = len(inspected)
    if source_manifest.is_dir():
        manifest_status = (
            f"--source-manifest points to a directory, not a CSV file: "
            f"{source_manifest}. Pass a file such as "
            f"{data_dir / 'source_manifest.csv'}."
        )
        entries = []
    elif not source_manifest.is_file():
        manifest_status = (
            f"Source manifest CSV not found: {source_manifest}. Create it with "
            "one provenance row per source image."
        )
        entries = []
    else:
        entries = _read_source_manifest(data_dir, source_manifest)
        entries = [entry for entry in entries if _class_for_path(entry["path"]) in selected_classes]
        manifest_status = (
            f"Source manifest has 0 image rows: {source_manifest}."
            if not entries
            else ""
        )

    if valid_image_count == 0 or not entries:
        raise ValueError(
            "Cannot create a dataset split. "
            f"Looked in {source_dir}; found {valid_image_count} valid image(s) "
            f"among {validation_report['total_files_reviewed']} reviewed file(s). "
            "Accepted formats are .jpg, .jpeg, .png, and .webp, stored under "
            f"one of these class folders: {expected_classes}. "
            f"{manifest_status} Add genuine images and complete the CSV fields "
            "path, source_type, source_name, license, source_url, group_id, "
            "and review_status before splitting."
        )
    if any(record["status"] != "ok" for record in inspected):
        invalid_count = sum(record["status"] != "ok" for record in inspected)
        raise ValueError(
            f"Dataset has {invalid_count} corrupted, unsupported, or unlabelled "
            "images; resolve them before creating a split manifest"
        )

    image_paths = {
        record["path"] for record in inspected if record["status"] == "ok"
    }
    listed_paths = {str(entry["path"]) for entry in entries}
    if listed_paths != image_paths:
        missing = sorted(image_paths - listed_paths)
        unknown = sorted(listed_paths - image_paths)
        raise ValueError(
            f"Source manifest must cover every dataset image. "
            f"Missing entries: {missing[:5]}; invalid entries: {unknown[:5]}"
        )

    inspected_by_path = {record["path"]: record for record in inspected}
    for entry in entries:
        entry["class_name"] = _class_for_path(entry["path"])
        if entry["class_name"] is None:
            raise ValueError(f"Image is not inside one of the class folders: {entry['path']}")
        if entry["class_name"] not in selected_classes:
            raise ValueError(f"Unsupported class folder: {entry['class_name']}")
        for required in (
            "source_type",
            "source_name",
            "license",
            "original_class",
            "mapped_class",
            "label_support",
            "image_scope",
            "checksum",
            "source_verified",
            "review_status",
            "watermark_status",
        ):
            if not entry[required]:
                raise ValueError(
                    f"Source manifest entry {entry['relative_path']} needs {required}"
                )
        if entry["mapped_class"] != entry["class_name"]:
            raise ValueError(
                f"Mapped class does not match class folder for {entry['relative_path']}"
            )
        if entry["label_support"] not in {"source_documented", "expert_verified"}:
            raise ValueError(
                f"Unsupported label evidence for {entry['relative_path']}: "
                f"{entry['label_support']}"
            )
        if not _scope_is_acceptable(entry["class_name"], entry["image_scope"]):
            raise ValueError(
                f"Image scope {entry['image_scope']!r} is not accepted for "
                f"{entry['class_name']}: {entry['relative_path']}"
            )
        if entry["source_verified"].lower() not in {"true", "1", "yes"}:
            raise ValueError(
                f"Verify source provenance before splitting {entry['relative_path']}"
            )
        record = inspected_by_path[str(entry["path"])]
        if entry["checksum"].lower() != record["sha256"]:
            raise ValueError(
                f"Checksum does not match source file: {entry['relative_path']}"
            )
        if entry["watermark_status"] not in {
            "not_present",
            "rights_cleared",
            "not_applicable",
        }:
            raise ValueError(
                f"Resolve watermark or embedded-rights status for "
                f"{entry['relative_path']}: {entry['watermark_status']}"
            )
        if entry["duplicate_status"] in {
            "confirmed_duplicate",
            "possible_near_duplicate",
        }:
            raise ValueError(
                f"Resolve duplicate status before training: "
                f"{entry['relative_path']} ({entry['duplicate_status']})"
            )
        if entry["duplicate_status"] not in {"none_detected", "reviewed_distinct"}:
            raise ValueError(
                f"Invalid duplicate status for {entry['relative_path']}: "
                f"{entry['duplicate_status']}"
            )
        if entry["source_type"].lower() in {"public_dataset", "open_dataset"}:
            if entry["license"].lower() in {"unknown", "pending"}:
                raise ValueError(
                    f"Confirm the public-data licence before using "
                    f"{entry['relative_path']}"
                )
            if not entry["source_url"]:
                raise ValueError(
                    f"Record the source URL for public image {entry['relative_path']}"
                )

    path_units = {}
    group_parent = {}
    for entry in entries:
        unit = (
            f"capture:{entry['group_id']}"
            if entry["group_id_status"] == "capture_group"
            else f"image:{entry['relative_path']}"
        )
        path_units[str(entry["path"])] = unit
        group_parent[unit] = unit

    def find(unit: str) -> str:
        while group_parent[unit] != unit:
            group_parent[unit] = group_parent[group_parent[unit]]
            unit = group_parent[unit]
        return unit

    def union(first: str, second: str) -> None:
        first_root, second_root = find(first), find(second)
        if first_root != second_root:
            group_parent[second_root] = first_root

    hash_groups = defaultdict(list)
    for record in inspected:
        if record["sha256"]:
            hash_groups[record["sha256"]].append(record["path"])
    exact_duplicate_groups = [
        paths for paths in hash_groups.values() if len(paths) > 1
    ]
    if exact_duplicate_groups:
        raise ValueError(
            "Exact duplicate images cannot enter training splits; resolve "
            f"{len(exact_duplicate_groups)} duplicate group(s)"
        )
    duplicate_parent = {str(entry["path"]): str(entry["path"]) for entry in entries}

    def find_duplicate(path: str) -> str:
        while duplicate_parent[path] != path:
            duplicate_parent[path] = duplicate_parent[duplicate_parent[path]]
            path = duplicate_parent[path]
        return path

    def union_duplicates(first: str, second: str) -> None:
        first_root, second_root = find_duplicate(first), find_duplicate(second)
        if first_root != second_root:
            duplicate_parent[second_root] = first_root

    duplicate_edges = []
    for paths in hash_groups.values():
        if len(paths) > 1:
            first_path = paths[0]
            for path in paths[1:]:
                duplicate_edges.append((first_path, path))
    for pair in validation_report["possible_near_duplicate_pairs"]:
        duplicate_edges.append((pair[0], pair[1]))
    for first_path, second_path in duplicate_edges:
        union(path_units[first_path], path_units[second_path])
        union_duplicates(first_path, second_path)

    group_counts = defaultdict(Counter)
    for entry in entries:
        group = find(path_units[str(entry["path"])])
        review_status = entry["review_status"].lower()
        if review_status == "scope_mismatch":
            raise ValueError(
                f"Image is explicitly marked as a scope mismatch: "
                f"{entry['relative_path']} ({entry.get('image_scope') or 'unknown scope'})"
            )
        if review_status in {
            "needs_review",
            "rejected",
            "pending_review",
            "manual_review",
        }:
            raise ValueError(
                f"Resolve review status for {entry['relative_path']}: "
                f"{entry['review_status']}"
            )
        matching_record = inspected_by_path[str(entry["path"])]
        manifest_flags = set(entry["review_flags"]) - {
            "botanical_identity_not_independently_verified"
        }
        if (
            (matching_record["review_flags"] or manifest_flags)
            and entry["review_status"].lower()
            not in {
                "reviewed_keep",
                "expert_reviewed",
            }
        ):
            raise ValueError(
                f"Review flagged image {entry['relative_path']} and set "
                "review_status to reviewed_keep or expert_reviewed before splitting"
            )
        group_counts[group][entry["class_name"]] += 1

    total_by_class = Counter(entry["class_name"] for entry in entries)
    missing = [name for name in selected_classes if total_by_class[name] == 0]
    if missing:
        raise ValueError(f"Cannot split dataset; missing classes: {', '.join(missing)}")

    rng = random.Random(seed)
    split_units = list(group_counts)
    rng.shuffle(split_units)
    split_units.sort(
        key=lambda group: max(group_counts[group].values()),
        reverse=True,
    )
    target_by_split = {
        split: {
            class_name: total_by_class[class_name] * fraction
            for class_name in selected_classes
        }
        for split, fraction in SPLIT_FRACTIONS.items()
    }
    target_totals = {
        split: len(entries) * fraction for split, fraction in SPLIT_FRACTIONS.items()
    }
    assigned = {
        split: Counter()
        for split in SPLIT_FRACTIONS
    }
    total_assigned = Counter()
    group_split = {}
    split_names = tuple(SPLIT_FRACTIONS)

    for group in split_units:
        options = list(split_names)
        rng.shuffle(options)
        best_split = min(
            options,
            key=lambda split: sum(
                (
                    (
                        assigned[split][class_name]
                        + group_counts[group][class_name]
                        - target_by_split[split][class_name]
                    )
                    / max(target_by_split[split][class_name], 1)
                )
                ** 2
                for class_name in selected_classes
            )
            + 0.15
            * (
                (
                    total_assigned[split]
                    + sum(group_counts[group].values())
                    - target_totals[split]
                )
                / max(target_totals[split], 1)
            )
            ** 2,
        )
        group_split[group] = best_split
        assigned[best_split].update(group_counts[group])
        total_assigned[best_split] += sum(group_counts[group].values())

    for class_name in selected_classes:
        for target_split in split_names:
            if assigned[target_split][class_name]:
                continue
            candidates = []
            for group, source_split in group_split.items():
                if source_split == target_split or not group_counts[group][class_name]:
                    continue
                if any(
                    assigned[source_split][other_class] - count < 1
                    for other_class, count in group_counts[group].items()
                ):
                    continue
                candidates.append(group)
            if not candidates:
                continue
            group = min(
                candidates,
                key=lambda candidate: sum(
                    (
                        (
                            assigned[target_split][name]
                            + group_counts[candidate][name]
                            - target_by_split[target_split][name]
                        )
                        / max(target_by_split[target_split][name], 1)
                    )
                    ** 2
                    for name in selected_classes
                ),
            )
            source_split = group_split[group]
            assigned[source_split].subtract(group_counts[group])
            assigned[target_split].update(group_counts[group])
            total_assigned[source_split] -= sum(group_counts[group].values())
            total_assigned[target_split] += sum(group_counts[group].values())
            group_split[group] = target_split

    split_counts = {
        split: {name: assigned[split][name] for name in selected_classes}
        for split in SPLIT_FRACTIONS
    }
    missing_per_split = {
        split: [name for name in selected_classes if not assigned[split][name]]
        for split in SPLIT_FRACTIONS
    }
    if any(missing_per_split.values()):
        raise ValueError(
            "Group-aware split cannot place every class in each split. "
            f"Add more independent groups. Missing: {missing_per_split}"
        )

    duplicate_components = defaultdict(list)
    for path in duplicate_parent:
        duplicate_components[find_duplicate(path)].append(path)
    duplicate_group_by_path = {}
    for paths in duplicate_components.values():
        if len(paths) < 2:
            continue
        relative_paths = sorted(
            Path(path).relative_to(data_dir).as_posix() for path in paths
        )
        component_hash = hashlib.sha256(
            "\n".join(relative_paths).encode("utf-8")
        ).hexdigest()[:16]
        for path in paths:
            duplicate_group_by_path[path] = f"dup-{component_hash}"

    capture_group_count = len(
        {
            entry["group_id"]
            for entry in entries
            if entry["group_id_status"] == "capture_group"
        }
    )
    split_strategy = (
        "group_aware"
        if capture_group_count
        else "stratified_without_capture_groups"
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=(
                "path",
                "class_name",
                "group_id",
                "duplicate_group_id",
                "split",
            ),
        )
        writer.writeheader()
        for entry in entries:
            path = str(entry["path"])
            group = find(path_units[path])
            relative_to_data = entry["path"].relative_to(data_dir).as_posix()
            writer.writerow(
                {
                    "path": relative_to_data,
                    "class_name": entry["class_name"],
                    "group_id": (
                        entry["group_id"]
                        if entry["group_id_status"] == "capture_group"
                        else ""
                    ),
                    "duplicate_group_id": duplicate_group_by_path.get(path, ""),
                    "split": group_split[group],
                }
            )
    return {
        "seed": seed,
        "split_fractions": SPLIT_FRACTIONS,
        "counts_per_split": split_counts,
        "images_per_split": dict(total_assigned),
        "split_strategy": split_strategy,
        "capture_group_count": capture_group_count,
        "split_unit_count": len(split_units),
        "exact_duplicates_excluded": 0,
        "duplicate_cluster_count": len(set(duplicate_group_by_path.values())),
        "near_duplicate_pairs_kept_together": len(
            validation_report["possible_near_duplicate_pairs"]
        ),
        "manifest_path": str(output_path.resolve()),
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description=(
            "Validate rose images or create a group-aware/stratified split manifest."
        )
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    validate_parser = subparsers.add_parser("validate")
    validate_parser.add_argument(
        "--data-dir",
        type=Path,
        default=PROJECT_DIR / "data" / "rose" / "source",
    )
    validate_parser.add_argument(
        "--output-dir",
        type=Path,
        default=PROJECT_DIR / "reports" / "dataset",
    )
    validate_parser.add_argument("--source-manifest", type=Path)
    validate_parser.add_argument("--blur-threshold", type=float, default=10.0)
    validate_parser.add_argument("--classes", nargs="+", choices=CLASS_NAMES)

    split_parser = subparsers.add_parser("split")
    split_parser.add_argument(
        "--data-dir",
        type=Path,
        default=PROJECT_DIR / "data" / "rose",
    )
    split_parser.add_argument(
        "--source-dir",
        type=Path,
        default=PROJECT_DIR / "data" / "rose" / "source",
    )
    split_parser.add_argument(
        "--source-manifest",
        type=Path,
        default=PROJECT_DIR / "data" / "rose" / "source_manifest.csv",
    )
    split_parser.add_argument(
        "--output",
        type=Path,
        default=PROJECT_DIR / "data" / "rose" / "split_manifest.csv",
    )
    split_parser.add_argument("--seed", type=int, default=42)
    split_parser.add_argument(
        "--classes", nargs="+", choices=CLASS_NAMES,
        help="Classes to include; defaults to the complete seven-class project set.",
    )

    args = parser.parse_args()
    if args.command == "validate":
        source_manifest = args.source_manifest
        default_source_dir = PROJECT_DIR / "data" / "rose" / "source"
        if (
            source_manifest is None
            and args.data_dir.expanduser().resolve() == default_source_dir.resolve()
        ):
            source_manifest = PROJECT_DIR / "data" / "rose" / "source_manifest.csv"
        report, records = validate_dataset(
            args.data_dir,
            args.blur_threshold,
            source_manifest=source_manifest,
            selected_classes=tuple(args.classes) if args.classes else None,
        )
        write_validation_report(report, records, args.output_dir)
        print(json.dumps(report, indent=2))
        print(f"Review files: {args.output_dir.resolve()}")
    else:
        summary = create_split_manifest(
            args.data_dir,
            args.source_dir,
            args.source_manifest,
            args.output,
            args.seed,
            tuple(args.classes) if args.classes else None,
        )
        print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        print(f"Dataset operation failed: {error}", file=sys.stderr)
        raise SystemExit(2) from error
