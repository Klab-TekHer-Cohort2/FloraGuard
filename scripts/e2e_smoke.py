"""Live end-to-end smoke flow against a locally running FloraGuard backend.

Run (backend already listening on http://127.0.0.1:8010):
    python scripts/e2e_smoke.py

Uses a real dataset source image. Asserts honest behaviour only:
- health reports service/database status and AI availability accurately
- image report is stored (AI-unavailable path stores uncertain, no confidence)
- recovery case + two check-ins persist and monitoring flags behave
  (unassessable streak -> expert review requested; UNKNOWN direction)
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import httpx

BASE = os.environ.get("FG_E2E_BASE", "http://127.0.0.1:8010")
ROOT = Path(__file__).resolve().parents[1]
IMAGE = next(iter(sorted((ROOT / "data" / "rose" / "source" / "black_spot").glob("*.jpg"))))
HEALTHY_IMAGE = next(iter(sorted((ROOT / "data" / "rose" / "source" / "healthy").glob("*.jpg"))))
EXPECT_AI = os.environ.get("FG_E2E_EXPECT_AI") == "1"

failures: list[str] = []


def check(condition: bool, message: str, detail: str = "") -> None:
    print(("PASS  " if condition else "FAIL  ") + message + (f"  [{detail}]" if detail else ""))
    if not condition:
        failures.append(message)


with httpx.Client(base_url=BASE, timeout=30) as client:
    health = client.get("/api/health").json()
    check(health.get("status") in {"healthy", "degraded"}, "health endpoint responds", json.dumps(health))
    check("ai_available" in health or "ai" in json.dumps(health).lower(), "health reports AI availability", json.dumps(health))

    with open(IMAGE, "rb") as handle:
        report_response = client.post(
            "/api/reports",
            data={
                "input_channel": "smartphone",
                "area": "Gishari Flower Park",
                "problem_type": "black_spot",
                "severity": "moderate",
            },
            files={"image": (IMAGE.name, handle, "image/jpeg")},
        )
    check(report_response.status_code in (200, 201), "photo report accepted", str(report_response.status_code))
    report_body = report_response.json()
    print("      report:", json.dumps(report_body)[:400])
    ai_status = str(report_body.get("ai_status") or report_body.get("ai", {}))
    if EXPECT_AI:
        check(report_body.get("ai_status") == "available",
              "AI-available report carries real model status", str(report_body.get("ai_status")))
        confidence = report_body.get("confidence")
        check(isinstance(confidence, (int, float)) and confidence > 0,
              "real confidence returned with the report", str(confidence))
        check(report_body.get("predicted_problem") in {
            "black_spot", "downy_mildew", "grey_mould", "healthy",
            "powdery_mildew", "spider_mite", "thrips"},
              "predicted problem is a real model class", str(report_body.get("predicted_problem")))
    else:
        check("unavailable" in ai_status or report_body.get("confidence") is None,
              "AI-unavailable report carries no fabricated confidence", ai_status[:80])

    with open(IMAGE, "rb") as handle:
        case_response = client.post(
            "/api/cases",
            data={"problem": "black_spot", "area": "Gishari Flower Park"},
            files={"image": (IMAGE.name, handle, "image/jpeg")},
        )
    check(case_response.status_code in (200, 201), "recovery case created", str(case_response.status_code))
    case = case_response.json()
    case_code = case.get("case_code")
    secret = case.get("secret")
    check(bool(case_code and secret), "case code and owner secret returned", str(case_code))
    print("      case status:", case.get("status"), "| change:", case.get("change_direction"))

    for index in range(2):
        with open(IMAGE, "rb") as handle:
            checkin_response = client.post(
                f"/api/cases/{case_code}/checkins",
                files={"image": (IMAGE.name, handle, "image/jpeg")},
                data={"new_spots": "false", "actions_taken": "monitored_only"},
            )
        check(checkin_response.status_code in (200, 201), f"check-in {index + 1} accepted", str(checkin_response.status_code))

    detail = client.get(f"/api/cases/{case_code}").json()
    check(detail.get("change_direction") in {"IMPROVING", "STABLE", "WORSENING", "UNKNOWN", None},
          "case detail exposes monitoring direction", str(detail.get("change_direction")))
    if EXPECT_AI:
        check(not detail.get("expert_review_requested"),
              "assessable check-ins do not request expert review",
              f"direction={detail.get('change_direction')}")
        check(not detail.get("possibly_resolved"),
              "same-class check-ins do not claim possible resolution")
    else:
        check(bool(detail.get("expert_review_requested")),
              "two unassessable check-ins request expert review",
              f"direction={detail.get('change_direction')} expert={detail.get('expert_review_requested')}")
    check(not detail.get("possibly_resolved"), "no possibly-resolved claim without healthy AI streaks")
    print("      monitoring payload:", json.dumps(
        {k: detail.get(k) for k in ("status", "change_direction", "change_summary",
                                    "possibly_resolved", "expert_review_requested", "healing_percent")}
    )[:600])

    summary = client.get("/api/admin/recovery-summary")
    check(summary.status_code == 200, "admin recovery summary available", str(summary.status_code))
    alerts = client.get("/api/alerts")
    check(alerts.status_code == 200, "alerts listing available", str(alerts.status_code))
    map_data = client.get("/api/map/reports")
    check(map_data.status_code == 200, "map aggregation available", str(map_data.status_code))

    if EXPECT_AI:
        with open(HEALTHY_IMAGE, "rb") as handle:
            healthy_case_response = client.post(
                "/api/cases",
                data={"problem": "healthy", "area": "Gishari Flower Park"},
                files={"image": (HEALTHY_IMAGE.name, handle, "image/jpeg")},
            )
        healthy_case = healthy_case_response.json()
        healthy_code = healthy_case.get("case_code")
        check(healthy_case_response.status_code in (200, 201) and bool(healthy_code),
              "healthy baseline recovery case created", str(healthy_case_response.status_code))
        for _ in range(2):
            with open(HEALTHY_IMAGE, "rb") as handle:
                client.post(
                    f"/api/cases/{healthy_code}/checkins",
                    files={"image": (HEALTHY_IMAGE.name, handle, "image/jpeg")},
                    data={"new_spots": "false", "actions_taken": "monitored_only"},
                )
        healthy_detail = client.get(f"/api/cases/{healthy_code}").json()
        check(bool(healthy_detail.get("possibly_resolved")),
              "two consecutive healthy AI check-ins flag possibly resolved",
              f"direction={healthy_detail.get('change_direction')} status={healthy_detail.get('status')}")
        check(healthy_detail.get("status") != "recovered",
              "possibly resolved is never reported as confirmed recovery",
              str(healthy_detail.get("status")))

print()
if failures:
    print(f"E2E SMOKE FAILED ({len(failures)} failures)")
    raise SystemExit(1)
print("E2E SMOKE PASSED")
