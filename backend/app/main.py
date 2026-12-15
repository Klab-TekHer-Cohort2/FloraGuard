from datetime import datetime, timedelta, timezone
import logging
import mimetypes
import re
import secrets
import hashlib
import sqlite3
from uuid import uuid4
from html import escape
from pathlib import Path
from typing import Any, Literal
from contextlib import asynccontextmanager
from collections import defaultdict, deque

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
    Response,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool

from .channels import handle_ivr, handle_ussd
from .config import Settings
from .database import Database
from .predictor import Predictor
from .services import utc_now
from .schemas import (
    AlertResponse,
    FarmerRegisterRequest,
    IVRHangupRequest,
    IVRRequest,
    LoginRequest,
    LoginResponse,
    ReportResponse,
    ReportReviewRequest,
    RiskResponse,
    ReviewerCreateRequest,
    ReviewerStatusRequest,
    USSDRequest,
    UserSummary,
)
from .services import ReportService
from .security import hash_password, hash_session_token, new_session_token, verify_password
from .weather import OpenMeteoWeather

logger = logging.getLogger("floraguard.api")

IMAGE_TYPES = {
    "image/jpeg": (".jpg", lambda data: data.startswith(b"\xff\xd8\xff")),
    "image/png": (".png", lambda data: data.startswith(b"\x89PNG\r\n\x1a\n")),
    "image/webp": (
        ".webp",
        lambda data: len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP",
    ),
}
USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9._-]{3,64}$")


def _redact_unconfirmed_channel_report(payload: dict[str, Any]) -> dict[str, Any]:
    report = payload.get("report")
    if not isinstance(report, dict) or report.get("review_status") == "confirmed":
        return payload
    redacted = dict(payload)
    redacted_report = dict(report)
    for field in ("predicted_problem", "reported_problem", "problem"):
        redacted_report[field] = None
    redacted["report"] = redacted_report
    return redacted


def _telephony_fallback_xml(message: str) -> str:
    return (
        "<Response>"
        f"<Say language=\"en-US\">{escape(message)}</Say>"
        "<Hangup />"
        "</Response>"
    )


def create_app(
    settings: Settings | None = None,
    predictor_function=None,
    weather_service: OpenMeteoWeather | None = None,
) -> FastAPI:
    config = settings or Settings.from_env()
    database = Database(config.database_path)
    database.initialize()
    if bool(config.bootstrap_admin_username) != bool(config.bootstrap_admin_password):
        raise ValueError(
            "Set both FLORAGUARD_ADMIN_USERNAME and FLORAGUARD_ADMIN_PASSWORD to bootstrap the administrator."
        )
    if config.bootstrap_admin_username and config.bootstrap_admin_password:
        bootstrap_username = config.bootstrap_admin_username.strip()
        if not USERNAME_PATTERN.fullmatch(bootstrap_username):
            raise ValueError(
                "FLORAGUARD_ADMIN_USERNAME must be 3-64 characters using letters, numbers, '.', '_' or '-'."
            )
        if len(config.bootstrap_admin_password) < 12:
            raise ValueError("FLORAGUARD_ADMIN_PASSWORD must contain at least 12 characters.")
        password_salt, password_hash = hash_password(config.bootstrap_admin_password)
        database.ensure_bootstrap_admin(
            bootstrap_username,
            password_salt,
            password_hash,
            utc_now().isoformat(),
        )
    config.upload_dir.mkdir(parents=True, exist_ok=True)
    predictor = Predictor(config, predict_function=predictor_function)
    weather = weather_service or OpenMeteoWeather(config.weather_timeout_seconds)
    report_service = ReportService(database, config, predictor, weather)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        """Startup and shutdown lifecycle"""
        # Startup
        logger.info("FloraGuard backend starting...")
        logger.info(f"Database: {config.database_path}")
        logger.info(f"Upload directory: {config.upload_dir}")
        logger.info(f"Areas configured: {', '.join(config.areas) if config.areas else 'None'}")
        logger.info(f"AI enabled: {config.ai_enabled}")
        logger.info(f"AI model available: {predictor.available}")
        logger.info(f"USSD code: {config.ussd_code}")
        logger.info(f"CORS origins: {', '.join(config.cors_origins)}")
        
        # Validate critical directories exist
        if not config.upload_dir.exists():
            logger.warning(f"Upload directory {config.upload_dir} does not exist, creating...")
            config.upload_dir.mkdir(parents=True, exist_ok=True)
        
        # Test database connection
        try:
            database.health()
            logger.info("Database connection: OK")
        except Exception as e:
            logger.error(f"Database connection failed: {e}")
        
        logger.info("FloraGuard backend ready!")
        
        yield
        
        # Shutdown
        logger.info("FloraGuard backend shutting down...")

    app = FastAPI(
        title="FloraGuard API",
        description=(
            "Prototype rose health reporting and transparent, rule-based community risk indicators. "
            "Risk levels are not scientifically validated outbreak predictions."
        ),
        version="1.0.0",
        lifespan=lifespan,
    )
    app.state.settings = config
    app.state.database = database
    app.state.predictor = predictor
    app.state.weather = weather
    app.state.report_service = report_service

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(config.cors_origins),
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def request_monitoring(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid4())
        if config.require_https and request.url.scheme != "https":
            response = Response(
                status_code=426,
                content='{"detail":"HTTPS is required."}',
                media_type="application/json",
                headers={
                    "X-Request-ID": request_id,
                    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
                },
            )
            return response
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        if config.require_https:
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        return response

    rate_windows: dict[str, deque[datetime]] = defaultdict(deque)

    @app.middleware("http")
    async def production_rate_limiter(request: Request, call_next):
        path = request.url.path
        sensitive = (
            path.startswith("/api/auth/login")
            or path.startswith("/api/auth/register")
            or path.startswith("/api/reports")
            or path.startswith("/api/telephony/africastalking")
        )
        if sensitive:
            limit = 20 if path.startswith("/api/auth/") else 60
            window_seconds = 60
            now = utc_now()
            segment = path.split("/")[2] if len(path.split("/")) > 2 else path
            key = f"{request.client.host if request.client else 'unknown'}:{segment}"
            window = rate_windows[key]
            cutoff = now - timedelta(seconds=window_seconds)
            while window and window[0] < cutoff:
                window.popleft()
            if len(window) >= limit:
                return Response(
                    status_code=429,
                    content='{"detail":"Too many requests. Please wait before retrying."}',
                    media_type="application/json",
                    headers={"Retry-After": str(window_seconds)},
                )
            window.append(now)
        return await call_next(request)

    @app.middleware("http")
    async def prevent_private_api_caching(request: Request, call_next):
        response = await call_next(request)
        if (
            request.url.path.startswith(("/api/reports", "/api/auth"))
            or request.url.path == "/api/telephony/calls"
        ):
            response.headers["Cache-Control"] = "private, no-store"
            response.headers["Vary"] = "Authorization"
        return response

    def authenticated_user(
        authorization: str | None = Header(default=None),
    ) -> dict[str, Any]:
        if not authorization:
            raise HTTPException(
                status_code=401,
                detail="Sign in to access report review data.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token.strip():
            raise HTTPException(
                status_code=401,
                detail="A valid bearer token is required.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        user = database.get_session_user(
            hash_session_token(token.strip()), utc_now().isoformat()
        )
        if not user:
            raise HTTPException(
                status_code=401,
                detail="Your session has expired. Sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        return user

    def optional_authenticated_user(
        authorization: str | None = Header(default=None),
    ) -> dict[str, Any] | None:
        if authorization is None:
            return None
        return authenticated_user(authorization)

    def reviewer_user(user: dict[str, Any] = Depends(authenticated_user)) -> dict[str, Any]:
        if user["role"] not in {"admin", "reviewer"}:
            raise HTTPException(status_code=403, detail="Reviewer access is required.")
        return user

    def admin_user(user: dict[str, Any] = Depends(authenticated_user)) -> dict[str, Any]:
        if user["role"] != "admin":
            raise HTTPException(status_code=403, detail="Administrator access is required.")
        return user

    def issue_session(user: dict[str, Any]) -> dict[str, Any]:
        token = new_session_token()
        created_at = utc_now()
        expires_at = created_at + timedelta(hours=12)
        database.create_auth_session(
            hash_session_token(token),
            user["id"],
            created_at.isoformat(),
            expires_at.isoformat(),
        )
        return {
            "access_token": token,
            "expires_at": expires_at.isoformat(),
            "user": {
                "id": user["id"],
                "username": user["username"],
                "role": user["role"],
                "created_at": user["created_at"],
                "is_active": bool(user.get("is_active", True)),
            },
        }

    @app.get("/", tags=["Health"], summary="Backend service information")
    def root():
        return {
            "project": "FloraGuard",
            "api": "/api",
            "docs": "/docs",
            "status": "online",
        }

    @app.get("/api/health", tags=["Health"], summary="Check backend and database health")
    def health():
        try:
            database_ok = database.health()
        except Exception as e:
            logger.exception("FloraGuard database health check failed.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Database is unavailable: {str(e)}",
            )
        
        # Check upload directory
        upload_dir_ok = config.upload_dir.exists() and config.upload_dir.is_dir()
        if not upload_dir_ok:
            logger.warning(f"Upload directory {config.upload_dir} is not accessible")
        
        # Check if database is writable
        try:
            database_writable = database.writable()
        except Exception as e:
            logger.error(f"Database read test failed: {e}")
            database_writable = False
        
        return {
            "status": "healthy" if (database_ok and database_writable and upload_dir_ok) else "degraded",
            "database": "connected" if database_ok else "unavailable",
            "database_writable": database_writable,
            "upload_dir": "accessible" if upload_dir_ok else "unavailable",
            "ai_model": "configured" if predictor.available else "unavailable",
            "weather_provider": "Open-Meteo",
            "weather_lookup": "on demand; unavailable weather does not block reports",
            "risk_engine": "prototype rule-based",
            "ivr_interaction_history": "enabled",
            "telephony": "configured" if (
                config.africa_talking_username
                and config.africa_talking_api_key
                and config.africa_talking_voice_number
            ) else "pending_credentials",
        }

    @app.post("/api/auth/login", response_model=LoginResponse, tags=["Authentication"])
    def login(payload: LoginRequest):
        user = database.get_user_by_username(payload.username.strip())
        if not user or not user.get("is_active", True) or not verify_password(
            payload.password, user["password_salt"], user["password_hash"]
        ):
            raise HTTPException(status_code=401, detail="Invalid username or password.")
        return issue_session(user)

    @app.post(
        "/api/auth/register",
        response_model=LoginResponse,
        status_code=status.HTTP_201_CREATED,
        tags=["Authentication"],
        summary="Register a farmer account",
    )
    def register_farmer(payload: FarmerRegisterRequest):
        password_salt, password_hash = hash_password(payload.password)
        try:
            user = database.create_user(
                payload.username.strip(),
                password_salt,
                password_hash,
                "farmer",
                utc_now().isoformat(),
            )
        except sqlite3.IntegrityError as exc:
            raise HTTPException(
                status_code=409, detail="A user with that username already exists."
            ) from exc
        return issue_session(user)

    @app.get("/api/auth/me", response_model=UserSummary, tags=["Authentication"])
    def current_user(user: dict[str, Any] = Depends(authenticated_user)):
        return user

    @app.post("/api/auth/logout", status_code=status.HTTP_204_NO_CONTENT, tags=["Authentication"])
    def logout(
        authorization: str = Header(),
        user: dict[str, Any] = Depends(authenticated_user),
    ):
        _, _, token = authorization.partition(" ")
        database.delete_auth_session(hash_session_token(token.strip()))
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.post("/api/auth/reviewers", response_model=UserSummary, status_code=201, tags=["Authentication"])
    def create_reviewer(
        payload: ReviewerCreateRequest,
        _admin: dict[str, Any] = Depends(admin_user),
    ):
        salt, password_hash = hash_password(payload.password)
        try:
            return database.create_user(
                payload.username.strip(),
                salt,
                password_hash,
                "reviewer",
                utc_now().isoformat(),
            )
        except sqlite3.IntegrityError as exc:
            raise HTTPException(
                status_code=409, detail="A user with that username already exists."
            ) from exc

    @app.get(
        "/api/auth/reviewers",
        response_model=list[UserSummary],
        tags=["Authentication"],
        summary="List reviewer accounts",
    )
    def list_reviewers(_admin: dict[str, Any] = Depends(admin_user)):
        return database.list_reviewers()

    @app.patch(
        "/api/auth/reviewers/{reviewer_id}",
        response_model=UserSummary,
        tags=["Authentication"],
        summary="Activate or deactivate a reviewer account",
    )
    def set_reviewer_status(
        reviewer_id: int,
        payload: ReviewerStatusRequest,
        _admin: dict[str, Any] = Depends(admin_user),
    ):
        reviewer = database.set_reviewer_active(reviewer_id, payload.is_active)
        if reviewer is None:
            raise HTTPException(status_code=404, detail="Reviewer account not found.")
        return reviewer

    @app.post(
        "/api/reports",
        response_model=ReportResponse,
        status_code=status.HTTP_201_CREATED,
        tags=["Reports"],
        summary="Submit and analyze a smartphone rose photo",
        description=(
            "Accepts JPEG, PNG, or WebP multipart image, runs the configured computer-vision "
            "adapter, stores the report, attempts weather lookup, computes area risk, and "
            "creates an alert when risk is HIGH. Missing model/weather does not fabricate data."
        ),
    )
    async def create_smartphone_report(
        image: UploadFile = File(..., description="Rose leaf, flower, bud, stem, or pest photo"),
        latitude: float | None = Form(default=None, ge=-90, le=90),
        longitude: float | None = Form(default=None, ge=-180, le=180),
        area: str | None = Form(default=None, max_length=100),
        timestamp: str | None = Form(default=None, max_length=40),
        submission_key: str | None = Header(
            default=None, alias="Idempotency-Key", min_length=16, max_length=128
        ),
        user: dict[str, Any] | None = Depends(optional_authenticated_user),
    ):
        if (latitude is None) != (longitude is None):
            raise HTTPException(
                status_code=422,
                detail="Latitude and longitude must be supplied together.",
            )
        mime_type = image.content_type or ""
        image_type = IMAGE_TYPES.get(mime_type)
        if image_type is None:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail="Image must be JPEG, PNG, or WebP.",
            )
        content = await image.read(config.max_image_size_bytes + 1)
        if len(content) > config.max_image_size_bytes:
            raise HTTPException(
                status_code=413,
                detail="Image exceeds the configured size limit.",
            )
        extension, signature_check = image_type
        if not signature_check(content):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Image content does not match its declared image type.",
            )
        owner_user_id = user["id"] if user and user["role"] == "farmer" else None
        submission_key_hash = (
            hashlib.sha256(submission_key.encode("utf-8")).hexdigest()
            if submission_key
            else None
        )
        submission_fingerprint = None
        if submission_key_hash:
            submission_metadata = (
                f"{latitude}|{longitude}|{area or ''}|{timestamp or ''}"
            ).encode("utf-8")
            submission_fingerprint = hashlib.sha256(
                content + b"\0" + submission_metadata
            ).hexdigest()
            existing = database.get_report_by_submission_key_hash(submission_key_hash)
            if existing:
                if (
                    existing.get("owner_user_id") != owner_user_id
                    or existing.get("submission_fingerprint") != submission_fingerprint
                ):
                    raise HTTPException(
                        status_code=409,
                        detail="This idempotency key was already used for a different submission.",
                    )
                return existing
        file_path = config.upload_dir / f"{secrets.token_hex(16)}{extension}"
        try:
            file_path.write_bytes(content)
            return await run_in_threadpool(
                report_service.create_smartphone_report,
                file_path,
                latitude,
                longitude,
                area,
                timestamp,
                owner_user_id,
                submission_key_hash,
                submission_fingerprint,
            )
        except sqlite3.IntegrityError as exc:
            existing = (
                database.get_report_by_submission_key_hash(submission_key_hash)
                if submission_key_hash
                else None
            )
            if (
                existing
                and existing.get("owner_user_id") == owner_user_id
                and existing.get("submission_fingerprint") == submission_fingerprint
            ):
                return existing
            file_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=409,
                detail="This idempotency key was already used for a different submission.",
            ) from exc
        except ValueError as exc:
            file_path.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception:
            file_path.unlink(missing_ok=True)
            logger.exception("Smartphone report could not be stored.")
            raise HTTPException(
                status_code=500,
                detail="Report could not be stored. Please try again.",
            )

    @app.get(
        "/api/reports",
        response_model=list[ReportResponse],
        tags=["Reports"],
        summary="List reports",
    )
    def list_reports(
        area: str | None = Query(default=None, max_length=100),
        input_channel: Literal["SMARTPHONE", "USSD", "IVR"] | None = None,
        limit: int = Query(default=100, ge=1, le=500),
        _reviewer: dict[str, Any] = Depends(reviewer_user),
    ):
        return database.list_reports(area=area, input_channel=input_channel, limit=limit)

    @app.get(
        "/api/reports/mine",
        response_model=list[ReportResponse],
        tags=["Reports"],
        summary="List reports submitted by the signed-in farmer",
    )
    def list_my_reports(
        limit: int = Query(default=100, ge=1, le=500),
        farmer: dict[str, Any] = Depends(authenticated_user),
    ):
        if farmer["role"] != "farmer":
            raise HTTPException(status_code=403, detail="Farmer access is required.")
        return database.list_reports(limit=limit, owner_user_id=farmer["id"])

    @app.get(
        "/api/reports/{report_id}",
        response_model=ReportResponse,
        tags=["Reports"],
        summary="Get one report",
    )
    def get_report(
        report_id: int,
        user: dict[str, Any] = Depends(authenticated_user),
    ):
        report = database.get_report(report_id)
        if not report:
            raise HTTPException(status_code=404, detail="Report not found.")
        if user["role"] == "farmer" and report.get("owner_user_id") != user["id"]:
            raise HTTPException(status_code=404, detail="Report not found.")
        if user["role"] not in {"admin", "reviewer", "farmer"}:
            raise HTTPException(status_code=403, detail="Report access is required.")
        return report

    @app.get(
        "/api/reports/{report_id}/image",
        tags=["Reports"],
        summary="Retrieve an uploaded report image",
    )
    def get_report_image(
        report_id: int,
        user: dict[str, Any] = Depends(authenticated_user),
    ):
        report = database.get_report(report_id)
        if not report or not report.get("image_path"):
            raise HTTPException(status_code=404, detail="Report image not found.")
        if user["role"] == "farmer" and report.get("owner_user_id") != user["id"]:
            raise HTTPException(status_code=404, detail="Report image not found.")
        if user["role"] not in {"admin", "reviewer", "farmer"}:
            raise HTTPException(status_code=403, detail="Report access is required.")
        upload_root = config.upload_dir.resolve()
        image_path = Path(report["image_path"]).resolve()
        try:
            image_path.relative_to(upload_root)
        except ValueError as exc:
            logger.error("Report %s image path escaped the upload directory.", report_id)
            raise HTTPException(status_code=404, detail="Report image not found.") from exc
        if not image_path.is_file():
            raise HTTPException(status_code=404, detail="Report image not found.")
        media_type = mimetypes.guess_type(image_path.name)[0] or "application/octet-stream"
        return FileResponse(
            image_path,
            media_type=media_type,
            headers={"Cache-Control": "private, no-store", "Vary": "Authorization"},
        )

    @app.patch(
        "/api/reports/{report_id}/review",
        response_model=ReportResponse,
        tags=["Reports"],
        summary="Confirm or dismiss a report",
    )
    def review_report(
        report_id: int,
        payload: ReportReviewRequest,
        reviewer: dict[str, Any] = Depends(reviewer_user),
    ):
        report, changed = database.review_report(
            report_id,
            payload.review_status,
            reviewer["id"],
            utc_now().isoformat(),
        )
        if report is None:
            raise HTTPException(status_code=404, detail="Report not found.")
        if changed and payload.review_status == "confirmed":
            report = report_service.recalculate_reviewed_report(report)
        elif changed:
            report_service.recalculate_area_alerts(report["area"])
            report = database.get_report(report_id)
            if report is None:
                raise HTTPException(status_code=404, detail="Report not found.")
        return report

    @app.get(
        "/api/map/reports",
        tags=["Map data"],
        summary="Return privacy-preserving area aggregates",
        description="Returns only configured area aggregates, rounded centroids, counts, and risk. No report or farm identifiers are returned.",
    )
    def map_reports():
        reports = database.list_reports(limit=5000, review_status="confirmed")
        recent_cutoff = (
            datetime.now(timezone.utc) - timedelta(days=config.risk_window_days)
        ).isoformat()
        recent_reports = database.recent_reports(
            None, recent_cutoff, review_status="confirmed"
        )
        areas = []
        for area in config.areas:
            area_reports = [report for report in reports if report["area"] == area]
            if not area_reports:
                continue
            recent_area_reports = [
                report for report in recent_reports if report["area"] == area
            ]
            points = [
                report
                for report in recent_area_reports
                if report["latitude"] is not None and report["longitude"] is not None
            ]
            configured_coords = config.coordinates_for_area(area)
            if points:
                latitude = round(sum(item["latitude"] for item in points) / len(points), 2)
                longitude = round(sum(item["longitude"] for item in points) / len(points), 2)
            elif configured_coords:
                latitude, longitude = configured_coords
            else:
                latitude = longitude = None
            area_risk = report_service.area_risk(area)
            areas.append(
                {
                    "area": area,
                    "latitude": latitude,
                    "longitude": longitude,
                    "risk_level": area_risk["risk_level"],
                    "risk_score": area_risk["risk_score"],
                    "problem": area_risk["problem"],
                    "report_count": area_risk["report_count"],
                    "total_report_count": len(area_reports),
                    "risk_window_days": area_risk["window_days"],
                    "last_update": area_risk["last_report_at"],
                    "weather_status": area_risk["weather_status"],
                    "temperature": area_risk["temperature"],
                    "humidity": area_risk["humidity"],
                    "weather_timestamp": area_risk["weather_timestamp"],
                    "is_sample": all(report["is_sample"] for report in area_reports),
                    "contains_sample_data": any(report["is_sample"] for report in area_reports),
                }
            )
        return {
            "areas": areas,
            "sample_data": bool(reports) and all(report["is_sample"] for report in reports),
            "contains_sample_data": any(report["is_sample"] for report in reports),
        }

    @app.get(
        "/api/risk",
        response_model=RiskResponse,
        tags=["Risk"],
        summary="Calculate the current prototype risk indicator for an area",
    )
    def get_area_risk(
        area: str | None = Query(default=None, max_length=100),
        problem: str | None = Query(default=None, max_length=40),
    ):
        selected_area = area or (config.areas[0] if config.areas else None)
        if not selected_area:
            raise HTTPException(status_code=503, detail="No reporting area is configured.")
        if problem and problem not in {
            "healthy", "spider_mite", "thrips", "powdery_mildew", "downy_mildew",
            "grey_mould", "black_spot", "uncertain",
        }:
            raise HTTPException(status_code=422, detail="Unsupported problem type.")
        try:
            return report_service.area_risk(selected_area, problem)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @app.get(
        "/api/alerts",
        response_model=list[AlertResponse],
        tags=["Alerts"],
        summary="List high-risk alerts",
    )
    def list_alerts(
        area: str | None = Query(default=None, max_length=100),
        limit: int = Query(default=50, ge=1, le=200),
    ):
        return database.list_alerts(area=area, limit=limit)

    @app.post("/api/ussd", tags=["USSD"], summary="Process a provider-independent USSD callback")
    def ussd_callback(payload: USSDRequest, request: Request):
        try:
            return _redact_unconfirmed_channel_report(
                handle_ussd(
                    payload.model_dump(),
                    request.app.state.settings,
                    request.app.state.database,
                    request.app.state.report_service,
                )
            )
        except ValueError as exc:
            logger.warning(f"USSD validation error: {exc}")
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception as exc:
            logger.exception("USSD handler encountered an error")
            return {
                "action": "end",
                "message": "END Service temporarily unavailable. Please try again later."
            }

    @app.post("/api/ivr", tags=["IVR"], summary="Process one provider-independent IVR keypad event")
    def ivr_callback(payload: IVRRequest, request: Request):
        try:
            return _redact_unconfirmed_channel_report(
                handle_ivr(
                    payload.model_dump(),
                    request.app.state.settings,
                    request.app.state.database,
                    request.app.state.report_service,
                )
            )
        except ValueError as exc:
            logger.warning(f"IVR validation error: {exc}")
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception as exc:
            logger.exception("IVR handler encountered an error")
            return {
                "action": "end",
                "message": "Service temporarily unavailable. Please call again later."
            }

    @app.post("/api/ivr/hangup", tags=["IVR"], summary="End a provider-independent IVR call")
    def ivr_hangup(payload: IVRHangupRequest, request: Request):
        database = request.app.state.database
        session = database.get_ivr_session(payload.session_id)
        if not session:
            raise HTTPException(status_code=404, detail="IVR session not found")

        timestamp = utc_now().isoformat()
        session["call_status"] = "ended"
        session["ended_at"] = timestamp
        session["updated_at"] = timestamp
        database.save_ivr_session(session)
        database.log_ivr_interaction(
            session_id=payload.session_id,
            state_before=session["state"],
            digit=None,
            state_after="ended",
            response="Call ended by user.",
            source=session.get("source", "simulator"),
            caller_number=session.get("caller_number"),
            created_at=timestamp,
        )
        return {"action": "end", "message": "Call ended.", "state": "ended"}

    @app.get("/api/telephony/status", tags=["Telephony"], summary="Report real telephone integration status")
    def telephony_status(request: Request):
        settings: Settings = request.app.state.settings
        missing = []
        if not settings.africa_talking_username:
            missing.append("AFRICASTALKING_USERNAME")
        if not settings.africa_talking_api_key:
            missing.append("AFRICASTALKING_API_KEY")
        if not settings.africa_talking_voice_number:
            missing.append("AFRICASTALKING_VOICE_NUMBER")
        if not settings.africa_talking_callback_url:
            missing.append("FLORAGUARD_IVR_CALLBACK_URL")
        configured = not missing
        legacy_configured = bool(
            settings.africa_talking_username
            and settings.africa_talking_api_key
            and settings.africa_talking_voice_number
        )
        return {
            "provider": "Africa's Talking",
            "configured": configured,
            "legacy_configured": legacy_configured,
            "missing_configuration": missing,
            "application_name": settings.africa_talking_application_name,
            "incoming_voice_callback": "/api/telephony/africastalking/voice",
            "text_to_speech": "enabled" if configured and settings.ivr_tts_enabled else "pending",
            "text_to_speech_configured": bool(configured and settings.ivr_tts_enabled),
            "text_to_speech_live_verified": False,
            "kinyarwanda_tts_tested": False,
            "speech_recognition": "not_configured",
            "simulator": "available",
            "webhook_protected": bool(settings.africa_talking_webhook_token),
        }

    @app.get("/api/telephony/calls", tags=["Telephony"], summary="List real and simulated IVR calls")
    def telephony_calls(
        request: Request,
        limit: int = Query(default=100, ge=1, le=500),
        _reviewer: dict[str, Any] = Depends(reviewer_user),
    ):
        database = request.app.state.database
        calls = database.list_ivr_sessions(limit=limit)
        interactions = database.list_ivr_interactions(limit=500)
        by_session: dict[str, list[dict]] = {}
        for interaction in interactions:
            by_session.setdefault(interaction["session_id"], []).append({
                "digit": interaction["digit"],
                "state_before": interaction["state_before"],
                "state_after": interaction["state_after"],
                "response": interaction["response"],
                "source": interaction["source"],
                "created_at": interaction["created_at"],
            })

        def masked(number: str | None) -> str | None:
            if not number:
                return None
            visible = number[-4:]
            return f"{number[:-4].replace(number[:-4], '*' * len(number[:-4]))}{visible}" if len(number) > 4 else "****"

        return {
            "calls": [
                {
                    "session_id": call["session_id"],
                    "source": call.get("source", "simulator"),
                    "caller_number": masked(call.get("caller_number")) if call.get("source") == "africastalking" else None,
                    "language": call.get("language"),
                    "status": call.get("call_status", "active"),
                    "state": call["state"],
                    "started_at": call.get("started_at") or call["updated_at"],
                    "ended_at": call.get("ended_at"),
                    "updated_at": call["updated_at"],
                    "interactions": by_session.get(call["session_id"], []),
                }
                for call in calls
            ]
        }

    @app.post(
        "/api/telephony/africastalking/voice",
        tags=["Telephony"],
        summary="Africa's Talking voice callback",
    )
    async def africa_talking_voice_callback(request: Request):
        settings: Settings = request.app.state.settings
        if settings.africa_talking_webhook_token:
            supplied = (
                request.headers.get("x-floraguard-token")
                or request.query_params.get("token")
            )
            if supplied != settings.africa_talking_webhook_token:
                return Response(
                    content="<Response><Say>Unauthorized call callback.</Say><Hangup /></Response>",
                    media_type="application/xml",
                    status_code=401,
                )

        form = await request.form()
        session_id = str(form.get("sessionId") or form.get("session_id") or "").strip()
        if not session_id:
            return Response(
                content="<Response><Say>Call session is unavailable. Goodbye.</Say><Hangup /></Response>",
                media_type="application/xml",
            )
        if len(session_id) > 128:
            session_id = session_id[:128]

        caller_raw = str(
            form.get("phoneNumber")
            or form.get("callerNumber")
            or form.get("caller_number")
            or ""
        ).strip()
        caller_number = "".join(
            character for character in caller_raw if character.isdigit() or character == "+"
        )[:32] or None

        is_active = str(form.get("isActive") or "true").lower()
        dtmf = str(form.get("dtmfDigits") or form.get("digit") or "").strip()
        if dtmf:
            dtmf = dtmf[-1:]
        event_type = "dtmf" if dtmf else "active"
        if not dtmf and database.get_ivr_session(session_id):
            event_type = "timeout"
        elif not dtmf:
            event_type = "welcome"
        callback_source = (
            f"{session_id}|{is_active}|{dtmf}|"
            f"{str(form.get('callbackData') or '')}|{event_type}"
        )
        callback_key = hashlib.sha256(callback_source.encode("utf-8")).hexdigest()
        if not database.register_callback_event(
            callback_key,
            session_id,
            is_active,
            datetime.now(timezone.utc).isoformat(),
        ):
            return Response(
                content="<Response><Say>Duplicate callback ignored.</Say><Hangup /></Response>",
                media_type="application/xml",
            )

        if is_active in {"false", "0", "no"}:
            existing = database.get_ivr_session(session_id)
            if existing:
                existing["call_status"] = "ended"
                existing["ended_at"] = datetime.now(timezone.utc).isoformat()
                existing["updated_at"] = datetime.now(timezone.utc).isoformat()
                if caller_number:
                    existing["caller_number"] = caller_number
                existing["source"] = "africastalking"
                database.save_ivr_session(existing)
            database.log_ivr_interaction(
                session_id=session_id,
                state_before="call",
                digit=None,
                state_after="ended",
                response="Call ended by provider.",
                source="africastalking",
                caller_number=caller_number,
                callback_key=callback_key,
                created_at=datetime.now(timezone.utc).isoformat(),
            )
            return Response(
                content="<Response><Hangup /></Response>",
                media_type="application/xml",
            )

        existing_session = database.get_ivr_session(session_id)
        if not dtmf and existing_session:
            database.log_ivr_interaction(
                session_id=session_id,
                state_before=existing_session["state"],
                digit=None,
                state_after="timeout",
                response="No DTMF selection received before timeout.",
                source="africastalking",
                caller_number=caller_number,
                callback_key=callback_key,
                created_at=datetime.now(timezone.utc).isoformat(),
            )
            existing_session["call_status"] = "timeout"
            existing_session["updated_at"] = datetime.now(timezone.utc).isoformat()
            existing_session["ended_at"] = datetime.now(timezone.utc).isoformat()
            if caller_number:
                existing_session["caller_number"] = caller_number
            database.save_ivr_session(existing_session)
            return Response(
                content=_telephony_fallback_xml(
                    "We did not receive a keypad selection. Please call again. Goodbye."
                ),
                media_type="application/xml",
            )
        payload = {
            "session_id": session_id,
            "digit": dtmf or None,
            "area": settings.areas[0] if settings.areas else None,
            "source": "africastalking",
            "caller_number": caller_number,
            "callback_key": callback_key,
        }
        try:
            result = handle_ivr(
                payload,
                settings,
                database,
                report_service,
            )
        except Exception:
            logger.exception("Africa's Talking callback failed.")
            result = _telephony_fallback_xml("Service is temporarily unavailable. Please call again.")

        if isinstance(result, str):
            xml = result
        else:
            message = str(result.get("message") or "").replace("CON ", "").replace("END ", "").strip()
            speech = escape(message)
            if result.get("action") == "end":
                voice_name = escape(settings.africa_talking_voice_name or "", quote=True)
                voice_attr = f' voice="{voice_name}"' if voice_name else ""
                xml = f"<Response><Say{voice_attr}>{speech}</Say><Hangup /></Response>"
            else:
                callback_url = settings.africa_talking_callback_url
                if not callback_url:
                    callback_url = str(request.url_for("africa_talking_voice_callback"))
                callback_xml = escape(callback_url, quote=True)
                existing = database.get_ivr_session(session_id)
                language = (
                    settings.ivr_tts_rw_language
                    if existing and existing.get("language") == "Kinyarwanda"
                    else "en-US"
                )
                voice_name = escape(settings.africa_talking_voice_name or "", quote=True)
                voice_attr = f' voice="{voice_name}"' if voice_name else ""
                xml = (
                    "<Response>"
                    f'<GetDigits finishOnKey="#" timeout="30" callbackUrl="{callback_xml}">'
                    f"<Say language=\"{language}\"{voice_attr}>{speech}</Say>"
                    "</GetDigits>"
                    "<Say>We did not receive a selection. Goodbye.</Say>"
                    "<Hangup />"
                    "</Response>"
                )
        return Response(content=xml, media_type="application/xml")

    return app


app = create_app()
