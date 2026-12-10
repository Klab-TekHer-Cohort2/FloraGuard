"""Unit and API tests for the Recovery Tracker feature.

Note: Programmatically generated images in this module are synthetic test
fixtures only and are never used for model training.
"""

from dataclasses import replace
from io import BytesIO
import sqlite3

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.config import Settings
from app.database import Database
from app.main import create_app
from app.recovery import (
    assess_photo_comparability,
    assess_reliability,
    calculate_healing_percent,
    compute_photo_stats,
    determine_status,
    evaluate_case_progress,
)
from app.recovery_advice import RECOVERY_ADVICE, get_recovery_advice


def _make_synthetic_leaf_bytes(
    *,
    spot_box: tuple[int, int, int, int] | None = None,
    spot_color: tuple[int, int, int] = (150, 85, 35),
    leaf_color: tuple[int, int, int] = (30, 130, 45),
    image_format: str = "JPEG",
) -> bytes:
    """Create a synthetic test fixture image (never used for training)."""
    image = Image.new("RGB", (224, 224), leaf_color)
    if spot_box is not None:
        ImageDraw.Draw(image).rectangle(spot_box, fill=spot_color)
    buffer = BytesIO()
    image.save(buffer, format=image_format)
    return buffer.getvalue()


class FakeWeather:
    def current(self, latitude, longitude):
        return {
            "status": "unavailable",
            "temperature": None,
            "humidity": None,
            "observed_at": None,
            "source": "test",
        }


def build_client(tmp_path, predictor=None, **settings_overrides):
    settings = Settings(
        database_path=tmp_path / "floraguard-recovery.sqlite",
        upload_dir=tmp_path / "uploads",
        areas=("Gishari Flower Park", "Rwamagana North"),
        area_coordinates={},
        ussd_code="*XXX#",
        confidence_threshold=0.60,
        risk_window_days=7,
        risk_radius_km=5,
        risk_medium_threshold=30,
        risk_high_threshold=65,
        max_image_size_bytes=10 * 1024 * 1024,
        weather_timeout_seconds=0.1,
        predictor_path=None,
        cors_origins=("http://localhost:5173",),
        recovery_damage_threshold=0.02,
    )
    if settings_overrides:
        settings = replace(settings, **settings_overrides)
    app = create_app(
        settings=settings,
        predictor_function=predictor,
        weather_service=FakeWeather(),
    )
    return TestClient(app)


# --- Unit tests for pure recovery math & rules ---


def test_healing_percent_calculation_and_near_zero_baseline():
    improving = calculate_healing_percent(0.40, 0.20)
    assert improving["measurable"] is True
    assert improving["healing_percent"] == pytest.approx(50.0)

    worsening = calculate_healing_percent(0.20, 0.35)
    assert worsening["measurable"] is True
    assert worsening["healing_percent"] == 0.0
    assert worsening["damage_change_fraction"] == pytest.approx(0.15)

    tiny_baseline = calculate_healing_percent(0.005, 0.002)
    assert tiny_baseline["measurable"] is False
    assert tiny_baseline["healing_percent"] is None
    assert "not enough damage" in tiny_baseline["message"].lower()


def test_status_rules_cover_active_improving_stalled_worsening_and_recovered():
    assert determine_status([{"taken_at": "2026-11-01T08:00:00Z", "damage_fraction": 0.25}]) == "active"

    improving = [
        {"id": 1, "taken_at": "2026-11-01T08:00:00Z", "damage_fraction": 0.30, "new_spots": False},
        {"id": 2, "taken_at": "2026-11-05T08:00:00Z", "damage_fraction": 0.20, "new_spots": False},
        {"id": 3, "taken_at": "2026-11-09T08:00:00Z", "damage_fraction": 0.10, "new_spots": False},
    ]
    assert determine_status(improving) == "improving"

    stalled = [
        {"id": 1, "taken_at": "2026-11-01T08:00:00Z", "damage_fraction": 0.20, "new_spots": False},
        {"id": 2, "taken_at": "2026-11-05T08:00:00Z", "damage_fraction": 0.205, "new_spots": False},
        {"id": 3, "taken_at": "2026-11-09T08:00:00Z", "damage_fraction": 0.198, "new_spots": False},
    ]
    assert determine_status(stalled) == "stalled"

    worsening = [
        {"id": 1, "taken_at": "2026-11-01T08:00:00Z", "damage_fraction": 0.12, "new_spots": False},
        {"id": 2, "taken_at": "2026-11-05T08:00:00Z", "damage_fraction": 0.18, "new_spots": False},
        {"id": 3, "taken_at": "2026-11-09T08:00:00Z", "damage_fraction": 0.24, "new_spots": True},
    ]
    assert determine_status(worsening) == "worsening"

    # Needs 3 consecutive check-ins below threshold AND no new spots
    only_two_low = [
        {"id": 1, "taken_at": "2026-11-01T08:00:00Z", "damage_fraction": 0.20, "new_spots": False},
        {"id": 2, "taken_at": "2026-11-05T08:00:00Z", "damage_fraction": 0.01, "new_spots": False},
        {"id": 3, "taken_at": "2026-11-09T08:00:00Z", "damage_fraction": 0.01, "new_spots": False},
    ]
    assert determine_status(only_two_low) == "improving"

    three_low_with_new_spots = [
        {"id": 1, "taken_at": "2026-11-01T08:00:00Z", "damage_fraction": 0.20, "new_spots": False},
        {"id": 2, "taken_at": "2026-11-05T08:00:00Z", "damage_fraction": 0.01, "new_spots": False},
        {"id": 3, "taken_at": "2026-11-09T08:00:00Z", "damage_fraction": 0.01, "new_spots": False},
        {"id": 4, "taken_at": "2026-11-13T08:00:00Z", "damage_fraction": 0.01, "new_spots": True},
    ]
    assert determine_status(three_low_with_new_spots) != "recovered"

    # AI available reading high severity blocks recovery even with low fraction
    ai_blocks_recovery = [
        {
            "id": 1,
            "taken_at": "2026-11-01T08:00:00Z",
            "damage_fraction": 0.01,
            "new_spots": False,
            "ai_status": "available",
            "predicted_problem": "black_spot",
            "severity": "medium",
        },
        {
            "id": 2,
            "taken_at": "2026-11-05T08:00:00Z",
            "damage_fraction": 0.01,
            "new_spots": False,
            "ai_status": "available",
            "predicted_problem": "healthy",
            "severity": "low",
        },
        {
            "id": 3,
            "taken_at": "2026-11-09T08:00:00Z",
            "damage_fraction": 0.01,
            "new_spots": False,
            "ai_status": "available",
            "predicted_problem": "healthy",
            "severity": "low",
        },
    ]
    assert determine_status(ai_blocks_recovery) != "recovered"

    recovered = [
        {
            "id": 1,
            "taken_at": "2026-11-01T08:00:00Z",
            "damage_fraction": 0.25,
            "new_spots": True,
            "ai_status": "unavailable",
        },
        {
            "id": 2,
            "taken_at": "2026-11-05T08:00:00Z",
            "damage_fraction": 0.015,
            "new_spots": False,
            "ai_status": "available",
            "predicted_problem": "black_spot",
            "severity": "low",
        },
        {
            "id": 3,
            "taken_at": "2026-11-09T08:00:00Z",
            "damage_fraction": 0.010,
            "new_spots": False,
            "ai_status": "available",
            "predicted_problem": "healthy",
            "severity": "low",
        },
        {
            "id": 4,
            "taken_at": "2026-11-13T08:00:00Z",
            "damage_fraction": 0.005,
            "new_spots": False,
            "ai_status": "unavailable",
        },
    ]
    assert determine_status(recovered) == "recovered"
    # Configurable threshold test: stricter 0.004 threshold should prevent recovered
    assert determine_status(recovered, recovery_threshold=0.004) != "recovered"


def test_reliability_flags_lighting_shift_near_zero_and_ai_unavailable():
    normal_leaf = Image.new("RGB", (128, 128), (35, 130, 45))
    bright_leaf = Image.new("RGB", (128, 128), (190, 225, 180))
    stats_normal = compute_photo_stats(normal_leaf)
    stats_bright = compute_photo_stats(bright_leaf)

    differs, reasons = assess_photo_comparability(stats_normal, stats_bright)
    assert differs is True
    assert "brightness_difference" in reasons

    rel, rel_reasons = assess_reliability(
        [
            {"taken_at": "2026-11-01T08:00:00Z", "ai_status": "available", "photo_stats": stats_normal},
            {"taken_at": "2026-11-05T08:00:00Z", "ai_status": "available", "photo_stats": stats_bright},
        ],
        baseline_fraction=0.25,
    )
    assert rel == "low"
    assert "brightness_difference" in rel_reasons

    rel_ok, _ = assess_reliability(
        [
            {"taken_at": "2026-11-01T08:00:00Z", "ai_status": "available", "photo_stats": stats_normal},
            {"taken_at": "2026-11-05T08:00:00Z", "ai_status": "available", "photo_stats": stats_normal},
        ],
        baseline_fraction=0.25,
    )
    assert rel_ok == "moderate"

    progress = evaluate_case_progress(
        [
            {
                "id": 1,
                "taken_at": "2026-11-01T08:00:00Z",
                "damage_fraction": 0.25,
                "ai_status": "unavailable",
                "new_spots": True,
                "photo_stats": stats_normal,
            }
        ],
        problem="black_spot",
    )
    assert progress["reliability"] == "low"
    assert "ai_model_unavailable" in progress["reliability_reasons"]
    assert "prototype visual estimate" in progress["notice"].lower()


def test_advice_covers_six_problems_in_en_and_rw_without_pesticide_doses():
    expected_problems = {
        "spider_mite",
        "thrips",
        "powdery_mildew",
        "downy_mildew",
        "grey_mould",
        "black_spot",
    }
    assert expected_problems.issubset(RECOVERY_ADVICE.keys())
    for problem in expected_problems:
        advice = get_recovery_advice(problem)
        assert advice["review_status"] == "TODO-agronomist-review"
        assert len(advice["en"]["steps"]) >= 5
        assert len(advice["rw"]["steps"]) >= 5
        assert "agronomist" in advice["en"]["agronomist_referral"].lower()
        assert "TODO-agronomist-review" in advice["rw"]["agronomist_referral"]
        assert len(advice["en"]["signs_of_recovery"]) >= 2


# --- API & database migration tests ---


def test_database_migration_safe_on_existing_reports_db(tmp_path):
    db_path = tmp_path / "legacy.sqlite"
    with sqlite3.connect(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                input_channel TEXT NOT NULL,
                image_path TEXT,
                ai_status TEXT NOT NULL,
                predicted_problem TEXT,
                reported_problem TEXT,
                severity TEXT NOT NULL,
                confidence REAL,
                latitude REAL,
                longitude REAL,
                area TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                weather_status TEXT NOT NULL,
                temperature REAL,
                humidity REAL,
                weather_timestamp TEXT,
                risk_level TEXT NOT NULL,
                risk_score INTEGER NOT NULL,
                risk_reasons TEXT NOT NULL,
                alert_generated INTEGER NOT NULL DEFAULT 0,
                is_sample INTEGER NOT NULL DEFAULT 0
            );
            INSERT INTO reports (
                input_channel, ai_status, severity, area, timestamp,
                weather_status, risk_level, risk_score, risk_reasons
            ) VALUES (
                'USSD', 'not_applicable', 'low', 'Gishari Flower Park',
                '2026-11-01T08:00:00Z', 'unavailable', 'LOW', 0, '[]'
            );
            """
        )
    db = Database(db_path)
    db.initialize()
    assert len(db.list_reports()) == 1
    assert db.list_cases_for_summary() == []


def test_case_lifecycle_ai_unavailable_checkins_privacy_and_delete(tmp_path):
    client = build_client(tmp_path)

    img_day1 = _make_synthetic_leaf_bytes(spot_box=(10, 10, 140, 140))
    img_day5 = _make_synthetic_leaf_bytes(spot_box=(10, 10, 90, 90))
    img_day10 = _make_synthetic_leaf_bytes(spot_box=(10, 10, 45, 45))
    img_day15 = _make_synthetic_leaf_bytes(spot_box=None)

    create_resp = client.post(
        "/api/cases",
        files={"image": ("day1.jpg", img_day1, "image/jpeg")},
        data={
            "problem": "black_spot",
            "area": "Gishari Flower Park",
            "new_spots": "true",
            "infected_parts_removed": "false",
            "actions_taken": '["pruned_infected_parts","adjusted_watering"]',
            "note": "Lower leaves spotted",
            "taken_at": "2026-11-01T08:00:00Z",
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    code = created["case_code"]
    secret = created["secret"]
    assert code.startswith("FG-")
    assert len(secret) >= 16
    assert created["problem"] == "black_spot"
    assert created["area"] == "Gishari Flower Park"
    assert created["status"] == "active"
    assert created["baseline_damage_fraction"] > 0.10
    assert created["reliability"] == "low"
    assert created["checkins"][0]["ai_status"] == "unavailable"
    assert created["checkins"][0]["confidence"] is None
    assert "latitude" not in created
    assert "longitude" not in created
    assert "secret_hash" not in created

    # Initial case photo created 1 area report so community map/risk still works
    reports_after_create = client.get("/api/reports").json()
    assert len(reports_after_create) == 1

    # Check-in #2: smaller lesion -> improving, and MUST NOT inflate area report count
    ci2 = client.post(
        f"/api/cases/{code}/checkins",
        files={"image": ("day5.jpg", img_day5, "image/jpeg")},
        data={
            "new_spots": "false",
            "infected_parts_removed": "true",
            "actions_taken": '["cleaned_tools"]',
            "taken_at": "2026-11-05T08:00:00Z",
        },
        headers={"X-Case-Secret": secret},
    )
    assert ci2.status_code == 201
    data2 = ci2.json()
    assert data2["status"] == "improving"
    assert data2["healing_percent"] > 30.0
    assert data2["report_created"] is False
    assert len(client.get("/api/reports").json()) == 1

    # Check-in #3 and #4 and #5 all below 0.02 threshold -> recovered
    img_clean = _make_synthetic_leaf_bytes(spot_box=None)
    for day in ("2026-11-09T08:00:00Z", "2026-11-13T08:00:00Z", "2026-11-17T08:00:00Z"):
        resp = client.post(
            f"/api/cases/{code}/checkins",
            files={"image": ("clean.jpg", img_clean, "image/jpeg")},
            data={"new_spots": "false", "taken_at": day},
            headers={"X-Case-Secret": secret},
        )
        assert resp.status_code == 201

    fetched = client.get(f"/api/cases/{code}").json()
    assert fetched["status"] == "recovered"
    assert fetched["healing_percent"] == pytest.approx(100.0)
    assert len(fetched["checkins"]) == 5
    assert fetched["next_check_due"] is None

    # Admin summary returns anonymous aggregates only
    summary = client.get("/api/admin/recovery-summary").json()
    assert summary["total_cases"] == 1
    assert summary["active_cases"] == 0
    assert summary["status_counts"]["recovered"] == 1
    assert summary["status_percentages"]["recovered"] == 100.0
    assert summary["median_days_to_recovered"] == pytest.approx(16.0)
    assert summary["counts_by_problem"] == {"black_spot": 1}
    assert summary["counts_by_zone"] == {"Gishari Flower Park": 1}
    assert code not in str(summary)
    assert secret not in str(summary)

    # Owner secret enforcement on DELETE
    assert client.delete(f"/api/cases/{code}").status_code == 401
    assert client.delete(f"/api/cases/{code}", headers={"X-Case-Secret": "wrong"}).status_code == 403

    upload_files_before = list((tmp_path / "uploads").iterdir())
    assert len(upload_files_before) == 5

    delete_resp = client.delete(f"/api/cases/{code}", headers={"X-Case-Secret": secret})
    assert delete_resp.status_code == 200
    assert delete_resp.json() == {"deleted": True, "case_code": code}
    assert client.get(f"/api/cases/{code}").status_code == 404
    assert list((tmp_path / "uploads").iterdir()) == []


def test_case_uses_predictor_visible_damage_fraction_and_reports_problem_change(tmp_path):
    calls = []

    def fake_predictor(_path):
        calls.append(_path)
        if len(calls) == 1:
            return {
                "problem": "spider_mite",
                "severity": "medium",
                "confidence": 0.91,
                "visible_damage_fraction": 0.18,
            }
        return {
            "problem": "powdery_mildew",
            "severity": "medium",
            "confidence": 0.88,
            "visible_damage_fraction": 0.14,
        }

    client = build_client(tmp_path, predictor=fake_predictor, ai_enabled=True)
    img = _make_synthetic_leaf_bytes(spot_box=(10, 10, 80, 80))

    create_resp = client.post(
        "/api/cases",
        files={"image": ("day1.jpg", img, "image/jpeg")},
        data={"area": "Gishari Flower Park"},
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    assert created["problem"] == "spider_mite"
    assert created["baseline_damage_fraction"] == pytest.approx(0.18)
    assert created["checkins"][0]["confidence"] == pytest.approx(0.91)
    assert len(calls) == 1
    assert len(client.get("/api/reports").json()) == 1

    # Check-in detects a DIFFERENT problem -> creates a new area report
    checkin_resp = client.post(
        f"/api/cases/{created['case_code']}/checkins",
        files={"image": ("day4.jpg", img, "image/jpeg")},
        data={"new_spots": "true"},
    )
    assert checkin_resp.status_code == 201
    checkin_data = checkin_resp.json()
    assert checkin_data["problem_change_detected"] is True
    assert checkin_data["report_created"] is True
    assert checkin_data["current_damage_fraction"] == pytest.approx(0.14)
    assert len(client.get("/api/reports").json()) == 2


def test_case_validates_image_type_signature_and_size(tmp_path):
    client = build_client(tmp_path, max_image_size_bytes=50)
    bad_mime = client.post(
        "/api/cases",
        files={"image": ("rose.gif", b"GIF89a", "image/gif")},
        data={"problem": "black_spot"},
    )
    assert bad_mime.status_code == 415

    bad_sig = client.post(
        "/api/cases",
        files={"image": ("rose.jpg", b"notjpeg", "image/jpeg")},
        data={"problem": "black_spot"},
    )
    assert bad_sig.status_code == 400

    too_big = client.post(
        "/api/cases",
        files={"image": ("rose.jpg", b"\xff\xd8\xff" + b"x" * 60, "image/jpeg")},
        data={"problem": "black_spot"},
    )
    assert too_big.status_code == 413
