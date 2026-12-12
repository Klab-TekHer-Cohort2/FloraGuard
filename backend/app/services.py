import hashlib
import hmac
import json
import logging
import secrets
import statistics
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps, UnidentifiedImageError

from .config import PROJECT_ROOT, Settings
from .database import Database
from .predictor import PredictionError, Predictor
from .recovery import (
    CASE_PROBLEM_CLASSES,
    CASE_STATUSES,
    PROTOTYPE_RECOVERY_NOTICE,
    compute_photo_stats,
    evaluate_case_progress,
)
from .recovery_advice import GENERAL_PRACTICES
from .risk_engine import RiskEngine
from .weather import OpenMeteoWeather

if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))
from severity import estimate_severity  # noqa: E402

logger = logging.getLogger("floraguard.reports")

OBSERVATION_PROBLEMS = {
    "healthy",
    "spider_mite",
    "thrips",
    "powdery_mildew",
    "downy_mildew",
    "grey_mould",
    "black_spot",
    "uncertain",
}
OBSERVATION_SEVERITIES = {"low", "medium", "high", "unknown"}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def timestamp_string(value: str | None) -> str:
    if value is None:
        return utc_now().isoformat()
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).isoformat()


class ReportService:
    def __init__(
        self,
        database: Database,
        settings: Settings,
        predictor: Predictor,
        weather: OpenMeteoWeather,
    ):
        self.database = database
        self.settings = settings
        self.predictor = predictor
        self.weather = weather
        self.risk_engine = RiskEngine(
            window_days=settings.risk_window_days,
            radius_km=settings.risk_radius_km,
            medium_threshold=settings.risk_medium_threshold,
            high_threshold=settings.risk_high_threshold,
        )

    def create_smartphone_report(
        self,
        image_path: Path,
        latitude: float | None,
        longitude: float | None,
        area: str | None,
        timestamp: str | None,
        prediction: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        if prediction is None:
            try:
                prediction = self.predictor.predict_image(image_path)
            except PredictionError:
                prediction = {
                    "problem": "uncertain",
                    "severity": "unknown",
                    "confidence": None,
                    "visible_damage_fraction": None,
                    "model_status": "unavailable",
                }
        return self._create(
            input_channel="SMARTPHONE",
            image_path=str(image_path),
            ai_status=prediction["model_status"],
            predicted_problem=prediction["problem"],
            reported_problem=None,
            severity=prediction["severity"],
            confidence=prediction["confidence"],
            latitude=latitude,
            longitude=longitude,
            area=area,
            timestamp=timestamp,
        )

    def create_observation(
        self,
        input_channel: str,
        problem: str,
        severity: str,
        area: str,
        latitude: float | None = None,
        longitude: float | None = None,
        timestamp: str | None = None,
    ) -> dict[str, Any]:
        problem = problem.strip().lower()
        severity = severity.strip().lower()
        if problem not in OBSERVATION_PROBLEMS:
            raise ValueError(f"Unsupported observed problem: {problem}.")
        if severity not in OBSERVATION_SEVERITIES:
            raise ValueError(f"Unsupported reported severity: {severity}.")
        self.validate_area(area)
        return self._create(
            input_channel=input_channel,
            image_path=None,
            ai_status="not_applicable",
            predicted_problem=None,
            reported_problem=problem,
            severity=severity,
            confidence=None,
            latitude=latitude,
            longitude=longitude,
            area=area,
            timestamp=timestamp,
        )

    def validate_area(self, area: str) -> None:
        if area not in self.settings.areas:
            raise ValueError("Area is not in the configured area list.")

    def _create(
        self,
        input_channel: str,
        image_path: str | None,
        ai_status: str,
        predicted_problem: str | None,
        reported_problem: str | None,
        severity: str,
        confidence: float | None,
        latitude: float | None,
        longitude: float | None,
        area: str | None,
        timestamp: str | None,
    ) -> dict[str, Any]:
        resolved_area = area or (
            "GPS-reported area"
            if latitude is not None and longitude is not None
            else self.settings.areas[0]
            if self.settings.areas
            else "Unspecified area"
        )
        if input_channel in {"USSD", "IVR"}:
            self.validate_area(resolved_area)
        recorded_at = timestamp_string(timestamp)
        current = {
            "input_channel": input_channel,
            "image_path": image_path,
            "ai_status": ai_status,
            "predicted_problem": predicted_problem,
            "reported_problem": reported_problem,
            "severity": severity,
            "confidence": confidence,
            "latitude": latitude,
            "longitude": longitude,
            "area": resolved_area,
            "timestamp": recorded_at,
            "is_sample": False,
        }

        weather_latitude, weather_longitude = latitude, longitude
        if weather_latitude is None or weather_longitude is None:
            configured_coords = self.settings.coordinates_for_area(resolved_area)
            if configured_coords:
                weather_latitude, weather_longitude = configured_coords
        try:
            weather_data = self.weather.current(weather_latitude, weather_longitude)
        except Exception:
            logger.exception("Weather lookup failed; report processing will continue without weather.")
            weather_data = {
                "status": "unavailable",
                "temperature": None,
                "humidity": None,
                "observed_at": None,
                "source": "Open-Meteo",
            }

        cutoff = (utc_now() - timedelta(days=self.settings.risk_window_days)).isoformat()
        recent = self.database.recent_reports(None, cutoff)
        risk = self.risk_engine.evaluate(current, [*recent, current], weather_data)
        problem = reported_problem or predicted_problem or "uncertain"
        alert = self._make_alert(current, problem, risk)
        try:
            return self.database.save_report(current, weather_data, risk, alert)
        except Exception:
            if image_path:
                try:
                    Path(image_path).unlink()
                except FileNotFoundError:
                    pass
                except OSError:
                    logger.exception("Unable to remove an unreferenced report image.")
            raise

    def area_risk(self, area: str, problem: str | None = None) -> dict[str, Any]:
        self.validate_area(area)
        cutoff = (utc_now() - timedelta(days=self.settings.risk_window_days)).isoformat()
        recent = self.database.recent_reports(area, cutoff)
        known_problems = [
            report.get("reported_problem") or report.get("predicted_problem")
            for report in recent
        ]
        known_problems = [
            value for value in known_problems if value and value not in {"healthy", "uncertain"}
        ]
        selected_problem = problem or (
            max(set(known_problems), key=known_problems.count)
            if known_problems
            else "uncertain"
        )
        current = {
            "input_channel": "AREA_SUMMARY",
            "area": area,
            "timestamp": utc_now().isoformat(),
            "reported_problem": selected_problem,
            "predicted_problem": None,
            "severity": "unknown",
        }
        coordinates = self.settings.coordinates_for_area(area)
        try:
            weather = (
                self.weather.current(*coordinates)
                if coordinates
                else {"status": "unavailable", "temperature": None, "humidity": None}
            )
        except Exception:
            logger.exception("Area risk weather lookup failed; continuing without weather.")
            weather = {"status": "unavailable", "temperature": None, "humidity": None}
        result = self.risk_engine.evaluate(current, recent, weather)
        return {
            **result,
            "area": area,
            "problem": selected_problem if selected_problem != "uncertain" else None,
            "report_count": len(recent),
            "weather_status": weather["status"],
            "temperature": weather.get("temperature"),
            "humidity": weather.get("humidity"),
            "weather_timestamp": weather.get("observed_at"),
            "last_report_at": recent[0]["timestamp"] if recent else None,
        }

    @staticmethod
    def _make_alert(
        report: dict[str, Any], problem: str, risk: dict[str, Any]
    ) -> dict[str, Any] | None:
        if risk["risk_level"] != "HIGH":
            return None
        reason = " ".join(risk["reasons"])
        return {
            "problem": problem,
            "risk_level": "HIGH",
            "area": report["area"],
            "reason": reason,
            "guidance": (
                f"{problem.replace('_', ' ').capitalize()} risk is high in {report['area']}. "
                "Inspect rose plants carefully and contact a local agronomist for serious cases."
            ),
            "created_at": utc_now().isoformat(),
            "delivery_channels": ["smartphone_api", "ussd", "ivr"],
            "delivery_status": "available",
        }


CASE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


class CaseNotFoundError(LookupError):
    pass


class CaseSecretMissingError(PermissionError):
    pass


class CaseSecretInvalidError(PermissionError):
    pass


def _hash_secret(secret: str, salt: bytes | None = None) -> str:
    salt_bytes = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", secret.encode("utf-8"), salt_bytes, 100_000)
    return f"{salt_bytes.hex()}${digest.hex()}"


def _verify_secret(secret: str, stored_hash: str) -> bool:
    try:
        salt_hex, digest_hex = stored_hash.split("$", 1)
        salt_bytes = bytes.fromhex(salt_hex)
    except ValueError:
        return False
    expected = _hash_secret(secret, salt=salt_bytes)
    return hmac.compare_digest(expected, stored_hash)


def _generate_case_code() -> str:
    token = "".join(secrets.choice(CASE_CODE_ALPHABET) for _ in range(6))
    return f"FG-{token}"


def _parse_actions(raw_actions: str | list[str] | None) -> list[str]:
    if raw_actions is None or raw_actions == "":
        return []
    if isinstance(raw_actions, str):
        stripped = raw_actions.strip()
        if not stripped:
            return []
        if stripped.startswith("["):
            try:
                parsed = json.loads(stripped)
            except json.JSONDecodeError as exc:
                raise ValueError("actions_taken must be a valid JSON list.") from exc
            if not isinstance(parsed, list):
                raise ValueError("actions_taken must be a JSON list.")
            items = [str(item).strip() for item in parsed if str(item).strip()]
        else:
            items = [part.strip() for part in stripped.split(",") if part.strip()]
    else:
        items = [str(item).strip() for item in raw_actions if str(item).strip()]

    deduped: list[str] = []
    for item in items:
        if item not in GENERAL_PRACTICES:
            raise ValueError(f"Unsupported practice action: {item}.")
        if item not in deduped:
            deduped.append(item)
    return deduped


def _load_pil_image(image_path: Path) -> Image.Image:
    try:
        with Image.open(image_path) as img:
            img.verify()
        with Image.open(image_path) as img:
            return ImageOps.exif_transpose(img).convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise ValueError("Uploaded file is not a valid image.") from exc


class RecoveryService:
    def __init__(
        self,
        database: Database,
        settings: Settings,
        predictor: Predictor,
        report_service: ReportService,
    ):
        self.database = database
        self.settings = settings
        self.predictor = predictor
        self.report_service = report_service

    def _run_prediction(self, image_path: Path) -> dict[str, Any]:
        try:
            return self.predictor.predict_image(image_path)
        except PredictionError:
            return {
                "problem": "uncertain",
                "severity": "unknown",
                "confidence": None,
                "visible_damage_fraction": None,
                "model_status": "unavailable",
            }

    @staticmethod
    def _measure_damage(
        pil_image: Image.Image,
        case_problem: str,
        prediction: dict[str, Any],
    ) -> tuple[float, str]:
        ai_available = prediction.get("model_status") == "available"
        predicted_problem = prediction.get("problem")
        ai_fraction = prediction.get("visible_damage_fraction")
        if (
            ai_available
            and predicted_problem != "uncertain"
            and ai_fraction is not None
        ):
            fraction = float(ai_fraction)
            severity = str(prediction.get("severity") or "unknown")
            if severity == "unknown":
                severity = (
                    "low" if fraction < 0.05 else "medium" if fraction < 0.20 else "high"
                )
            return round(fraction, 4), severity

        estimated = estimate_severity(pil_image, case_problem)
        return (
            float(estimated["visible_damage_fraction"]),
            str(estimated["severity"]),
        )

    def create_case(
        self,
        image_path: Path,
        problem: str | None = None,
        area: str | None = None,
        new_spots: bool = True,
        infected_parts_removed: bool = False,
        actions_taken: str | list[str] | None = None,
        note: str | None = None,
        taken_at: str | None = None,
    ) -> dict[str, Any]:
        pil_image = _load_pil_image(image_path)
        photo_stats = compute_photo_stats(pil_image)
        parsed_actions = _parse_actions(actions_taken)
        recorded_at = timestamp_string(taken_at)

        resolved_area = area.strip() if area else (
            self.settings.areas[0] if self.settings.areas else "Unspecified area"
        )
        if self.settings.areas:
            self.report_service.validate_area(resolved_area)

        prediction = self._run_prediction(image_path)
        predicted = prediction.get("problem")
        normalized_problem = problem.strip().lower() if problem else None

        if normalized_problem is not None:
            if normalized_problem not in CASE_PROBLEM_CLASSES:
                raise ValueError(
                    "Problem must be one of: " + ", ".join(CASE_PROBLEM_CLASSES)
                )
            resolved_problem = normalized_problem
        elif (
            prediction.get("model_status") == "available"
            and predicted in CASE_PROBLEM_CLASSES
        ):
            resolved_problem = str(predicted)
        else:
            raise ValueError(
                "Please select one of the 7 rose problem classes to start a recovery case."
            )

        damage_fraction, severity = self._measure_damage(
            pil_image, resolved_problem, prediction
        )

        # Internally create an area report (coarse zone only, no coordinates) so community alerts/map still work.
        initial_report = self.report_service.create_smartphone_report(
            image_path=image_path,
            latitude=None,
            longitude=None,
            area=resolved_area,
            timestamp=recorded_at,
            prediction=prediction,
        )

        secret = secrets.token_urlsafe(24)
        secret_hash = _hash_secret(secret)

        case_code = _generate_case_code()
        while self.database.get_case_by_code(case_code) is not None:
            case_code = _generate_case_code()

        initial_checkin = {
            "image_path": str(image_path),
            "taken_at": recorded_at,
            "ai_status": prediction["model_status"],
            "predicted_problem": prediction.get("problem"),
            "confidence": prediction.get("confidence"),
            "damage_fraction": damage_fraction,
            "severity": severity,
            "new_spots": bool(new_spots),
            "infected_parts_removed": bool(infected_parts_removed),
            "actions_taken": parsed_actions,
            "note": note.strip() if note else None,
            "photo_stats": photo_stats,
        }

        created = self.database.create_case(
            case_data={
                "case_code": case_code,
                "secret_hash": secret_hash,
                "problem": resolved_problem,
                "area": resolved_area,
                "started_at": recorded_at,
                "status": "active",
                "recovered_at": None,
                "is_sample": False,
            },
            initial_checkin=initial_checkin,
        )
        formatted = self._format_case(created)
        formatted["secret"] = secret
        formatted["initial_report_id"] = initial_report["id"]
        formatted["report_created"] = True
        return formatted

    def add_checkin(
        self,
        case_code: str,
        image_path: Path,
        new_spots: bool = False,
        infected_parts_removed: bool = False,
        actions_taken: str | list[str] | None = None,
        note: str | None = None,
        taken_at: str | None = None,
        secret: str | None = None,
    ) -> dict[str, Any]:
        case = self.database.get_case_by_code(case_code, include_secret_hash=True)
        if not case:
            raise CaseNotFoundError("Recovery case not found.")
        if secret is not None and not _verify_secret(secret, case["secret_hash"]):
            raise CaseSecretInvalidError("Invalid case owner secret.")

        pil_image = _load_pil_image(image_path)
        photo_stats = compute_photo_stats(pil_image)
        parsed_actions = _parse_actions(actions_taken)
        recorded_at = timestamp_string(taken_at)

        prediction = self._run_prediction(image_path)
        damage_fraction, severity = self._measure_damage(
            pil_image, case["problem"], prediction
        )

        # Do NOT create a new area report unless AI confidently detects a different disease/pest class.
        predicted = prediction.get("problem")
        problem_changed = (
            prediction.get("model_status") == "available"
            and predicted in CASE_PROBLEM_CLASSES
            and predicted != "healthy"
            and predicted != case["problem"]
        )
        report_created = False
        if problem_changed:
            self.report_service.create_smartphone_report(
                image_path=image_path,
                latitude=None,
                longitude=None,
                area=case["area"],
                timestamp=recorded_at,
                prediction=prediction,
            )
            report_created = True

        updated = self.database.add_case_checkin(
            case_id=case["id"],
            case_code=case_code,
            checkin={
                "image_path": str(image_path),
                "taken_at": recorded_at,
                "ai_status": prediction["model_status"],
                "predicted_problem": prediction.get("problem"),
                "confidence": prediction.get("confidence"),
                "damage_fraction": damage_fraction,
                "severity": severity,
                "new_spots": bool(new_spots),
                "infected_parts_removed": bool(infected_parts_removed),
                "actions_taken": parsed_actions,
                "note": note.strip() if note else None,
                "photo_stats": photo_stats,
            },
        )
        progress = evaluate_case_progress(
            updated["checkins"],
            updated["problem"],
            recovery_threshold=self.settings.recovery_damage_threshold,
            current_status=updated["status"],
        )
        new_status = progress["status"]
        recovered_at = updated.get("recovered_at")
        if new_status == "recovered" and not recovered_at:
            recovered_at = recorded_at
        elif new_status != "recovered":
            recovered_at = None
        if new_status != updated["status"] or recovered_at != updated.get("recovered_at"):
            self.database.update_case_status(
                updated["id"], new_status, recovered_at=recovered_at
            )
            updated["status"] = new_status
            updated["recovered_at"] = recovered_at

        formatted = self._format_case(updated, progress=progress)
        formatted["report_created"] = report_created
        formatted["problem_change_detected"] = problem_changed
        return formatted

    def get_case(self, case_code: str) -> dict[str, Any]:
        case = self.database.get_case_by_code(case_code)
        if not case:
            raise CaseNotFoundError("Recovery case not found.")
        return self._format_case(case)

    def delete_case(self, case_code: str, secret: str | None) -> dict[str, Any]:
        case = self.database.get_case_by_code(case_code, include_secret_hash=True)
        if not case:
            raise CaseNotFoundError("Recovery case not found.")
        if not secret:
            raise CaseSecretMissingError("Case owner secret is required.")
        if not _verify_secret(secret, case["secret_hash"]):
            raise CaseSecretInvalidError("Invalid case owner secret.")

        image_paths = self.database.delete_case_by_code(case_code)
        for path_str in image_paths:
            try:
                Path(path_str).unlink(missing_ok=True)
            except OSError:
                logger.warning("Could not delete case check-in image %s", path_str)
        return {"deleted": True, "case_code": case_code}

    def get_summary(self) -> dict[str, Any]:
        cases = self.database.list_cases_for_summary()
        total = len(cases)
        status_counts = {status_name: 0 for status_name in CASE_STATUSES}
        counts_by_problem: dict[str, int] = {}
        counts_by_zone: dict[str, int] = {}
        recovery_durations: list[float] = []

        for item in cases:
            st = item["status"]
            status_counts[st] = status_counts.get(st, 0) + 1
            prob = item["problem"]
            counts_by_problem[prob] = counts_by_problem.get(prob, 0) + 1
            zone = item["area"]
            counts_by_zone[zone] = counts_by_zone.get(zone, 0) + 1
            if st == "recovered" and item.get("recovered_at"):
                try:
                    started_dt = datetime.fromisoformat(
                        item["started_at"].replace("Z", "+00:00")
                    )
                    recovered_dt = datetime.fromisoformat(
                        item["recovered_at"].replace("Z", "+00:00")
                    )
                    days = max(0.0, (recovered_dt - started_dt).total_seconds() / 86400.0)
                    recovery_durations.append(days)
                except ValueError:
                    pass

        active_cases = sum(
            status_counts[st]
            for st in ("active", "improving", "stalled", "worsening")
        )
        pct_keys = ("improving", "stalled", "worsening", "recovered")
        status_percentages = {
            key: round((status_counts[key] / total) * 100.0, 1) if total else 0.0
            for key in pct_keys
        }
        median_days = (
            round(statistics.median(recovery_durations), 1)
            if recovery_durations
            else None
        )
        return {
            "total_cases": total,
            "active_cases": active_cases,
            "status_counts": status_counts,
            "status_percentages": status_percentages,
            "median_days_to_recovered": median_days,
            "counts_by_problem": counts_by_problem,
            "counts_by_zone": counts_by_zone,
            "contains_sample_data": any(item["is_sample"] for item in cases),
            "prototype_notice": PROTOTYPE_RECOVERY_NOTICE,
        }

    def _format_case(
        self,
        case: dict[str, Any],
        progress: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        computed = progress or evaluate_case_progress(
            case["checkins"],
            case["problem"],
            recovery_threshold=self.settings.recovery_damage_threshold,
            current_status=case["status"],
        )
        sanitized_checkins = [
            {
                "id": item["id"],
                "image_url": item["image_url"],
                "taken_at": item["taken_at"],
                "ai_status": item["ai_status"],
                "predicted_problem": item["predicted_problem"],
                "confidence": item["confidence"],
                "damage_fraction": item["damage_fraction"],
                "severity": item["severity"],
                "new_spots": item["new_spots"],
                "infected_parts_removed": item["infected_parts_removed"],
                "actions_taken": item["actions_taken"],
                "note": item["note"],
                "photo_stats": item.get("photo_stats"),
            }
            for item in case["checkins"]
        ]
        return {
            "id": case["id"],
            "case_code": case["case_code"],
            "problem": case["problem"],
            "area": case["area"],
            "started_at": case["started_at"],
            "status": computed["status"],
            "recovered_at": case.get("recovered_at"),
            "is_sample": bool(case["is_sample"]),
            "baseline_damage_fraction": computed["baseline_damage_fraction"],
            "current_damage_fraction": computed["current_damage_fraction"],
            "measurable": computed["measurable"],
            "healing_percent": computed["healing_percent"],
            "healing_message": computed["healing_message"],
            "damage_change_fraction": computed["damage_change_fraction"],
            "reliability": computed["reliability"],
            "reliability_reasons": computed["reliability_reasons"],
            "change_direction": computed.get("change_direction"),
            "change_summary": computed.get("change_summary"),
            "possibly_resolved": bool(computed.get("possibly_resolved")),
            "expert_review_requested": bool(computed.get("expert_review_requested")),
            "notice": computed["notice"],
            "next_check_due": computed["next_check_due"],
            "recovery_threshold": computed["recovery_threshold"],
            "advice": computed["advice"],
            "checkins": sanitized_checkins,
        }
