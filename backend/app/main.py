from datetime import datetime, timedelta, timezone
import logging
import secrets
from pathlib import Path
from typing import Literal
from contextlib import asynccontextmanager

from fastapi import (
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from .channels import handle_ivr, handle_ussd
from .config import PROJECT_ROOT, Settings
from .database import Database
from .predictor import Predictor
from .schemas import (
    AlertResponse,
    CaseCreateResponse,
    CaseDeleteResponse,
    CaseResponse,
    IVRRequest,
    RecoverySummaryResponse,
    ReportResponse,
    RiskResponse,
    USSDRequest,
)
from .services import (
    CaseNotFoundError,
    CaseSecretInvalidError,
    CaseSecretMissingError,
    RecoveryService,
    ReportService,
)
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


async def _save_validated_image(image: UploadFile, config: Settings) -> Path:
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
    file_path = config.upload_dir / f"{secrets.token_hex(16)}{extension}"
    file_path.write_bytes(content)
    return file_path


def create_app(
    settings: Settings | None = None,
    predictor_function=None,
    weather_service: OpenMeteoWeather | None = None,
) -> FastAPI:
    config = settings or Settings.from_env()
    database = Database(config.database_path, database_url=config.database_url)
    database.initialize()
    config.upload_dir.mkdir(parents=True, exist_ok=True)
    predictor = Predictor(config, predict_function=predictor_function)
    weather = weather_service or OpenMeteoWeather(config.weather_timeout_seconds)
    report_service = ReportService(database, config, predictor, weather)
    recovery_service = RecoveryService(database, config, predictor, report_service)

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
            with database.connect() as conn:
                conn.execute("SELECT 1").fetchone()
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
    app.state.recovery_service = recovery_service

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(config.cors_origins),
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )
    app.mount("/uploads", StaticFiles(directory=str(config.upload_dir)), name="uploads")

    dist_dir = PROJECT_ROOT / "dist"
    index_html = dist_dir / "index.html"

    @app.get("/", tags=["Health"], summary="Backend service information")
    def root(request: Request):
        # Always serve the SPA for browser navigation (including hard-refresh,
        # back/forward, and direct URL entry). Fall back to JSON only when
        # dist/index.html is not built yet (dev-only scenario).
        if index_html.is_file():
            return FileResponse(index_html)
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
            test_query = "SELECT COUNT(*) FROM reports LIMIT 1"
            with database.connect() as conn:
                conn.execute(test_query).fetchone()
            database_writable = True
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
            "areas": list(config.areas),
        }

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
    ):
        if (latitude is None) != (longitude is None):
            raise HTTPException(
                status_code=422,
                detail="Latitude and longitude must be supplied together.",
            )
        file_path = await _save_validated_image(image, config)
        try:
            return await run_in_threadpool(
                report_service.create_smartphone_report,
                file_path,
                latitude,
                longitude,
                area,
                timestamp,
            )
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
    ):
        return database.list_reports(area=area, input_channel=input_channel, limit=limit)

    @app.get(
        "/api/reports/{report_id}",
        response_model=ReportResponse,
        tags=["Reports"],
        summary="Get one report",
    )
    def get_report(report_id: int):
        report = database.get_report(report_id)
        if not report:
            raise HTTPException(status_code=404, detail="Report not found.")
        return report

    @app.get(
        "/api/map/reports",
        tags=["Map data"],
        summary="Return privacy-preserving area aggregates",
        description="Returns only configured area aggregates, rounded centroids, counts, and risk. No report or farm identifiers are returned.",
    )
    def map_reports():
        reports = database.list_reports(limit=5000)
        recent_cutoff = (
            datetime.now(timezone.utc) - timedelta(days=config.risk_window_days)
        ).isoformat()
        recent_reports = database.recent_reports(None, recent_cutoff)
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
            return handle_ussd(
                payload.model_dump(),
                request.app.state.settings,
                request.app.state.database,
                request.app.state.report_service,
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
            return handle_ivr(
                payload.model_dump(),
                request.app.state.settings,
                request.app.state.database,
                request.app.state.report_service,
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

    @app.post(
        "/api/cases",
        response_model=CaseCreateResponse,
        status_code=status.HTTP_201_CREATED,
        tags=["Recovery"],
        summary="Start a plant recovery tracking case with an initial photo",
    )
    async def create_recovery_case(
        image: UploadFile = File(..., description="Initial rose photo for the plant/branch"),
        problem: str | None = Form(default=None, max_length=40),
        area: str | None = Form(default=None, max_length=100),
        new_spots: bool = Form(default=True),
        infected_parts_removed: bool = Form(default=False),
        actions_taken: str | None = Form(default=None, max_length=1000),
        note: str | None = Form(default=None, max_length=500),
        taken_at: str | None = Form(default=None, max_length=40),
    ):
        file_path = await _save_validated_image(image, config)
        try:
            return await run_in_threadpool(
                recovery_service.create_case,
                file_path,
                problem,
                area,
                new_spots,
                infected_parts_removed,
                actions_taken,
                note,
                taken_at,
            )
        except ValueError as exc:
            file_path.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception:
            file_path.unlink(missing_ok=True)
            logger.exception("Recovery case could not be created.")
            raise HTTPException(
                status_code=500,
                detail="Recovery case could not be created. Please try again.",
            )

    @app.post(
        "/api/cases/{code}/checkins",
        response_model=CaseResponse,
        status_code=status.HTTP_201_CREATED,
        tags=["Recovery"],
        summary="Add a follow-up check-in photo to a recovery case",
    )
    async def add_recovery_checkin(
        code: str,
        image: UploadFile = File(..., description="Follow-up photo of the same plant/branch"),
        new_spots: bool = Form(default=False),
        infected_parts_removed: bool = Form(default=False),
        actions_taken: str | None = Form(default=None, max_length=1000),
        note: str | None = Form(default=None, max_length=500),
        taken_at: str | None = Form(default=None, max_length=40),
        secret: str | None = Form(default=None, max_length=128),
        x_case_secret: str | None = Header(default=None, alias="X-Case-Secret"),
    ):
        file_path = await _save_validated_image(image, config)
        resolved_secret = x_case_secret or secret
        try:
            return await run_in_threadpool(
                recovery_service.add_checkin,
                code.strip().upper(),
                file_path,
                new_spots,
                infected_parts_removed,
                actions_taken,
                note,
                taken_at,
                resolved_secret,
            )
        except CaseNotFoundError as exc:
            file_path.unlink(missing_ok=True)
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except CaseSecretInvalidError as exc:
            file_path.unlink(missing_ok=True)
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except ValueError as exc:
            file_path.unlink(missing_ok=True)
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception:
            file_path.unlink(missing_ok=True)
            logger.exception("Recovery check-in could not be stored.")
            raise HTTPException(
                status_code=500,
                detail="Recovery check-in could not be stored. Please try again.",
            )

    @app.get(
        "/api/cases/{code}",
        response_model=CaseResponse,
        tags=["Recovery"],
        summary="Get a recovery case and healing progress",
    )
    def get_recovery_case(code: str):
        try:
            return recovery_service.get_case(code.strip().upper())
        except CaseNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @app.delete(
        "/api/cases/{code}",
        response_model=CaseDeleteResponse,
        tags=["Recovery"],
        summary="Delete a recovery case and its uploaded images (owner secret required)",
    )
    def delete_recovery_case(
        code: str,
        secret: str | None = Query(default=None, max_length=128),
        x_case_secret: str | None = Header(default=None, alias="X-Case-Secret"),
    ):
        resolved_secret = x_case_secret or secret
        try:
            return recovery_service.delete_case(code.strip().upper(), resolved_secret)
        except CaseNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except CaseSecretMissingError as exc:
            raise HTTPException(status_code=401, detail=str(exc)) from exc
        except CaseSecretInvalidError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc

    @app.get(
        "/api/admin/recovery-summary",
        response_model=RecoverySummaryResponse,
        tags=["Recovery"],
        summary="Return anonymous aggregate recovery metrics for managers",
    )
    def get_recovery_summary():
        return recovery_service.get_summary()

    # ── TTS endpoint ──────────────────────────────────────────────────────────
    # Serves audio for the IVR voice conversation panel.
    # English: uses pyttsx3 (Windows SAPI / macOS NSS / Linux espeak).
    # Kinyarwanda: returns {"available": false} until Kinya-Flex is configured.
    #
    # To enable Kinya-Flex TTS:
    #   1. Install: pip install torch torchaudio librosa soundfile
    #              pip install git+https://github.com/c4ir-rw/ac-ai-models.git#subdirectory=DeepKIN-AgAI
    #   2. Download model weights from https://huggingface.co/C4IR-RW/kinya-flex-tts
    #      and set FLORAGUARD_KINYA_TTS_MODEL=/path/to/kinya_flex_tts_base_trained.pt
    #   3. Restart the backend — the endpoint will serve audio/wav for rw requests.
    # ─────────────────────────────────────────────────────────────────────────
    import os as _os, io as _io, tempfile as _tempfile
    from pydantic import BaseModel as _BM

    class _TTSRequest(_BM):
        text: str
        lang: str = "en"

    kinya_tts_model_path = _os.getenv("FLORAGUARD_KINYA_TTS_MODEL", "")
    _kinya_tts = None
    if kinya_tts_model_path:
        try:
            import torch as _torch
            import torchaudio as _torchaudio
            from deepkin.data.kinya_norm import text_to_sequence as _t2s
            from deepkin.models.flex_tts import FlexKinyaTTS as _FKTTS
            from deepkin.modules.tts_commons import intersperse as _intersperse
            _device = _torch.device("cpu")
            _kinya_tts = _FKTTS.from_pretrained(_device, kinya_tts_model_path)
            _kinya_tts.eval()
            logger.info("Kinya-Flex TTS loaded from %s", kinya_tts_model_path)
        except Exception as _e:
            logger.warning("Kinya-Flex TTS could not be loaded: %s", _e)
            _kinya_tts = None

    @app.post("/api/tts", tags=["TTS"], summary="Text-to-speech audio endpoint")
    async def tts_endpoint(req: _TTSRequest):
        from fastapi.responses import Response
        text = (req.text or "").strip()
        if not text:
            raise HTTPException(status_code=422, detail="text is required")

        if req.lang == "rw":
            if _kinya_tts is None:
                return {"available": False,
                        "reason": "Kinya-Flex TTS not configured. Set FLORAGUARD_KINYA_TTS_MODEL."}
            try:
                import torch as _torch, torchaudio as _torchaudio, io as _io
                from deepkin.data.kinya_norm import text_to_sequence as _t2s
                from deepkin.modules.tts_commons import intersperse as _intersperse
                seq = _intersperse(_t2s(text, norm=True), 0)
                audio_data = _kinya_tts(seq, 0)  # speaker_id=0 (Female 1)
                buf = _io.BytesIO()
                _torchaudio.save(buf, audio_data, 24000, format="wav")
                return Response(content=buf.getvalue(), media_type="audio/wav")
            except Exception as exc:
                logger.error("Kinya-Flex inference failed: %s", exc)
                return {"available": False, "reason": str(exc)}

        # English — pyttsx3
        try:
            import pyttsx3 as _p3, wave as _wave
            with _tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
                tmp = tf.name
            engine = _p3.init()
            # Pick an English voice explicitly
            voices = engine.getProperty("voices")
            en_voice = next((v for v in voices if "english" in (v.name or "").lower()), None)
            if en_voice:
                engine.setProperty("voice", en_voice.id)
            engine.setProperty("rate", 160)
            engine.save_to_file(text, tmp)
            engine.runAndWait()
            with open(tmp, "rb") as f:
                wav_bytes = f.read()
            _os.unlink(tmp)
            if len(wav_bytes) < 44:
                raise ValueError("empty wav output")
            return Response(content=wav_bytes, media_type="audio/wav")
        except Exception as exc:
            logger.warning("pyttsx3 TTS failed: %s", exc)
            # Fall back to JSON — frontend will use browser SpeechSynthesis
            return {"available": False, "reason": str(exc)}

    if index_html.is_file():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend_assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            normalized = full_path.lstrip("/")
            if (
                normalized == "api"
                or normalized.startswith("api/")
                or normalized == "uploads"
                or normalized.startswith("uploads/")
                or normalized in {"docs", "redoc", "openapi.json"}
            ):
                raise HTTPException(status_code=404, detail="Not found.")
            candidate = (dist_dir / normalized).resolve()
            if (
                normalized
                and str(candidate).startswith(str(dist_dir.resolve()))
                and candidate.is_file()
            ):
                return FileResponse(candidate)
            return FileResponse(index_html)

    return app


app = create_app()
