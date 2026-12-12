"""Unit tests for monitoring direction/streak logic ported from commit 4c65a1f.

These tests use synthetic check-in dictionaries only; no model or dataset files
are involved, and nothing here claims model accuracy.
"""

from app.monitoring import (
    compare_assessments,
    evaluate_monitoring,
    map_monitoring_status,
)
from app.recovery import evaluate_case_progress


def _point(ai="available", problem="black_spot", severity="medium"):
    return {"ai_status": ai, "problem": problem, "severity": severity}


def _checkin(
    *,
    idx=1,
    taken_at="2026-12-01T10:00:00Z",
    ai="available",
    predicted="black_spot",
    severity="medium",
    damage=0.20,
):
    return {
        "id": idx,
        "taken_at": taken_at,
        "ai_status": ai,
        "predicted_problem": predicted if ai == "available" else None,
        "confidence": 0.9 if ai == "available" else None,
        "damage_fraction": damage,
        "severity": severity,
        "photo_stats": {"brightness": 120.0, "r_mean": 90.0, "g_mean": 110.0, "b_mean": 80.0},
    }


def test_unknown_when_either_assessment_has_no_model():
    direction, _ = compare_assessments(_point(ai="unavailable"), _point())
    assert direction == "UNKNOWN"
    direction, _ = compare_assessments(_point(), _point(ai="unavailable"))
    assert direction == "UNKNOWN"


def test_unknown_for_low_confidence_latest_prediction():
    direction, _ = compare_assessments(_point(), _point(problem="uncertain"))
    assert direction == "UNKNOWN"


def test_worsening_on_severity_increase():
    direction, _ = compare_assessments(_point(severity="low"), _point(severity="high"))
    assert direction == "WORSENING"


def test_improving_on_severity_decrease():
    direction, _ = compare_assessments(_point(severity="high"), _point(severity="low"))
    assert direction == "IMPROVING"


def test_worsening_when_healthy_turns_diseased():
    direction, _ = compare_assessments(_point(problem="healthy"), _point())
    assert direction == "WORSENING"


def test_improving_when_disease_turns_healthy():
    direction, _ = compare_assessments(_point(), _point(problem="healthy"))
    assert direction == "IMPROVING"


def test_unknown_when_a_different_problem_is_detected():
    direction, _ = compare_assessments(_point(problem="black_spot"), _point(problem="thrips"))
    assert direction == "UNKNOWN"


def test_stable_when_problem_and_severity_unchanged():
    direction, _ = compare_assessments(_point(), _point())
    assert direction == "STABLE"


def test_single_checkin_has_no_direction_and_no_flags():
    result = evaluate_monitoring([_checkin(idx=1)], "black_spot")
    assert result["change_direction"] is None
    assert result["possibly_resolved"] is False
    assert result["expert_review_requested"] is False


def test_two_consecutive_healthy_checkins_flag_possibly_resolved():
    checkins = [
        _checkin(idx=1, taken_at="2026-12-01T10:00:00Z", predicted="black_spot", damage=0.30),
        _checkin(idx=2, taken_at="2026-12-04T10:00:00Z", predicted="healthy", damage=0.01),
        _checkin(idx=3, taken_at="2026-12-07T10:00:00Z", predicted="healthy", damage=0.01),
    ]
    result = evaluate_monitoring(checkins, "black_spot")
    assert result["possibly_resolved"] is True
    assert result["healthy_streak"] == 2


def test_two_unassessable_checkins_request_expert_review():
    checkins = [
        _checkin(idx=1, taken_at="2026-12-01T10:00:00Z", ai="unavailable", predicted=None),
        _checkin(idx=2, taken_at="2026-12-04T10:00:00Z", ai="unavailable", predicted=None),
    ]
    result = evaluate_monitoring(checkins, "black_spot")
    assert result["expert_review_requested"] is True
    assert result["change_direction"] == "UNKNOWN"


def test_monitoring_status_mapping_never_confirms_recovery():
    assert map_monitoring_status("improving", "IMPROVING") == "improving"
    assert map_monitoring_status("active", "WORSENING") == "worsening"
    assert map_monitoring_status("recovered", "WORSENING") == "recovered"
    assert map_monitoring_status("closed", "IMPROVING") == "closed"
    assert map_monitoring_status("improving", "IMPROVING") != "recovered"


def test_progress_payload_carries_monitoring_fields():
    checkins = [
        _checkin(idx=1, taken_at="2026-12-01T10:00:00Z", severity="high", damage=0.40),
        _checkin(idx=2, taken_at="2026-12-04T10:00:00Z", severity="low", damage=0.10),
    ]
    progress = evaluate_case_progress(checkins, "black_spot", current_status="active")
    assert progress["change_direction"] == "IMPROVING"
    assert progress["change_summary"]
    assert progress["status"] == "improving"
    assert progress["possibly_resolved"] is False
    assert progress["expert_review_requested"] is False


def test_mysql_dsn_fails_fast_with_clear_error(tmp_path):
    import pytest

    from app.database import Database

    with pytest.raises(RuntimeError) as excinfo:
        Database(tmp_path / "floraguard.db", database_url="mysql+pymysql://u:p@h/db")
    assert "SQLAlchemy/MySQL data layer" in str(excinfo.value)


def test_sqlite_dsn_is_honoured(tmp_path):
    from app.database import Database

    database = Database(tmp_path / "ignored.db", database_url="sqlite:///:memory:")
    assert database.path == ":memory:"
