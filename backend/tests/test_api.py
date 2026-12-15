import json
import importlib.util
import sqlite3
from dataclasses import replace
from io import BytesIO
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.weather import OpenMeteoWeather


class FakeWeather:
    def __init__(self, fail=False):
        self.fail = fail
        self.calls = []

    def current(self, latitude, longitude):
        self.calls.append((latitude, longitude))
        if self.fail:
            raise TimeoutError("test weather timeout")
        if latitude is None or longitude is None:
            return {
                "status": "unavailable",
                "temperature": None,
                "humidity": None,
                "observed_at": None,
                "source": "Open-Meteo",
            }
        return {
            "status": "available",
            "temperature": 26.0,
            "humidity": 48.0,
            "observed_at": "2026-11-24T08:00:00Z",
            "source": "test weather",
        }


def build_client(tmp_path, predictor=None, weather=None, **settings_overrides):
    settings = Settings(
        database_path=tmp_path / "floraguard-test.sqlite",
        upload_dir=tmp_path / "uploads",
        areas=("Gishari Flower Park", "Demo Area"),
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
        bootstrap_admin_username="test-admin",
        bootstrap_admin_password="TestAdminPassword123!",
    )
    if settings_overrides:
        settings = replace(settings, **settings_overrides)
    app = create_app(
        settings=settings,
        predictor_function=predictor,
        weather_service=weather or FakeWeather(),
    )
    return TestClient(app)


def submit_ussd_report(client, problem="1", severity="3", area="1"):
    return client.post(
        "/api/ussd",
        json={"session_id": "test-session", "text": f"1*{problem}*{severity}*{area}"},
    )


def admin_headers(client):
    headers = getattr(client, "_floraguard_admin_headers", None)
    if headers is None:
        response = client.post(
            "/api/auth/login",
            json={"username": "test-admin", "password": "TestAdminPassword123!"},
        )
        assert response.status_code == 200
        headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
        client._floraguard_admin_headers = headers
    return headers


def review_report(client, report_id, review_status="confirmed", headers=None):
    return client.patch(
        f"/api/reports/{report_id}/review",
        json={"review_status": review_status},
        headers=headers if headers is not None else admin_headers(client),
    )


def submit_ivr_report(client, session="test-ivr", problem="1", severity="3", area="1"):
    client.post("/api/ivr", json={"session_id": session})
    for digit in ("1", problem, severity, area):
        response = client.post("/api/ivr", json={"session_id": session, "digit": digit})
    return response


def test_review_auth_confirm_persistence_and_duplicate_submission(tmp_path):
    client = build_client(tmp_path)
    report_response = submit_ussd_report(client)
    report_id = report_response.json()["report"]["id"]

    unauthorized = review_report(client, report_id, headers={})
    assert unauthorized.status_code == 401

    admin = admin_headers(client)
    reviewer_response = client.post(
        "/api/auth/reviewers",
        headers=admin,
        json={"username": "staff-reviewer", "password": "ReviewPassword123!"},
    )
    assert reviewer_response.status_code == 201
    reviewer_login = client.post(
        "/api/auth/login",
        json={"username": "staff-reviewer", "password": "ReviewPassword123!"},
    )
    assert reviewer_login.status_code == 200
    reviewer_headers = {
        "Authorization": f"Bearer {reviewer_login.json()['access_token']}"
    }

    confirmed = review_report(
        client, report_id, headers=reviewer_headers
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["review_status"] == "confirmed"
    assert confirmed.json()["reported_problem"] == "spider_mite"
    assert confirmed.json()["reviewed_by"] == "staff-reviewer"
    reviewed_at = confirmed.json()["reviewed_at"]

    duplicate = review_report(
        client, report_id, headers=reviewer_headers
    )
    assert duplicate.status_code == 200
    assert duplicate.json()["reviewed_at"] == reviewed_at
    assert len(client.get("/api/alerts").json()) == 0

    assert client.post(
        "/api/auth/logout", headers=reviewer_headers
    ).status_code == 204
    assert review_report(
        client, report_id, headers=reviewer_headers
    ).status_code == 401

    restarted_client = build_client(tmp_path)
    reauthenticated = restarted_client.post(
        "/api/auth/login",
        json={"username": "staff-reviewer", "password": "ReviewPassword123!"},
    )
    assert reauthenticated.status_code == 200
    persisted = restarted_client.get(
        f"/api/reports/{report_id}", headers=admin_headers(restarted_client)
    ).json()
    assert persisted["review_status"] == "confirmed"
    assert persisted["reported_problem"] == "spider_mite"


def test_dismissed_reports_remain_unlabelled_and_excluded_from_risk(tmp_path):
    client = build_client(tmp_path)
    submitted = submit_ussd_report(client)
    report_id = submitted.json()["report"]["id"]

    dismissed = review_report(client, report_id, "dismissed")

    assert dismissed.status_code == 200
    assert dismissed.json()["review_status"] == "dismissed"
    assert dismissed.json()["reported_problem"] is None
    assert dismissed.json()["problem"] is None
    assert client.get("/api/risk").json()["report_count"] == 0
    assert client.get("/api/map/reports").json()["areas"] == []
    assert client.get("/api/alerts").json() == []


def test_dismissal_recalculates_existing_confirmed_alerts(tmp_path):
    client = build_client(
        tmp_path,
        area_coordinates={"Gishari Flower Park": (-1.9, 29.8)},
        risk_high_threshold=55,
    )
    report_ids = []
    for _ in range(4):
        response = submit_ussd_report(client, problem="1", severity="3")
        report_id = response.json()["report"]["id"]
        report_ids.append(report_id)
        assert review_report(client, report_id).status_code == 200

    assert len(client.get("/api/alerts").json()) >= 1
    review_report(client, report_ids[0], "dismissed")
    review_report(client, report_ids[1], "dismissed")

    assert client.get("/api/alerts").json() == []
    remaining = [
        client.app.state.database.get_report(report_id)
        for report_id in report_ids[2:]
    ]
    assert all(report["review_status"] == "confirmed" for report in remaining)
    assert all(report["risk_level"] == "MEDIUM" for report in remaining)
    assert all(report["alert_generated"] is False for report in remaining)


def test_reviewer_cannot_create_other_reviewer_accounts(tmp_path):
    client = build_client(tmp_path)
    admin = admin_headers(client)
    reviewer = client.post(
        "/api/auth/reviewers",
        headers=admin,
        json={"username": "staff-reviewer", "password": "ReviewPassword123!"},
    )
    assert reviewer.status_code == 201
    login_response = client.post(
        "/api/auth/login",
        json={"username": "staff-reviewer", "password": "ReviewPassword123!"},
    )
    reviewer_headers = {
        "Authorization": f"Bearer {login_response.json()['access_token']}"
    }

    denied = client.post(
        "/api/auth/reviewers",
        headers=reviewer_headers,
        json={"username": "another-reviewer", "password": "AnotherPassword123!"},
    )

    assert denied.status_code == 403


def test_farmer_registration_history_isolation_and_idempotency(tmp_path):
    client = build_client(tmp_path)
    registration = client.post(
        "/api/auth/register",
        json={"username": "farmer-one", "password": "FarmerPassword123!"},
    )
    assert registration.status_code == 201
    farmer_one = {
        "Authorization": f"Bearer {registration.json()['access_token']}"
    }

    second = client.post(
        "/api/auth/register",
        json={"username": "farmer-two", "password": "FarmerPassword123!"},
    )
    assert second.status_code == 201
    farmer_two = {
        "Authorization": f"Bearer {second.json()['access_token']}"
    }

    submitted = client.post(
        "/api/reports",
        headers={
            "Authorization": f"Bearer {registration.json()['access_token']}",
            "Idempotency-Key": "offline-submission-123456",
        },
        files={"image": ("rose.jpg", b"\xff\xd8\xfffarmer photo", "image/jpeg")},
    )
    assert submitted.status_code == 201
    report_id = submitted.json()["id"]

    replay = client.post(
        "/api/reports",
        headers={
            "Authorization": f"Bearer {registration.json()['access_token']}",
            "Idempotency-Key": "offline-submission-123456",
        },
        files={"image": ("rose.jpg", b"\xff\xd8\xfffarmer photo", "image/jpeg")},
    )
    assert replay.status_code == 201
    assert replay.json()["id"] == report_id

    mine = client.get("/api/reports/mine", headers=farmer_one)
    assert mine.status_code == 200
    assert [item["id"] for item in mine.json()] == [report_id]

    assert client.get("/api/reports/mine", headers=farmer_two).json() == []
    assert client.get(f"/api/reports/{report_id}", headers=farmer_two).status_code == 404
    assert client.get(submitted.json()["image_url"], headers=farmer_two).status_code == 404
    assert client.get(f"/api/reports/{report_id}", headers=farmer_one).status_code == 200
    assert client.get(submitted.json()["image_url"], headers=farmer_one).status_code == 200


def test_report_metadata_and_images_require_reviewer_authorization(tmp_path):
    client = build_client(tmp_path)
    submitted = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffprivate photo", "image/jpeg")},
    )
    assert submitted.status_code == 201
    report = submitted.json()
    report_id = report["id"]

    assert client.get("/api/reports").status_code == 401
    assert client.get(f"/api/reports/{report_id}").status_code == 401
    assert client.get(report["image_url"]).status_code == 401
    assert client.get(f"/uploads/{report['image_url'].rsplit('/', 1)[-1]}").status_code == 404

    admin = admin_headers(client)
    reports = client.get("/api/reports", headers=admin)
    detail = client.get(f"/api/reports/{report_id}", headers=admin)
    image = client.get(report["image_url"], headers=admin)

    assert reports.status_code == 200
    assert any(item["id"] == report_id for item in reports.json())
    assert detail.status_code == 200
    assert image.status_code == 200
    assert image.content == b"\xff\xd8\xffprivate photo"
    assert image.headers["cache-control"] == "private, no-store"
    assert reports.headers["cache-control"] == "private, no-store"


def test_image_endpoint_rejects_paths_outside_upload_directory(tmp_path):
    client = build_client(tmp_path)
    submitted = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
    )
    report_id = submitted.json()["id"]
    external_image = tmp_path / "outside.jpg"
    external_image.write_bytes(b"must not be served")
    with client.app.state.database.session() as connection:
        connection.execute(
            "UPDATE reports SET image_path = ? WHERE id = ?",
            (str(external_image), report_id),
        )

    response = client.get(
        f"/api/reports/{report_id}/image", headers=admin_headers(client)
    )

    assert response.status_code == 404
    assert response.content != b"must not be served"


def test_admin_can_manage_reviewers_and_deactivation_revokes_sessions(tmp_path):
    client = build_client(tmp_path)
    admin = admin_headers(client)
    created = client.post(
        "/api/auth/reviewers",
        headers=admin,
        json={"username": "reviewer-one", "password": "ReviewPassword123!"},
    )
    reviewer_id = created.json()["id"]
    login = client.post(
        "/api/auth/login",
        json={"username": "reviewer-one", "password": "ReviewPassword123!"},
    )
    reviewer_headers = {
        "Authorization": f"Bearer {login.json()['access_token']}"
    }

    assert client.get("/api/auth/reviewers", headers=reviewer_headers).status_code == 403
    assert client.patch(
        f"/api/auth/reviewers/{reviewer_id}",
        headers=reviewer_headers,
        json={"is_active": False},
    ).status_code == 403

    listing = client.get("/api/auth/reviewers", headers=admin)
    assert listing.status_code == 200
    assert listing.json() == [created.json()]

    disabled = client.patch(
        f"/api/auth/reviewers/{reviewer_id}",
        headers=admin,
        json={"is_active": False},
    )
    assert disabled.status_code == 200
    assert disabled.json()["is_active"] is False
    assert client.get("/api/auth/me", headers=reviewer_headers).status_code == 401
    assert client.post(
        "/api/auth/login",
        json={"username": "reviewer-one", "password": "ReviewPassword123!"},
    ).status_code == 401

    enabled = client.patch(
        f"/api/auth/reviewers/{reviewer_id}",
        headers=admin,
        json={"is_active": True},
    )
    assert enabled.status_code == 200
    assert enabled.json()["is_active"] is True
    assert client.post(
        "/api/auth/login",
        json={"username": "reviewer-one", "password": "ReviewPassword123!"},
    ).status_code == 200


def test_telephony_call_history_requires_reviewer_authorization(tmp_path):
    client = build_client(tmp_path)
    client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "private-call", "phoneNumber": "+250788123456", "isActive": "1"},
    )

    assert client.get("/api/telephony/calls").status_code == 401
    response = client.get("/api/telephony/calls", headers=admin_headers(client))
    assert response.status_code == 200
    assert response.headers["cache-control"] == "private, no-store"
    assert response.json()["calls"][0]["caller_number"] == "*********3456"


def test_health_endpoint_and_database_status(tmp_path):
    client = build_client(tmp_path)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["database"] == "connected"
    assert response.json()["database_writable"] is True
    assert response.json()["ai_model"] == "unavailable"


def test_existing_report_database_migrates_review_status_without_data_loss(tmp_path):
    database_path = tmp_path / "legacy.sqlite"
    with sqlite3.connect(database_path) as connection:
        connection.execute(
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
            )
            """
        )
        connection.execute(
            """
            INSERT INTO reports (
                input_channel, ai_status, predicted_problem, severity, area, timestamp,
                weather_status, risk_level, risk_score, risk_reasons
            ) VALUES ('USSD', 'not_applicable', NULL, 'medium', 'Demo Area',
                      '2026-01-01T00:00:00+00:00', 'unavailable', 'LOW', 0, '[]')
            """
        )

    from app.database import Database

    database = Database(database_path)
    database.initialize()
    report = database.get_report(1)

    assert report["area"] == "Demo Area"
    assert report["review_status"] == "pending"
    assert report["reviewed_at"] is None


def test_existing_users_migrate_to_active_accounts_without_data_loss(tmp_path):
    database_path = tmp_path / "legacy-users.sqlite"
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            """
            CREATE TABLE users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL COLLATE NOCASE UNIQUE,
                password_salt TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('admin', 'reviewer')),
                created_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            INSERT INTO users (username, password_salt, password_hash, role, created_at)
            VALUES ('legacy-reviewer', 'salt', 'hash', 'reviewer', '2026-01-01')
            """
        )

    from app.database import Database

    database = Database(database_path)
    database.initialize()
    user = database.get_user_by_username("legacy-reviewer")

    assert user is not None
    assert user["username"] == "legacy-reviewer"
    assert user["role"] == "reviewer"
    assert user["is_active"] == 1


def test_database_and_ivr_history_persist_after_client_recreate(tmp_path):
    client = build_client(tmp_path)
    response = submit_ivr_report(client, session="persistent-ivr")
    assert response.status_code == 200

    recreated = build_client(tmp_path)
    reports = recreated.get("/api/reports", headers=admin_headers(recreated)).json()
    assert any(report["input_channel"] == "IVR" for report in reports)
    session = recreated.app.state.database.get_ivr_session("persistent-ivr")
    assert session["state"] == "done"


def test_ivr_invalid_digits_keep_session_and_add_history(tmp_path):
    client = build_client(tmp_path)
    client.post("/api/ivr", json={"session_id": "invalid-ivr"})
    response = client.post(
        "/api/ivr",
        json={"session_id": "invalid-ivr", "digit": "9"},
    )
    assert response.status_code == 200
    assert "not available" in response.json()["message"].lower()
    session = client.app.state.database.get_ivr_session("invalid-ivr")
    assert session["state"] == "main"


def test_africas_talking_voice_callback_returns_xml(tmp_path):
    client = build_client(tmp_path)
    welcome = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "at-session-1", "isActive": "1"},
        headers={"content-type": "application/x-www-form-urlencoded"},
    )
    assert welcome.status_code == 200
    assert welcome.headers["content-type"].startswith("application/xml")
    assert "<Response>" in welcome.text
    assert "<GetDigits" in welcome.text


def test_africas_talking_callback_token_is_optional_but_enforced(tmp_path):
    client = build_client(
        tmp_path,
        africa_talking_webhook_token="test-secret",
    )
    unauthorized = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "at-secret", "isActive": "1"},
    )
    assert unauthorized.status_code == 401
    authorized = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "at-secret", "isActive": "1"},
        headers={"x-floraguard-token": "test-secret"},
    )
    assert authorized.status_code == 200


def test_africas_talking_callback_persists_caller_and_rejects_duplicate(tmp_path):
    client = build_client(tmp_path)
    form = {
        "sessionId": "at-persisted-call",
        "phoneNumber": "+250788123456",
        "isActive": "1",
    }
    first = client.post(
        "/api/telephony/africastalking/voice",
        data=form,
    )
    assert first.status_code == 200
    assert "<GetDigits" in first.text

    dtmf = client.post(
        "/api/telephony/africastalking/voice",
        data={
            "sessionId": "at-persisted-call",
            "phoneNumber": "+250788123456",
            "isActive": "1",
            "dtmfDigits": "4",
        },
    )
    assert dtmf.status_code == 200
    assert "Choose language" in dtmf.text

    duplicate = client.post(
        "/api/telephony/africastalking/voice",
        data={
            "sessionId": "at-persisted-call",
            "phoneNumber": "+250788123456",
            "isActive": "1",
            "dtmfDigits": "4",
        },
    )
    assert duplicate.status_code == 200
    assert "Duplicate callback ignored" in duplicate.text

    calls = client.get("/api/telephony/calls", headers=admin_headers(client)).json()["calls"]
    call = next(item for item in calls if item["session_id"] == "at-persisted-call")
    assert call["source"] == "africastalking"
    assert call["caller_number"] == "*********3456"
    assert call["status"] == "active"


def test_africas_talking_timeout_and_termination_persist(tmp_path):
    client = build_client(tmp_path)
    welcome = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "at-ended-call", "isActive": "1"},
    )
    assert welcome.status_code == 200

    timeout = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "at-ended-call", "isActive": "1", "dtmfDigits": ""},
    )
    assert timeout.status_code == 200
    assert "did not receive" in timeout.text.lower()

    ended = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "at-ended-call", "isActive": "0"},
    )
    assert ended.status_code == 200
    call = next(
        item
        for item in client.get(
            "/api/telephony/calls", headers=admin_headers(client)
        ).json()["calls"]
        if item["session_id"] == "at-ended-call"
    )
    assert call["status"] == "ended"


def test_missing_africas_talking_credentials_are_reported(tmp_path):
    client = build_client(tmp_path)
    status = client.get("/api/telephony/status").json()
    assert status["configured"] is False
    assert "AFRICASTALKING_USERNAME" in status["missing_configuration"]
    assert "AFRICASTALKING_API_KEY" in status["missing_configuration"]
    assert "AFRICASTALKING_VOICE_NUMBER" in status["missing_configuration"]


def test_tts_configuration_is_reported_but_not_live_verified(tmp_path):
    client = build_client(
        tmp_path,
        africa_talking_username="sandbox",
        africa_talking_api_key="test-api-key",
        africa_talking_voice_number="+250700000000",
        africa_talking_callback_url="https://example.com/api/telephony/africastalking/voice",
        ivr_tts_enabled=True,
        africa_talking_voice_name="woman",
    )
    status = client.get("/api/telephony/status").json()
    assert status["configured"] is True
    assert status["text_to_speech_configured"] is True
    assert status["text_to_speech_live_verified"] is False

    callback = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "tts-check", "isActive": "1"},
    )
    assert callback.status_code == 200
    assert "<Say" in callback.text
    assert 'voice="woman"' in callback.text
    assert "<GetDigits" in callback.text
    assert "Welcome to FloraGuard" in callback.text


def test_tts_callback_uses_selected_language_setting(tmp_path):
    client = build_client(
        tmp_path,
        africa_talking_callback_url="https://example.com/voice",
        ivr_tts_enabled=True,
        ivr_tts_rw_language="rw-RW",
    )
    client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "tts-rw", "isActive": "1"},
    )
    client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "tts-rw", "isActive": "1", "dtmfDigits": "4"},
    )
    response = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "tts-rw", "isActive": "1", "dtmfDigits": "2"},
    )
    assert 'language="rw-RW"' in response.text
    next_response = client.post(
        "/api/telephony/africastalking/voice",
        data={"sessionId": "tts-rw", "isActive": "1", "dtmfDigits": "9"},
    )
    assert 'language="rw-RW"' in next_response.text


def test_https_enforcement_and_request_id_headers(tmp_path):
    client = build_client(tmp_path, require_https=True)
    response = client.get("/api/health")
    assert response.status_code == 426
    assert response.json()["detail"] == "HTTPS is required."
    assert response.headers["strict-transport-security"].startswith("max-age=31536000")
    assert response.headers["x-request-id"]


def test_authentication_attempts_are_rate_limited(tmp_path):
    client = build_client(tmp_path)
    final = None
    for _ in range(21):
        final = client.post(
            "/api/auth/login",
            json={"username": "missing", "password": "NotARealPassword123!"},
        )
    assert final.status_code == 429
    assert final.headers["retry-after"] == "60"


def test_root_describes_floraguard_backend(tmp_path):
    response = build_client(tmp_path).get("/")
    assert response.status_code == 200
    assert response.json()["project"] == "FloraGuard"


def test_real_model_image_reaches_complete_api_workflow(tmp_path):
    sample_path = Path(__file__).resolve().parents[2] / "public" / "sample_photos" / "powdery_mildew_1.jpg"
    if importlib.util.find_spec("tensorflow") is None:
        pytest.skip("TensorFlow is not installed in the active Python environment.")
    if not sample_path.is_file():
        pytest.skip("Bundled real-model sample image is unavailable.")
    from predictor import predict_image

    client = build_client(
        tmp_path,
        predictor=predict_image,
        ai_enabled=True,
    )
    response = client.post(
        "/api/reports",
        files={"image": ("powdery_mildew_1.jpg", sample_path.read_bytes(), "image/jpeg")},
        data={"area": "Gishari Flower Park"},
    )
    assert response.status_code == 201
    report = response.json()
    assert report["ai_status"] == "available"
    assert report["confidence"] is not None
    assert 0 <= report["confidence"] <= 1
    assert report["predicted_problem"] is None

    stored = client.app.state.database.get_report(report["id"])
    assert stored["ai_status"] == "available"
    assert stored["predicted_problem"] in {
        "healthy",
        "spider_mite",
        "thrips",
        "powdery_mildew",
        "downy_mildew",
        "grey_mould",
        "black_spot",
        "uncertain",
    }
    assert stored["confidence"] is not None


def test_smartphone_report_uses_model_weather_and_stores_result(tmp_path):
    weather = FakeWeather()
    client = build_client(
        tmp_path,
        predictor=lambda _: {
            "problem": "spider_mite",
            "severity": "medium",
            "confidence": 0.87,
        },
        weather=weather,
        ai_enabled=True,
    )
    response = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffsample image", "image/jpeg")},
        data={
            "latitude": "-1.9",
            "longitude": "29.8",
            "area": "Gishari Flower Park",
            "timestamp": "2026-11-24T11:00:00+03:00",
        },
    )
    assert response.status_code == 201
    report = response.json()
    assert report["input_channel"] == "SMARTPHONE"
    assert report["review_status"] == "pending"
    assert report["predicted_problem"] is None
    assert report["confidence"] == pytest.approx(0.87)
    assert report["image_available"] is True
    assert report["temperature"] == 26.0
    assert report["timestamp"] == "2026-11-24T08:00:00+00:00"
    assert "latitude" not in report
    assert "longitude" not in report
    assert weather.calls == [(-1.9, 29.8)]
    stored = client.get(
        f"/api/reports/{report['id']}", headers=admin_headers(client)
    ).json()
    assert stored["area"] == "Gishari Flower Park"
    assert stored["ai_status"] == "available"
    assert stored["predicted_problem"] is None
    assert "latitude" not in stored
    assert "longitude" not in stored
    database_report = client.app.state.database.get_report(report["id"])
    assert database_report["predicted_problem"] == "spider_mite"
    assert database_report["latitude"] == -1.9
    assert database_report["longitude"] == 29.8
    assert database_report["timestamp"] == "2026-11-24T08:00:00+00:00"


def test_low_confidence_prediction_is_marked_uncertain(tmp_path):
    client = build_client(
        tmp_path,
        predictor=lambda _: {
            "problem": "thrips",
            "severity": "high",
            "confidence": 0.42,
        },
        ai_enabled=True,
    )
    response = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
    )
    assert response.status_code == 201
    assert response.json()["predicted_problem"] is None
    assert client.app.state.database.get_report(response.json()["id"])["predicted_problem"] == "uncertain"
    assert response.json()["severity"] == "unknown"
    assert response.json()["confidence"] == pytest.approx(0.42)


def test_invalid_model_output_does_not_drop_the_report(tmp_path):
    client = build_client(
        tmp_path,
        predictor=lambda _: {
            "problem": "unknown-label",
            "severity": "high",
            "confidence": 2,
        },
        ai_enabled=True,
    )
    response = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
    )
    assert response.status_code == 201
    assert response.json()["predicted_problem"] is None
    assert client.app.state.database.get_report(response.json()["id"])["predicted_problem"] == "uncertain"
    assert response.json()["confidence"] is None
    assert response.json()["ai_status"] == "unavailable"


def test_missing_ai_model_records_uncertain_without_fake_confidence(tmp_path):
    client = build_client(tmp_path)
    response = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
    )
    assert response.status_code == 201
    report = response.json()
    assert report["predicted_problem"] is None
    assert client.app.state.database.get_report(report["id"])["predicted_problem"] == "uncertain"
    assert report["confidence"] is None
    assert report["ai_status"] == "unavailable"


def test_configured_predictor_remains_disabled_until_explicit_approval(tmp_path):
    calls = []

    def predictor(_):
        calls.append(True)
        return {
            "problem": "spider_mite",
            "severity": "medium",
            "confidence": 0.9,
        }

    client = build_client(tmp_path, predictor=predictor)
    assert client.get("/api/health").json()["ai_model"] == "unavailable"
    response = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
    )
    assert response.status_code == 201
    assert response.json()["ai_status"] == "unavailable"
    assert response.json()["predicted_problem"] is None
    assert response.json()["confidence"] is None
    assert calls == []


def test_photo_mime_type_is_validated(tmp_path):
    response = build_client(tmp_path).post(
        "/api/reports",
        files={"image": ("rose.gif", b"GIF89a", "image/gif")},
    )
    assert response.status_code == 415


def test_photo_content_signature_is_validated(tmp_path):
    response = build_client(tmp_path).post(
        "/api/reports",
        files={"image": ("rose.jpg", b"not a jpeg", "image/jpeg")},
    )
    assert response.status_code == 400


def test_photo_size_limit_is_enforced(tmp_path):
    client = build_client(tmp_path, max_image_size_bytes=10)
    response = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xff" + b"x" * 10, "image/jpeg")},
    )
    assert response.status_code == 413


def test_coordinates_must_be_provided_as_a_pair(tmp_path):
    response = build_client(tmp_path).post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
        data={"latitude": "-1.9"},
    )
    assert response.status_code == 422


def test_weather_failure_does_not_block_report_creation(tmp_path):
    client = build_client(
        tmp_path,
        predictor=lambda _: {
            "problem": "black_spot",
            "severity": "medium",
            "confidence": 0.8,
        },
        weather=FakeWeather(fail=True),
        ai_enabled=True,
    )
    response = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
        data={"latitude": "-1.9", "longitude": "29.8"},
    )
    assert response.status_code == 201
    assert response.json()["weather_status"] == "unavailable"
    assert response.json()["temperature"] is None


def test_open_meteo_service_returns_unavailable_without_coordinates():
    result = OpenMeteoWeather().current(None, None)
    assert result["status"] == "unavailable"
    assert result["temperature"] is None
    assert result["humidity"] is None


def test_open_meteo_service_parses_current_temperature_and_humidity(monkeypatch):
    payload = json.dumps(
        {
            "current": {
                "temperature_2m": 22.5,
                "relative_humidity_2m": 81,
                "time": "2026-11-29T08:00",
            }
        }
    ).encode()
    monkeypatch.setattr("app.weather.urlopen", lambda *_args, **_kwargs: BytesIO(payload))

    result = OpenMeteoWeather().current(-1.9, 29.8)

    assert result["status"] == "available"
    assert result["temperature"] == 22.5
    assert result["humidity"] == 81.0
    assert result["observed_at"] == "2026-11-29T08:00"


def test_ussd_menu_and_observation_submission(tmp_path):
    client = build_client(tmp_path)
    menu = client.post("/api/ussd", json={"session_id": "s1", "text": ""})
    assert menu.status_code == 200
    assert menu.json()["message"].startswith("CON FloraGuard")
    response = submit_ussd_report(client)
    assert response.status_code == 200
    report = response.json()["report"]
    assert response.json()["action"] == "end"
    assert report["input_channel"] == "USSD"
    assert report["review_status"] == "pending"
    assert report["reported_problem"] is None
    assert client.app.state.database.get_report(report["id"])["reported_problem"] == "spider_mite"
    assert report["predicted_problem"] is None
    assert report["confidence"] is None
    assert report["ai_status"] == "not_applicable"
    assert report["image_available"] is False


def test_invalid_ussd_selection_does_not_create_report(tmp_path):
    client = build_client(tmp_path)
    response = client.post(
        "/api/ussd",
        json={"session_id": "s2", "text": "1*99"},
    )
    assert response.status_code == 200
    assert response.json()["action"] == "continue"
    assert client.get("/api/reports", headers=admin_headers(client)).json() == []


def test_ussd_latest_alert_response(tmp_path):
    client = build_client(tmp_path)
    for _ in range(5):
        report_response = submit_ussd_report(client)
        review_report(client, report_response.json()["report"]["id"])
    response = client.post(
        "/api/ussd",
        json={"session_id": "s3", "text": "3"},
    )
    assert response.status_code == 200
    assert response.json()["message"].startswith("END Spider mite risk is HIGH")


def test_ivr_keypad_flow_creates_observation(tmp_path):
    client = build_client(tmp_path)
    response = submit_ivr_report(client)
    assert response.status_code == 200
    report = response.json()["report"]
    assert response.json()["state"] == "done"
    assert report["input_channel"] == "IVR"
    assert report["review_status"] == "pending"
    assert report["reported_problem"] is None
    assert report["confidence"] is None
    assert report["image_available"] is False


def test_ivr_hangup_persists_ended_session(tmp_path):
    client = build_client(tmp_path)
    welcome = client.post("/api/ivr", json={"session_id": "ivr-hangup-test"})
    assert welcome.status_code == 200

    response = client.post(
        "/api/ivr/hangup",
        json={"session_id": "ivr-hangup-test"},
    )
    assert response.status_code == 200
    assert response.json()["state"] == "ended"

    session = client.app.state.database.get_ivr_session("ivr-hangup-test")
    assert session["call_status"] == "ended"
    assert session["ended_at"] is not None


def test_ivr_welcome_and_latest_alert_voice_response(tmp_path):
    client = build_client(tmp_path)
    welcome = client.post("/api/ivr", json={"session_id": "voice-1"})
    assert welcome.status_code == 200
    assert "Welcome to FloraGuard" in welcome.json()["message"]
    for _ in range(5):
        report_response = submit_ussd_report(client)
        review_report(client, report_response.json()["report"]["id"])
    alert = client.post(
        "/api/ivr",
        json={"session_id": "voice-alert", "digit": "2"},
    )
    assert alert.status_code == 200
    assert alert.json()["action"] == "end"
    assert "High risk alert" in alert.json()["message"]


def test_three_channels_share_risk_and_generate_high_alert(tmp_path):
    client = build_client(
        tmp_path,
        predictor=lambda _: {
            "problem": "spider_mite",
            "severity": "high",
            "confidence": 0.9,
        },
        ai_enabled=True,
    )
    photo = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
    )
    assert photo.status_code == 201
    review_report(client, photo.json()["id"])
    ussd_first = submit_ussd_report(client)
    review_report(client, ussd_first.json()["report"]["id"])
    ussd_second = submit_ussd_report(client)
    review_report(client, ussd_second.json()["report"]["id"])
    ivr_first = submit_ivr_report(client, session="voice-mixed-1")
    review_report(client, ivr_first.json()["report"]["id"])
    ivr_second = submit_ivr_report(client, session="voice-mixed-2")
    final_report = review_report(client, ivr_second.json()["report"]["id"]).json()
    assert final_report["risk_level"] == "HIGH"
    assert final_report["risk_score"] >= 65
    assert final_report["alert_generated"] is True
    reports = client.get("/api/reports", headers=admin_headers(client)).json()
    assert {report["input_channel"] for report in reports} == {"SMARTPHONE", "USSD", "IVR"}
    assert client.get("/api/alerts").json()


def test_area_risk_endpoint_aggregates_recent_observations(tmp_path):
    client = build_client(tmp_path)
    for _ in range(3):
        report_response = submit_ussd_report(client, severity="2")
        review_report(client, report_response.json()["report"]["id"])
    response = client.get("/api/risk", params={"area": "Gishari Flower Park"})
    assert response.status_code == 200
    assert response.json()["risk_level"] == "MEDIUM"
    assert response.json()["report_count"] == 3
    assert "prototype rule-based" in response.json()["prototype_notice"].lower()


def test_map_endpoint_returns_coarse_area_only_data(tmp_path):
    client = build_client(
        tmp_path,
        area_coordinates={"Gishari Flower Park": (-1.9, 29.8)},
    )
    for _ in range(2):
        response = client.post(
            "/api/reports",
            files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
            data={
                "latitude": "-1.91234",
                "longitude": "29.81234",
                "area": "Gishari Flower Park",
            },
        )
        review_report(client, response.json()["id"])
    response = client.get("/api/map/reports")
    assert response.status_code == 200
    area = response.json()["areas"][0]
    assert area["report_count"] == 2
    assert area["total_report_count"] == 2
    assert area["risk_window_days"] == 7
    assert area["latitude"] == -1.91
    assert area["longitude"] == 29.81
    assert area["weather_status"] == "available"
    assert area["temperature"] == 26.0
    assert area["humidity"] == 48.0
    assert area["weather_timestamp"] == "2026-11-24T08:00:00Z"
    assert area["last_update"] is not None
    assert "report_id" not in area
    assert "farmer_name" not in area


def test_map_report_count_uses_recent_risk_window(tmp_path):
    client = build_client(tmp_path)
    response = client.post(
        "/api/reports",
        files={"image": ("rose.jpg", b"\xff\xd8\xffphoto", "image/jpeg")},
        data={"timestamp": "2026-10-01T00:00:00Z"},
    )
    assert response.status_code == 201
    review_report(client, response.json()["id"])

    area = client.get("/api/map/reports").json()["areas"][0]

    assert area["report_count"] == 0
    assert area["total_report_count"] == 1
    assert area["last_update"] is None


def test_report_not_found_and_invalid_area_are_explicit(tmp_path):
    client = build_client(tmp_path)
    assert client.get(
        "/api/reports/999", headers=admin_headers(client)
    ).status_code == 404
    assert client.get("/api/risk", params={"area": "Unconfigured Area"}).status_code == 422


def test_seeded_demo_records_are_explicitly_sample_data(tmp_path):
    from app.database import Database
    from app.seed_demo import seed_demo

    database = Database(tmp_path / "sample.sqlite")
    count = seed_demo(database)
    samples = database.list_reports(limit=100)
    assert count == 11
    assert all(report["is_sample"] for report in samples)
    assert {report["review_status"] for report in samples} == {"pending"}
    assert seed_demo(database) == 0
