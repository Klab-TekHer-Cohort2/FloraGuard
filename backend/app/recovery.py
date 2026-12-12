"""Pure healing-progress evaluation and photo-comparability helpers for Recovery Tracker."""

from datetime import datetime, timedelta, timezone
from typing import Any

from PIL import Image, ImageStat

from .monitoring import evaluate_monitoring, map_monitoring_status
from .recovery_advice import DEFAULT_RECHECK_DAYS, get_recovery_advice

CASE_PROBLEM_CLASSES = (
    "healthy",
    "spider_mite",
    "thrips",
    "powdery_mildew",
    "downy_mildew",
    "grey_mould",
    "black_spot",
)

CASE_STATUSES = (
    "active",
    "improving",
    "stalled",
    "worsening",
    "recovered",
    "closed",
)

DEFAULT_RECOVERY_THRESHOLD = 0.02
DEFAULT_MIN_BASELINE = 0.01
TREND_EPSILON = 0.015
BRIGHTNESS_DIFF_THRESHOLD = 45.0
COLOR_SHIFT_THRESHOLD = 32.0

PROTOTYPE_RECOVERY_NOTICE = (
    "Prototype visual estimate only — not an expert diagnosis. "
    "Lighting, camera angle, and persistent leaf scars can affect measurements."
)


def clamp(value: float, minimum: float = 0.0, maximum: float = 100.0) -> float:
    """Clamp numeric value into [minimum, maximum]."""
    return max(minimum, min(maximum, value))


def compute_photo_stats(image: Image.Image) -> dict[str, float]:
    """Compute lightweight brightness and RGB channel means for comparability checks."""
    rgb = image.convert("RGB").resize((128, 128))
    stat = ImageStat.Stat(rgb)
    r_mean, g_mean, b_mean = (float(v) for v in stat.mean[:3])
    brightness = 0.299 * r_mean + 0.587 * g_mean + 0.114 * b_mean
    return {
        "brightness": round(brightness, 2),
        "r_mean": round(r_mean, 2),
        "g_mean": round(g_mean, 2),
        "b_mean": round(b_mean, 2),
    }


def assess_photo_comparability(
    baseline_stats: dict[str, Any] | None,
    current_stats: dict[str, Any] | None,
) -> tuple[bool, list[str]]:
    """Detect strong brightness or colour-balance shifts between two photos."""
    if not baseline_stats or not current_stats:
        return False, []
    try:
        b1 = float(baseline_stats["brightness"])
        b2 = float(current_stats["brightness"])
        r1, g1, bl1 = (
            float(baseline_stats["r_mean"]),
            float(baseline_stats["g_mean"]),
            float(baseline_stats["b_mean"]),
        )
        r2, g2, bl2 = (
            float(current_stats["r_mean"]),
            float(current_stats["g_mean"]),
            float(current_stats["b_mean"]),
        )
    except (KeyError, TypeError, ValueError):
        return False, []

    reasons: list[str] = []
    if abs(b1 - b2) > BRIGHTNESS_DIFF_THRESHOLD:
        reasons.append("brightness_difference")

    # Compare relative channel balance (subtract each image's mean brightness)
    mean1 = (r1 + g1 + bl1) / 3.0
    mean2 = (r2 + g2 + bl2) / 3.0
    channel_shift = max(
        abs((r1 - mean1) - (r2 - mean2)),
        abs((g1 - mean1) - (g2 - mean2)),
        abs((bl1 - mean1) - (bl2 - mean2)),
    )
    if channel_shift > COLOR_SHIFT_THRESHOLD:
        reasons.append("colour_balance_difference")

    return bool(reasons), reasons


def calculate_healing_percent(
    baseline_fraction: float,
    current_fraction: float,
    min_baseline: float = DEFAULT_MIN_BASELINE,
) -> dict[str, Any]:
    """Calculate clamped healing percentage since baseline, or flag near-zero baseline."""
    baseline = max(0.0, float(baseline_fraction))
    current = max(0.0, float(current_fraction))
    if baseline < min_baseline:
        return {
            "measurable": False,
            "healing_percent": None,
            "message": "Not enough damage to measure",
            "damage_change_fraction": round(current - baseline, 4),
        }

    raw_percent = ((baseline - current) / baseline) * 100.0
    clamped_percent = round(clamp(raw_percent, 0.0, 100.0), 1)
    return {
        "measurable": True,
        "healing_percent": clamped_percent,
        "message": f"Visible damage reduced by {clamped_percent:g}% since first photo",
        "damage_change_fraction": round(current - baseline, 4),
    }


def _checkin_meets_recovery_criteria(
    checkin: dict[str, Any],
    recovery_threshold: float,
) -> bool:
    damage_fraction = float(checkin.get("damage_fraction", 1.0))
    if damage_fraction >= recovery_threshold:
        return False
    if bool(checkin.get("new_spots", False)):
        return False
    if checkin.get("ai_status") == "available":
        predicted = str(checkin.get("predicted_problem") or "").strip().lower()
        severity = str(checkin.get("severity") or "").strip().lower()
        if predicted != "healthy" and severity != "low":
            return False
    return True


def _sorted_checkins(checkins: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        checkins,
        key=lambda item: (str(item.get("taken_at", "")), int(item.get("id", 0))),
    )


def determine_status(
    checkins: list[dict[str, Any]],
    recovery_threshold: float = DEFAULT_RECOVERY_THRESHOLD,
    current_status: str | None = None,
) -> str:
    """Determine case status from chronological check-ins."""
    if current_status == "closed":
        return "closed"

    ordered = _sorted_checkins(checkins)
    if not ordered:
        return "active"

    if len(ordered) >= 3:
        last_three = ordered[-3:]
        if all(
            _checkin_meets_recovery_criteria(item, recovery_threshold)
            for item in last_three
        ):
            return "recovered"

    if len(ordered) < 2:
        return "active"

    recent = ordered[-3:]
    first_f = float(recent[0].get("damage_fraction", 0.0))
    prev_f = float(recent[-2].get("damage_fraction", 0.0))
    last_f = float(recent[-1].get("damage_fraction", 0.0))
    delta = last_f - first_f
    step_delta = last_f - prev_f
    latest_new_spots = bool(recent[-1].get("new_spots", False))

    if delta >= TREND_EPSILON:
        return "worsening"
    if latest_new_spots and delta > -TREND_EPSILON:
        return "worsening"
    if latest_new_spots and step_delta >= 0:
        return "worsening"
    if delta <= -TREND_EPSILON and not latest_new_spots and step_delta <= TREND_EPSILON:
        return "improving"
    return "stalled"


def assess_reliability(
    checkins: list[dict[str, Any]],
    baseline_fraction: float,
    min_baseline: float = DEFAULT_MIN_BASELINE,
) -> tuple[str, list[str]]:
    """Assess reliability of the healing estimate ('low' or 'moderate')."""
    ordered = _sorted_checkins(checkins)
    reasons: list[str] = []

    if float(baseline_fraction) < min_baseline:
        reasons.append("near_zero_baseline")

    if not ordered or any(item.get("ai_status") != "available" for item in ordered):
        reasons.append("ai_model_unavailable")

    if len(ordered) >= 2:
        _, photo_reasons = assess_photo_comparability(
            ordered[0].get("photo_stats"),
            ordered[-1].get("photo_stats"),
        )
        reasons.extend(photo_reasons)

    if reasons:
        return "low", reasons
    return "moderate", []


def compute_next_check_due(
    latest_taken_at: str,
    days: int = DEFAULT_RECHECK_DAYS,
) -> str:
    """Return ISO-8601 UTC date/timestamp when the next check-in is recommended."""
    parsed = datetime.fromisoformat(latest_taken_at.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    due = parsed.astimezone(timezone.utc) + timedelta(days=days)
    return due.isoformat()


def evaluate_case_progress(
    checkins: list[dict[str, Any]],
    problem: str,
    recovery_threshold: float = DEFAULT_RECOVERY_THRESHOLD,
    min_baseline: float = DEFAULT_MIN_BASELINE,
    current_status: str | None = None,
) -> dict[str, Any]:
    """Compute complete healing metrics, status, reliability, and advice for a case."""
    ordered = _sorted_checkins(checkins)
    advice = get_recovery_advice(problem)
    monitoring = evaluate_monitoring(checkins, problem)

    if not ordered:
        return {
            "status": current_status or "active",
            "baseline_damage_fraction": 0.0,
            "current_damage_fraction": 0.0,
            "measurable": False,
            "healing_percent": None,
            "healing_message": "Not enough damage to measure",
            "damage_change_fraction": 0.0,
            "reliability": "low",
            "reliability_reasons": ["no_checkins"],
            "notice": PROTOTYPE_RECOVERY_NOTICE,
            "next_check_due": None,
            "advice": advice,
            "recovery_threshold": recovery_threshold,
            "change_direction": monitoring["change_direction"],
            "change_summary": monitoring["change_summary"],
            "possibly_resolved": monitoring["possibly_resolved"],
            "expert_review_requested": monitoring["expert_review_requested"],
        }

    baseline_fraction = float(ordered[0]["damage_fraction"])
    current_fraction = float(ordered[-1]["damage_fraction"])
    healing = calculate_healing_percent(
        baseline_fraction, current_fraction, min_baseline=min_baseline
    )
    status = determine_status(
        ordered,
        recovery_threshold=recovery_threshold,
        current_status=current_status,
    )
    status = map_monitoring_status(status, monitoring["change_direction"])
    reliability, reliability_reasons = assess_reliability(
        ordered, baseline_fraction, min_baseline=min_baseline
    )
    next_check_due = (
        None
        if status in {"recovered", "closed"}
        else compute_next_check_due(ordered[-1]["taken_at"], advice["recommended_recheck_days"])
    )

    return {
        "status": status,
        "baseline_damage_fraction": round(baseline_fraction, 4),
        "current_damage_fraction": round(current_fraction, 4),
        "measurable": healing["measurable"],
        "healing_percent": healing["healing_percent"],
        "healing_message": healing["message"],
        "damage_change_fraction": healing["damage_change_fraction"],
        "reliability": reliability,
        "reliability_reasons": reliability_reasons,
        "notice": PROTOTYPE_RECOVERY_NOTICE,
        "next_check_due": next_check_due,
        "advice": advice,
        "recovery_threshold": recovery_threshold,
        "change_direction": monitoring["change_direction"],
        "change_summary": monitoring["change_summary"],
        "possibly_resolved": monitoring["possibly_resolved"],
        "expert_review_requested": monitoring["expert_review_requested"],
    }
