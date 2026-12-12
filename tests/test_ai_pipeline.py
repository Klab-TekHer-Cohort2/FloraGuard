import csv
import hashlib
import json
import random
from pathlib import Path

import pytest
from PIL import Image, ImageDraw

import dataset_tools
import predictor
import train_model
from activate_model import activate_model
from dataset_tools import CLASS_NAMES
from severity import estimate_severity
from test_predictor import select_test_image


class FakeModel:
    def __init__(self, scores):
        self.scores = [scores]
        self.received_shape = None

    def predict(self, batch, verbose=0):
        self.received_shape = (
            len(batch),
            len(batch[0]),
            len(batch[0][0]),
            len(batch[0][0][0]),
        )
        return self.scores


def _rose_like_image(path: Path, seed: int) -> None:
    rng = random.Random(seed)
    pixels = [
        tuple(rng.randrange(40, 220) for _ in range(3))
        for _ in range(64 * 64)
    ]
    image = Image.new("RGB", (64, 64))
    image.putdata(pixels)
    image.save(path, format="PNG")


def _class_scores(class_name: str, confidence: float = 0.9) -> list[float]:
    scores = [0.0] * len(CLASS_NAMES)
    index = CLASS_NAMES.index(class_name)
    scores[index] = confidence
    remaining = (1 - confidence) / (len(CLASS_NAMES) - 1)
    for other in range(len(CLASS_NAMES)):
        if other != index:
            scores[other] = remaining
    return scores


def test_predictor_returns_contract_fields_and_model_version(tmp_path, monkeypatch):
    photo = tmp_path / "rose.png"
    Image.new("RGB", (80, 60), (30, 120, 35)).save(photo)
    model = FakeModel(_class_scores("spider_mite"))
    monkeypatch.setattr(
        predictor,
        "_resolve_model_bundle",
        lambda: (
            tmp_path / "floraguard_v1.keras",
            {
                "class_names": list(CLASS_NAMES),
                "image_size": [224, 224],
                "model_version": "v1",
            },
        ),
    )
    monkeypatch.setattr(predictor, "_load_model", lambda _path: model)

    detailed = predictor.predict_rose_problem(photo)
    result = predictor.predict_image(photo)

    assert set(result) == {
        "problem",
        "severity",
        "confidence",
        "candidate_problem",
        "model_version",
    }
    assert result["problem"] == "spider_mite"
    assert result["confidence"] == pytest.approx(0.9, abs=1e-4)
    assert result["severity"] in {"low", "medium", "high", "unknown"}
    assert result["candidate_problem"] is None
    assert result["model_version"] == "v1"
    assert set(detailed["class_probabilities"]) == set(CLASS_NAMES)
    assert sum(detailed["class_probabilities"].values()) == pytest.approx(1.0, abs=1e-5)
    assert model.received_shape == (1, 224, 224, 3)


def test_low_confidence_returns_uncertain_and_unknown_severity(tmp_path, monkeypatch):
    photo = tmp_path / "rose.png"
    Image.new("RGB", (80, 60), (30, 120, 35)).save(photo)
    monkeypatch.setattr(
        predictor,
        "_resolve_model_bundle",
        lambda: (
            tmp_path / "floraguard_v1.keras",
            {"class_names": list(CLASS_NAMES), "image_size": [224, 224]},
        ),
    )
    monkeypatch.setattr(
        predictor,
        "_load_model",
        lambda _path: FakeModel(_class_scores("thrips", 0.42)),
    )

    result = predictor.predict_rose_problem(photo, confidence_threshold=0.60)

    assert result["problem"] == "uncertain"
    assert result["top_candidate"] == "thrips"
    assert result["confidence"] == pytest.approx(0.42, abs=1e-4)
    assert result["severity"] == "unknown"
    assert result["uncertain"] is True


@pytest.mark.parametrize("threshold", [-0.1, 1.1])
def test_predictor_rejects_invalid_confidence_threshold(tmp_path, threshold):
    photo = tmp_path / "rose.png"
    Image.new("RGB", (80, 60), "green").save(photo)

    with pytest.raises(ValueError, match="between 0 and 1"):
        predictor.predict_rose_problem(photo, confidence_threshold=threshold)


def test_predictor_reports_missing_model_and_invalid_images(tmp_path, monkeypatch):
    monkeypatch.delenv("FLORAGUARD_MODEL_PATH", raising=False)
    monkeypatch.setattr(predictor, "MODEL_DIR", tmp_path / "models")
    (tmp_path / "models").mkdir()
    with pytest.raises(FileNotFoundError, match="No active trained model"):
        predictor._resolve_model_bundle()

    corrupted = tmp_path / "corrupted.jpg"
    corrupted.write_bytes(b"not an image")
    with pytest.raises(ValueError, match="Invalid or corrupted image"):
        predictor._load_image(corrupted)

    unsupported = tmp_path / "rose.bmp"
    Image.new("RGB", (64, 64), "green").save(unsupported)
    with pytest.raises(ValueError, match="Unsupported image format"):
        predictor._load_image(unsupported)

    with pytest.raises(FileNotFoundError, match="Image does not exist"):
        predictor._load_image(tmp_path / "missing.jpg")


def test_predictor_rejects_invalid_model_probabilities(tmp_path, monkeypatch):
    photo = tmp_path / "rose.png"
    Image.new("RGB", (64, 64), "green").save(photo)
    monkeypatch.setattr(
        predictor,
        "_resolve_model_bundle",
        lambda: (
            tmp_path / "model.keras",
            {"class_names": list(CLASS_NAMES), "image_size": [224, 224]},
        ),
    )
    monkeypatch.setattr(
        predictor,
        "_load_model",
        lambda _path: FakeModel([0.1] * len(CLASS_NAMES)),
    )

    with pytest.raises(ValueError, match="invalid class probabilities"):
        predictor.predict_rose_problem(photo)


def test_prototype_severity_is_based_on_visible_coverage_not_confidence():
    low_image = Image.new("RGB", (224, 224), (0, 128, 0))
    medium_image = low_image.copy()
    ImageDraw.Draw(medium_image).rectangle((0, 0, 70, 70), fill=(150, 85, 35))
    high_image = low_image.copy()
    ImageDraw.Draw(high_image).rectangle((0, 0, 130, 130), fill=(150, 85, 35))

    low = estimate_severity(low_image, "spider_mite")
    medium = estimate_severity(medium_image, "spider_mite")
    high = estimate_severity(high_image, "spider_mite")

    assert low["severity"] == "low"
    assert medium["severity"] == "medium"
    assert high["severity"] == "high"
    assert low["severity_source"] == "prototype_visual_coverage"
    assert estimate_severity(high_image, "uncertain")["severity"] == "unknown"


def test_activate_existing_version_changes_pointer_without_retraining(
    tmp_path,
    monkeypatch,
):
    model_path = tmp_path / "floraguard_v2.keras"
    metadata_path = tmp_path / "floraguard_v2_metadata.json"
    model_path.write_bytes(b"test model placeholder")
    metadata_path.write_text(
        json.dumps({"class_names": list(CLASS_NAMES), "model_version": "v2"}),
        encoding="utf-8",
    )
    active_dir = tmp_path / "models"
    monkeypatch.setattr(predictor, "MODEL_DIR", active_dir)
    active_path = activate_model(model_path, active_dir=active_dir)

    active = json.loads(active_path.read_text(encoding="utf-8"))
    resolved_model_path, metadata = predictor._resolve_model_bundle()
    assert resolved_model_path == model_path.resolve()
    assert metadata["model_version"] == "v2"
    assert Path(active["model_file"]) == model_path.resolve()
    assert Path(active["metadata_file"]) == metadata_path.resolve()


def test_activate_models_directory_when_it_contains_one_version(tmp_path):
    models_dir = tmp_path / "models"
    models_dir.mkdir()
    model_path = models_dir / "floraguard_v1.keras"
    model_path.write_bytes(b"test model placeholder")
    model_path.with_name("floraguard_v1_metadata.json").write_text(
        json.dumps({"class_names": list(CLASS_NAMES), "model_version": "v1"}),
        encoding="utf-8",
    )

    active_path = activate_model(models_dir, active_dir=tmp_path / "active")

    active = json.loads(active_path.read_text(encoding="utf-8"))
    assert Path(active["model_file"]) == model_path.resolve()


def test_activate_models_directory_explains_missing_or_ambiguous_model(tmp_path):
    models_dir = tmp_path / "models"
    models_dir.mkdir()

    with pytest.raises(FileNotFoundError, match="The model has not been trained yet"):
        activate_model(models_dir, active_dir=tmp_path / "active")

    for version in ("v1", "v2"):
        (models_dir / f"floraguard_{version}.keras").write_bytes(b"placeholder")
    with pytest.raises(ValueError, match="Multiple model versions were found"):
        activate_model(models_dir, active_dir=tmp_path / "active")


def test_test_predictor_selects_an_image_from_the_test_split(tmp_path):
    data_dir = tmp_path / "rose"
    rows = []
    for class_name in CLASS_NAMES:
        for split in ("train", "validation", "test"):
            relative_path = Path("source") / class_name / f"{split}.png"
            image_path = data_dir / relative_path
            image_path.parent.mkdir(parents=True, exist_ok=True)
            Image.new("RGB", (64, 64), "green").save(image_path)
            rows.append(
                {
                    "path": relative_path.as_posix(),
                    "class_name": class_name,
                    "group_id": f"{class_name}-{split}",
                    "split": split,
                }
            )
    manifest_path = data_dir / "split_manifest.csv"
    with manifest_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)

    selected = select_test_image(data_dir)

    assert selected.is_file()
    assert selected.stem == "test"


def test_model_training_refuses_to_overwrite_a_version(tmp_path):
    model_path = tmp_path / "floraguard_v1.keras"
    metadata_path = tmp_path / "floraguard_v1_metadata.json"
    model_path.write_bytes(b"existing model bytes")
    metadata_path.write_text("{}", encoding="utf-8")
    original_model = model_path.read_bytes()

    with pytest.raises(FileExistsError, match="Refusing to overwrite"):
        train_model._ensure_new_version((model_path, metadata_path))

    assert model_path.read_bytes() == original_model


def test_dataset_validation_reports_corruption_duplicates_and_counts(tmp_path):
    source = tmp_path / "source"
    for class_name in CLASS_NAMES:
        (source / class_name).mkdir(parents=True)
    image_path = source / CLASS_NAMES[0] / "healthy.png"
    Image.new("RGB", (80, 70), "green").save(image_path)
    (source / CLASS_NAMES[1] / "duplicate.png").write_bytes(image_path.read_bytes())
    (source / CLASS_NAMES[2] / "bad.png").write_bytes(b"broken")
    (source / CLASS_NAMES[3] / "wrong.txt").write_text("not an image", encoding="utf-8")

    report, records = dataset_tools.validate_dataset(source)

    assert report["total_files_reviewed"] == 4
    assert report["valid_images"] == 2
    assert report["counts_per_class"]["healthy"] == 1
    assert len(report["corrupted_images"]) == 1
    assert len(report["invalid_images"]) == 1
    assert len(report["exact_duplicate_groups"]) == 1
    assert "exact_duplicate" in report["review_flags_by_path"][
        str(image_path)
    ]
    assert len(records) == 4

    output = tmp_path / "report"
    dataset_tools.write_validation_report(report, records, output)
    assert json.loads((output / "dataset_validation.json").read_text())["valid_images"] == 2
    assert (output / "image_review.csv").is_file()
    assert image_path.is_file()


def test_dataset_validation_inspects_unlabelled_candidate_images(tmp_path):
    candidates = tmp_path / "candidates"
    candidates.mkdir()
    image_path = candidates / "rose.jpg"
    Image.new("RGB", (80, 70), "red").save(image_path)
    (candidates / "duplicate.jpg").write_bytes(image_path.read_bytes())
    (candidates / "corrupted.jpg").write_bytes(b"broken")

    report, records = dataset_tools.validate_dataset(candidates)

    assert report["valid_images"] == 2
    assert report["invalid_images"] == []
    assert len(report["unlabelled_images"]) == 2
    assert len(report["corrupted_images"]) == 1
    assert len(report["exact_duplicate_groups"]) == 1
    inspected = next(record for record in records if record["path"] == str(image_path))
    assert inspected["status"] == "unlabelled"
    assert inspected["width"] == 80
    assert inspected["height"] == 70
    assert inspected["sha256"] == hashlib.sha256(image_path.read_bytes()).hexdigest()


def test_dataset_validation_reports_scope_and_manifest_integrity(tmp_path):
    data_dir = tmp_path / "rose"
    source_dir = data_dir / "source"
    class_dir = source_dir / "healthy"
    class_dir.mkdir(parents=True)
    image_path = class_dir / "leaf.png"
    Image.new("RGB", (80, 70), "green").save(image_path)
    unmanifested_path = class_dir / "unmanifested.png"
    Image.new("RGB", (80, 70), "blue").save(unmanifested_path)

    manifest_path = data_dir / "source_manifest.csv"
    fields = [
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
        "width",
        "height",
        "review_status",
        "source_verified",
        "duplicate_status",
        "review_flags",
        "label_evidence",
        "expert_review",
        "watermark_status",
        "augmentation_status",
    ]
    with manifest_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        leaf_row = {
            "path": "source/healthy/leaf.png",
            "source_type": "public_dataset",
            "source_name": "test source",
            "source_url": "https://example.test/dataset",
            "license": "CC BY 4.0",
            "original_class": "Fresh leaves",
            "mapped_class": "healthy",
            "label_support": "source_documented",
            "image_scope": "rose_leaf",
            "group_id": "test-group",
            "group_id_status": "capture_group",
            "checksum": hashlib.sha256(image_path.read_bytes()).hexdigest(),
            "width": "80",
            "height": "70",
            "review_status": "scope_mismatch",
            "source_verified": "true",
            "duplicate_status": "none_detected",
            "review_flags": "scope_mismatch;manual_review_required",
            "label_evidence": "test source label",
            "expert_review": "not_performed",
            "watermark_status": "not_applicable",
            "augmentation_status": "original",
        }
        writer.writerow(leaf_row)
        writer.writerow(leaf_row)
        writer.writerow(
            {
                "path": "source/healthy/missing.png",
                "source_type": "public_dataset",
                "source_name": "test source",
                "source_url": "https://example.test/dataset",
                "license": "CC BY 4.0",
                "original_class": "Fresh leaves",
                "mapped_class": "healthy",
                "label_support": "source_documented",
                "image_scope": "rose_leaf",
                "group_id": "test-group",
                "group_id_status": "capture_group",
                "checksum": "missing-checksum",
                "width": "80",
                "height": "70",
                "review_status": "scope_mismatch",
                "source_verified": "true",
                "duplicate_status": "none_detected",
                "review_flags": "scope_mismatch",
                "label_evidence": "test source label",
                "expert_review": "not_performed",
                "watermark_status": "not_applicable",
                "augmentation_status": "original",
            }
        )

    report, records = dataset_tools.validate_dataset(
        source_dir,
        source_manifest=manifest_path,
    )
    audit = report["source_manifest_audit"]
    assert audit["rows"] == 3
    assert audit["missing_files"] == ["source/healthy/missing.png"]
    assert audit["unmanifested_files"] == [str(unmanifested_path.resolve())]
    assert audit["duplicate_paths"] == ["source/healthy/leaf.png"]
    assert audit["duplicate_manifest_row_count"] == 1
    assert audit["checksum_mismatches"] == []
    assert audit["scope_mismatch_count"] == 1
    assert audit["pending_review_count"] == 1
    assert audit["field_population"]["source_url"]["populated"] == 3
    assert report["valid_images"] == 2
    assert records[0]["image_scope"] == "rose_leaf"
    assert "manual_review_required" in report["review_flags_by_path"][
        str(image_path)
    ]

    output = tmp_path / "report"
    dataset_tools.write_validation_report(report, records, output)
    with (output / "image_review.csv").open(newline="", encoding="utf-8") as file:
        review_rows = list(csv.DictReader(file))
    assert review_rows[0]["image_scope"] == "rose_leaf"
    assert review_rows[0]["review_status"] == "scope_mismatch"


def test_split_rejects_scope_not_appropriate_for_class(tmp_path):
    data_dir = tmp_path / "rose"
    source_dir = data_dir / "source"
    rows = []
    for class_name in CLASS_NAMES:
        image_path = source_dir / class_name / "leaf.png"
        image_path.parent.mkdir(parents=True)
        Image.new("RGB", (80, 70), "green").save(image_path)
        rows.append(
            {
                "path": image_path.relative_to(data_dir).as_posix(),
                "source_type": "public_dataset",
                "source_name": "test source",
                "license": "CC BY 4.0",
                "source_url": "https://example.test/dataset",
                "original_class": class_name,
                "mapped_class": class_name,
                "label_support": "source_documented",
                "group_id": f"group-{class_name}",
                "group_id_status": "capture_group",
                "checksum": hashlib.sha256(image_path.read_bytes()).hexdigest(),
                "source_verified": "true",
                "review_flags": "",
                "review_status": "source_documented",
                "image_scope": (
                    "rose_flower" if class_name == "black_spot" else "rose_leaf"
                ),
                "watermark_status": "not_present",
                "duplicate_status": "none_detected",
            }
        )

    manifest_path = data_dir / "source_manifest.csv"
    with manifest_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)

    with pytest.raises(ValueError, match="Image scope .* is not accepted"):
        dataset_tools.create_split_manifest(
            data_dir,
            source_dir,
            manifest_path,
            data_dir / "split_manifest.csv",
            seed=42,
        )


def test_split_reports_empty_source_and_empty_manifest_actionably(tmp_path):
    data_dir = tmp_path / "rose"
    source_dir = data_dir / "source"
    for class_name in CLASS_NAMES:
        (source_dir / class_name).mkdir(parents=True)
    manifest = data_dir / "source_manifest.csv"
    manifest.write_text(
        "path,source_type,source_name,license,source_url,group_id,"
        "group_id_status,review_status,mapped_class,label_support,image_scope,"
        "checksum,source_verified,review_flags,watermark_status\n",
        encoding="utf-8",
    )

    with pytest.raises(ValueError) as error:
        dataset_tools.create_split_manifest(
            data_dir,
            source_dir,
            manifest,
            data_dir / "split_manifest.csv",
            seed=42,
        )

    message = str(error.value)
    assert str(source_dir) in message
    assert "found 0 valid image(s) among 0 reviewed file(s)" in message
    assert "Source manifest has 0 image rows" in message
    assert ".jpg, .jpeg, .png, and .webp" in message
    assert "healthy, spider_mite, thrips" in message


def test_split_rejects_directory_as_source_manifest(tmp_path):
    data_dir = tmp_path / "rose"
    source_dir = data_dir / "source"
    for class_name in CLASS_NAMES:
        (source_dir / class_name).mkdir(parents=True)

    with pytest.raises(ValueError, match="--source-manifest points to a directory"):
        dataset_tools.create_split_manifest(
            data_dir,
            source_dir,
            data_dir,
            data_dir / "split_manifest.csv",
            seed=42,
        )


def test_training_rejects_empty_split_manifest_and_missing_directories(tmp_path):
    manifest = tmp_path / "split_manifest.csv"
    manifest.write_text("path,class_name,group_id,split\n", encoding="utf-8")

    with pytest.raises(ValueError, match="contains no image rows"):
        train_model.read_split_manifest(manifest, tmp_path)

    with pytest.raises(FileNotFoundError, match="Prepare a validated split manifest"):
        train_model._directory_records(tmp_path / "rose")


def test_group_aware_split_is_reproducible_and_keeps_capture_groups_together(tmp_path):
    data_dir = tmp_path / "data"
    source_dir = data_dir / "source"
    source_manifest = data_dir / "source_manifest.csv"
    source_manifest.parent.mkdir(parents=True)
    entries = []
    for class_index, class_name in enumerate(CLASS_NAMES):
        class_dir = source_dir / class_name
        class_dir.mkdir(parents=True)
        for group_index in range(5):
            image_path = class_dir / f"plant-{group_index}.png"
            _rose_like_image(image_path, class_index * 100 + group_index)
            entries.append(
                {
                    "path": image_path.relative_to(data_dir).as_posix(),
                    "source_type": "synthetic_test_fixture",
                    "source_name": "unit test",
                    "license": "generated test fixture",
                    "source_url": "",
                    "original_class": class_name,
                    "mapped_class": class_name,
                    "label_support": "source_documented",
                    "image_scope": "rose_leaf",
                    "group_id": f"{class_name}-plant-{group_index}",
                    "group_id_status": "capture_group",
                    "checksum": hashlib.sha256(image_path.read_bytes()).hexdigest(),
                    "source_verified": "true",
                    "review_flags": "",
                    "review_status": "test_only",
                    "watermark_status": "not_applicable",
                    "duplicate_status": "none_detected",
                }
            )
    with source_manifest.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=entries[0].keys())
        writer.writeheader()
        writer.writerows(entries)

    manifest_path = data_dir / "split_manifest.csv"
    first = dataset_tools.create_split_manifest(
        data_dir, source_dir, source_manifest, manifest_path, seed=42
    )
    initial_manifest = manifest_path.read_text(encoding="utf-8")
    second = dataset_tools.create_split_manifest(
        data_dir, source_dir, source_manifest, manifest_path, seed=42
    )

    assert first["counts_per_split"] == second["counts_per_split"]
    assert manifest_path.read_text(encoding="utf-8") == initial_manifest
    rows = list(csv.DictReader(manifest_path.open(encoding="utf-8")))
    group_splits = {}
    for row in rows:
        group_splits.setdefault(row["group_id"], row["split"])
        assert group_splits[row["group_id"]] == row["split"]
    assert first["split_strategy"] == "group_aware"
    assert set(row["split"] for row in rows) == {"train", "validation", "test"}


def test_stratified_fallback_keeps_near_duplicates_together(tmp_path):
    data_dir = tmp_path / "data"
    source_dir = data_dir / "source"
    source_manifest = data_dir / "source_manifest.csv"
    source_manifest.parent.mkdir(parents=True)
    entries = []

    for class_index, class_name in enumerate(CLASS_NAMES):
        class_dir = source_dir / class_name
        class_dir.mkdir(parents=True)
        for image_index in range(8):
            image_path = class_dir / f"image-{image_index}.png"
            image_seed = (
                class_index * 100
                if class_name == "healthy" and image_index == 1
                else class_index * 100 + image_index
            )
            _rose_like_image(image_path, image_seed)
            if class_name == "healthy" and image_index == 1:
                with Image.open(image_path) as original:
                    changed = original.copy()
                red, green, blue = changed.getpixel((0, 0))
                changed.putpixel((0, 0), ((red + 1) % 256, green, blue))
                changed.save(image_path)
            entries.append(
                {
                    "path": image_path.relative_to(data_dir).as_posix(),
                    "source_type": "synthetic_test_fixture",
                    "source_name": "unit test",
                    "license": "generated test fixture",
                    "source_url": "",
                    "original_class": class_name,
                    "mapped_class": class_name,
                    "label_support": "source_documented",
                    "image_scope": "rose_leaf",
                    "group_id": "",
                    "group_id_status": "unavailable",
                    "checksum": hashlib.sha256(image_path.read_bytes()).hexdigest(),
                    "source_verified": "true",
                    "review_flags": "",
                    "review_status": "reviewed_keep",
                    "watermark_status": "not_applicable",
                    "duplicate_status": (
                        "reviewed_distinct"
                        if class_name == "healthy" and image_index in {0, 1}
                        else "none_detected"
                    ),
                }
            )

    with source_manifest.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=entries[0].keys())
        writer.writeheader()
        writer.writerows(entries)

    manifest_path = data_dir / "split_manifest.csv"
    summary = dataset_tools.create_split_manifest(
        data_dir, source_dir, source_manifest, manifest_path, seed=42
    )
    rows = list(csv.DictReader(manifest_path.open(encoding="utf-8")))
    duplicate_rows = [
        row for row in rows if row["path"].startswith("source/healthy/image-")
        and row["path"].endswith(("image-0.png", "image-1.png"))
    ]

    assert summary["split_strategy"] == "stratified_without_capture_groups"
    assert all(not row["group_id"] for row in rows)
    assert len({row["duplicate_group_id"] for row in duplicate_rows}) == 1
    assert len({row["split"] for row in duplicate_rows}) == 1
    assert set(row["split"] for row in rows) == {"train", "validation", "test"}
    train_model.read_split_manifest(manifest_path, data_dir)


def test_split_rejects_exact_duplicate_files(tmp_path):
    data_dir = tmp_path / "data"
    source_dir = data_dir / "source"
    source_manifest = data_dir / "source_manifest.csv"
    source_manifest.parent.mkdir(parents=True)
    entries = []
    for class_index, class_name in enumerate(CLASS_NAMES):
        class_dir = source_dir / class_name
        class_dir.mkdir(parents=True)
        for image_index in range(4):
            image_path = class_dir / f"image-{image_index}.png"
            _rose_like_image(image_path, class_index * 100 + image_index)
            entries.append(
                {
                    "path": image_path.relative_to(data_dir).as_posix(),
                    "source_type": "synthetic_test_fixture",
                    "source_name": "unit test",
                    "license": "generated test fixture",
                    "source_url": "",
                    "original_class": class_name,
                    "mapped_class": class_name,
                    "label_support": "source_documented",
                    "image_scope": "rose_leaf",
                    "group_id": "",
                    "group_id_status": "unavailable",
                    "checksum": hashlib.sha256(image_path.read_bytes()).hexdigest(),
                    "source_verified": "true",
                    "review_flags": "",
                    "review_status": "reviewed_keep",
                    "watermark_status": "not_applicable",
                    "duplicate_status": "none_detected",
                }
            )
        if class_name == "healthy":
            duplicate_path = class_dir / "exact-copy.png"
            duplicate_path.write_bytes((class_dir / "image-0.png").read_bytes())
            entries.append(
                {
                    **entries[0],
                    "path": duplicate_path.relative_to(data_dir).as_posix(),
                    "checksum": hashlib.sha256(duplicate_path.read_bytes()).hexdigest(),
                }
            )
    with source_manifest.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=entries[0].keys())
        writer.writeheader()
        writer.writerows(entries)

    with pytest.raises(ValueError, match="Exact duplicate images cannot enter"):
        dataset_tools.create_split_manifest(
            data_dir, source_dir, source_manifest, data_dir / "split_manifest.csv", 42
        )


def test_class_metrics_are_computed_from_confusion_matrix():
    metrics = train_model._metrics_from_predictions(
        [0, 0, 1, 1],
        [0, 1, 1, 1],
        ("healthy", "spider_mite"),
    )

    assert metrics["accuracy"] == 0.75
    assert metrics["per_class"]["healthy"] == {
        "precision": 1.0,
        "recall": 0.5,
        "f1_score": 0.666667,
        "support": 2,
    }
    assert metrics["confusion_matrix"] == [[1, 1], [0, 2]]


def test_confidence_metrics_report_uncertain_rate_and_accepted_accuracy():
    summary = train_model._confidence_metrics(
        [0, 1, 1],
        [0, 0, 1],
        [0.9, 0.4, 0.7],
        0.6,
    )

    assert summary == {
        "threshold": 0.6,
        "test_count": 3,
        "uncertain_count": 1,
        "uncertain_rate": 0.333333,
        "accepted_prediction_count": 2,
        "accuracy_on_accepted_predictions": 1.0,
    }


def test_training_history_merges_stages_and_experiment_log_appends(tmp_path):
    first_history = type(
        "History",
        (),
        {"history": {"loss": [1.0, 0.8], "val_loss": [1.1, 0.9]}},
    )()
    second_history = type(
        "History",
        (),
        {"history": {"loss": [0.7], "val_loss": [0.85]}},
    )()
    merged = train_model._merge_histories(first_history, second_history)
    log_path = tmp_path / "experiments" / "experiments.jsonl"

    train_model._record_experiment(log_path, {"experiment_id": "run-1"})
    train_model._record_experiment(log_path, {"experiment_id": "run-2"})

    records = [
        json.loads(line)
        for line in log_path.read_text(encoding="utf-8").splitlines()
    ]
    assert merged == {
        "loss": [1.0, 0.8, 0.7],
        "val_loss": [1.1, 0.9, 0.85],
    }
    assert [record["experiment_id"] for record in records] == ["run-1", "run-2"]


def test_training_metadata_paths_are_portable():
    assert train_model._portable_path(train_model.PROJECT_DIR / "data" / "rose") == (
        "data/rose"
    )
    assert train_model._portable_path(Path("C:/colab/data/split.csv")) == (
        "external/split.csv"
    )


def test_confusion_matrix_artifact_is_written(tmp_path):
    output = tmp_path / "confusion.png"
    train_model._save_confusion_matrix_png(
        [[4, 1], [2, 3]],
        ("healthy", "spider_mite"),
        output,
    )

    with Image.open(output) as image:
        assert image.format == "PNG"
        assert image.width > 0
        assert image.height > 0


def test_split_manifest_rejects_a_group_in_multiple_splits(tmp_path):
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    rows = []
    for class_name in CLASS_NAMES:
        image_dir = data_dir / "source" / class_name
        image_dir.mkdir(parents=True)
        photo = image_dir / f"{class_name}.png"
        Image.new("RGB", (64, 64), "green").save(photo)
        rows.append(
            {
                "path": photo.relative_to(data_dir).as_posix(),
                "class_name": class_name,
                "group_id": "shared-plant",
                "split": "train",
            }
        )
    rows[-1]["split"] = "test"
    manifest = data_dir / "split_manifest.csv"
    with manifest.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)

    with pytest.raises(ValueError, match="occurs in multiple splits"):
        train_model.read_split_manifest(manifest, data_dir)
