"""Descriptive monitoring helpers for the Recovery Tracker.

Adapted from the plant-health monitoring work preserved in commit 4c65a1f on
branch feature/plant-health-monitoring (repo FloraGuard_mon). That branch's
monitoring service and routes are NOT copied here; only the comparison and
streak logic is ported, reusing this repository's treatment_cases /
case_checkins architecture and existing /api/cases routes.

Design rules honoured here:
- No invented recovery percentages; direction of change only.
- Unavailable or low-confidence AI yields UNKNOWN.
- Two consecutive healthy check-ins flag POSSIBLY_RESOLVED (never a confirmed
  recovery).
- Two consecutive unassessable check-ins request expert review.
"""

from __future__ import annotations

from typing import Any

SEVERITY_RANK = {"low": 0, "medium": 1, "high": 2}

# Two consecutive healthy follow-ups (with a working model) before the case
# can be flagged POSSIBLY_RESOLVED. A single improved photo never resolves it.
HEALTHY_STREAK_FOR_POSSIBLY_RESOLVED = 2
# Two consecutive follow-ups the model could not assess before expert review
# is requested.
UNCERTAIN_STREAK_FOR_EXPERT_REVIEW = 2

IMMUTABLE_STATUSES = {"recovered", "closed"}


def _point(checkin: dict[str, Any], case_problem: str) -> dict[str, Any]:
    ai_status = str(checkin.get("ai_status") or "unavailable")
    predicted = checkin.get("predicted_problem")
    problem: str | None
    if ai_status == "available":
        problem = str(predicted).lower() if predicted else "uncertain"
    else:
        problem = None
    severity = str(checkin.get("severity") or "unknown").lower()
    return {"ai_status": ai_status, "problem": problem, "severity": severity}


def assessment_points(
    checkins: list[dict[str, Any]], case_problem: str
) -> list[dict[str, Any]]:
    """Ordered monitoring points, one per check-in (oldest first)."""
    ordered: list[dict[str, Any]] = []
    for item in sorted(checkins, key=lambda c: (str(c.get("taken_at") or ""), c.get("id") or 0)):
        ordered.append(_point(item, case_problem))
    return ordered


def compare_assessments(
    previous: dict[str, Any], latest: dict[str, Any]
) -> tuple[str, str]:
    """Compare two assessment points and return (direction, summary).

    Rules (no invented percentages):
    - If either point has no working model, the direction is UNKNOWN.
    - "uncertain" low-confidence predictions are UNKNOWN, not healthy.
    - healthy -> disease, or a severity increase, is WORSENING.
    - A severity decrease with the same problem is IMPROVING.
    - A different detected problem is UNKNOWN (photo may show another subject).
    - Otherwise STABLE.
    """
    if latest.get("ai_status") != "available" or previous.get("ai_status") != "available":
        return (
            "UNKNOWN",
            "The image could not be assessed with the current AI model; "
            "no change conclusion is drawn for this follow-up.",
        )

    previous_problem = (previous.get("problem") or "uncertain").lower()
    latest_problem = (latest.get("problem") or "uncertain").lower()

    if latest_problem == "uncertain":
        return (
            "UNKNOWN",
            "The model was not confident enough to identify a problem in the "
            "latest image; no change conclusion is drawn.",
        )

    previous_severity = SEVERITY_RANK.get(
        (previous.get("severity") or "unknown").lower()
    )
    latest_severity = SEVERITY_RANK.get((latest.get("severity") or "unknown").lower())

    if latest_problem == "healthy" and previous_problem not in {"healthy", "uncertain"}:
        return (
            "IMPROVING",
            "The model now classifies the subject as healthy where a problem "
            "was previously detected. Continue monitoring to confirm; this is "
            "not a confirmed recovery.",
        )

    if previous_problem == "healthy" and latest_problem != "healthy":
        return (
            "WORSENING",
            "A problem was detected where the subject previously appeared healthy.",
        )

    if previous_severity is not None and latest_severity is not None:
        if latest_severity > previous_severity:
            return (
                "WORSENING",
                "The visible problem appears more severe than in the previous assessment.",
            )
        if latest_severity < previous_severity:
            return (
                "IMPROVING",
                "The visible problem appears less severe than in the previous assessment.",
            )

    if previous_problem not in {"healthy", "uncertain"} and latest_problem != previous_problem:
        return (
            "UNKNOWN",
            "A different problem was detected than in the previous assessment. "
            "Verify that the photo shows the same plant or bouquet as the "
            "initial diagnosis.",
        )

    return (
        "STABLE",
        "The visible problem appears unchanged compared with the previous assessment.",
    )


def _tail_streak(points: list[dict[str, Any]], predicate) -> int:
    streak = 0
    for point in reversed(points):
        if not predicate(point):
            break
        streak += 1
    return streak


def evaluate_monitoring(
    checkins: list[dict[str, Any]], case_problem: str
) -> dict[str, Any]:
    """Derive monitoring outputs for a case from its check-ins."""
    points = assessment_points(checkins, case_problem)
    direction: str | None = None
    summary: str | None = None
    if len(points) >= 2:
        direction, summary = compare_assessments(points[-2], points[-1])

    healthy_streak = _tail_streak(
        points,
        lambda p: p["ai_status"] == "available" and p["problem"] == "healthy",
    )
    unassessable_streak = _tail_streak(
        points, lambda p: p["ai_status"] != "available"
    )
    possibly_resolved = healthy_streak >= HEALTHY_STREAK_FOR_POSSIBLY_RESOLVED
    expert_review_requested = unassessable_streak >= UNCERTAIN_STREAK_FOR_EXPERT_REVIEW
    return {
        "change_direction": direction,
        "change_summary": summary,
        "possibly_resolved": possibly_resolved,
        "expert_review_requested": expert_review_requested,
        "healthy_streak": healthy_streak,
        "unassessable_streak": unassessable_streak,
    }


def map_monitoring_status(current_status: str | None, direction: str | None) -> str:
    """Refine a case status using the latest monitoring direction.

    Recovered/closed statuses are never downgraded, and monitoring never
    promotes a case to recovered (POSSIBLY_RESOLVED stays 'improving').
    """
    status = current_status or "active"
    if status in IMMUTABLE_STATUSES or direction is None:
        return status
    if direction == "WORSENING":
        return "worsening"
    if direction == "IMPROVING":
        return "improving" if status in {"active", "stalled", "worsening"} else status
    return status
