# FloraGuard backend

This is the backend and prototype risk service for FloraGuard. It is a FastAPI application with SQLite storage, connected to the web and mobile clients through its existing API. Report review decisions, reviewer accounts, and sessions are persisted in the same database. The root AI predictor remains disabled unless `FLORAGUARD_AI_ENABLED=true` and a predictor is configured.

## What exists in the project

The project also includes a root-level AI/data pipeline. Its `predictor.py` exposes the backend callable, while model weights and real rose images must be supplied, reviewed, and activated separately. The frontend calls this backend for reports, map aggregates, and alerts; no synthetic fallback is used if the API is unavailable.

## Architecture

- `app/main.py` — FastAPI application, multipart validation, role-protected report/image routes, CORS, and API routes.
- `app/database.py` — SQLite schema and repository operations for reports, reviewer accounts/sessions, weather observations, risk results, alerts, and IVR sessions.
- `app/predictor.py` — validated adapter for the optional root `predictor.py`.
- `app/weather.py` — Open-Meteo current weather client; missing coordinates or provider failures return unavailable values.
- `app/risk_engine.py` — transparent rule-based, shared area/proximity risk score.
- `app/services.py` — single report-processing path for photo reports and user observations; alert generation.
- `app/channels.py` — provider-independent USSD menu and IVR keypad workflows.
- `app/seed_demo.py` — opt-in synthetic sample data.
- `tests/` — API and integration tests using temporary SQLite databases and mocked external services.

### User-reported vs. AI-detected

| Channel | Problem source | `predicted_problem` | `reported_problem` | Confidence | Image |
|---|---|---|---|---|---|
| Smartphone | Member 1 model, when configured | AI output, hidden until confirmed | `null` | Model output or `null` when unavailable | Required |
| USSD | User menu selection | `null` | User observation, hidden until confirmed | Always `null` | Not available |
| IVR | User keypad selection | `null` | User observation, hidden until confirmed | Always `null` | Not available |

Every report response includes `input_channel`, `ai_status`, `is_sample`, and review metadata so consumers can preserve these distinctions. A missing model is stored as uncertain with null confidence, but disease labels remain hidden until a reviewer confirms the report; the backend does not invent a prediction.

## Persistent report review

Reports are stored with `review_status` set to `pending`. Disease labels are withheld from API responses until a report is `confirmed`; dismissed and pending reports do not contribute to area risk or alerts. Confirming a report recalculates its area's risk from confirmed reports only and stores any resulting alert. Review decisions are durable across clients, refreshes, and backend restarts.

On the first startup after upgrading, existing database reports receive the `pending` status; prior browser-only demo decisions are not imported.

Report list/detail reads, uploaded-image retrieval, and IVR call history require an administrator or reviewer bearer session. These endpoints use `private, no-store` responses, and the PWA service worker does not cache them. Images are served only through `GET /api/reports/{id}/image`; there is no public `/uploads` mount. Report submission and USSD/IVR callbacks remain available without a farmer account. Public farmer registration is not implemented; anonymous submissions can only be viewed by authenticated reviewers/admins. Map aggregates and confirmed-report alerts remain shared community information.

Configure both `FLORAGUARD_ADMIN_USERNAME` and `FLORAGUARD_ADMIN_PASSWORD` in `backend/.env` to create the initial administrator on startup. The username must be 3–64 letters, digits, dots, underscores, or hyphens; the password must be at least 12 characters. Keep credentials private and do not commit them. Bootstrap creates the administrator once; changing these environment values does not rotate an existing account's password. An administrator can create, list, deactivate, and reactivate reviewers from Settings. Deactivation revokes that reviewer's active sessions. Reviewer password reset is not implemented. Web and mobile reviewer clients use bearer authentication; the mobile client stores its token with Expo SecureStore.

Authentication endpoints:

- `POST /api/auth/login` — exchange username/password for an opaque bearer session token (12-hour expiry).
- `GET /api/auth/me` — retrieve the current authenticated user.
- `POST /api/auth/logout` — revoke the current token.
- `POST /api/auth/reviewers` — administrator-only reviewer account creation.
- `GET /api/auth/reviewers` — administrator-only reviewer listing.
- `PATCH /api/auth/reviewers/{id}` — administrator-only activation/deactivation; deactivation revokes sessions.
- `GET /api/reports`, `GET /api/reports/{id}`, and `GET /api/reports/{id}/image` — reviewer/admin-only.
- `GET /api/telephony/calls` — reviewer/admin-only because call records may contain caller metadata.
- `PATCH /api/reports/{id}/review` — reviewer/admin-only; body is `{"review_status":"confirmed"}` or `{"review_status":"dismissed"}`. Repeating the current status is idempotent.

## Run locally (Windows PowerShell)

Python 3.10+ is required.

```powershell
# Run from the FloraGuard project root
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
python -m uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Open `http://127.0.0.1:8000/docs` for interactive OpenAPI documentation and `http://127.0.0.1:8000/api/health` for service health.

The Uvicorn command is run from the project root so `predictor:predict_image` can be imported when enabled. To train or run the AI model, use Python 3.11 and install the separate root `requirements.txt`; see the root [`AI_INTEGRATION.md`](../AI_INTEGRATION.md). Do not enable the predictor until a model has been trained and activated.

The SQLite database and validated uploads are stored under `backend/data/` by default. These runtime files are ignored by Git.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `FLORAGUARD_DATABASE_PATH` | `backend/data/floraguard.db` | SQLite database path |
| `FLORAGUARD_UPLOAD_DIR` | `backend/data/uploads` | Uploaded images |
| `FLORAGUARD_AREAS` | `Gishari Flower Park` | Comma-separated allowed USSD/IVR areas |
| `FLORAGUARD_AREA_COORDINATES` | empty | Optional, operator-verified area centroids (`Area:lat,lon;Area2:lat,lon`) for area-only weather/map context |
| `FLORAGUARD_USSD_CODE` | `*XXX#` | Placeholder only; no real telecom code is assumed |
| `FLORAGUARD_CONFIDENCE_THRESHOLD` | `0.60` | Predictions below this value become `uncertain` |
| `FLORAGUARD_RISK_WINDOW_DAYS` | `7` | Recent-report window |
| `FLORAGUARD_RISK_RADIUS_KM` | `5` | Proximity threshold when GPS is available |
| `FLORAGUARD_RISK_MEDIUM_THRESHOLD` | `30` | Minimum score classified MEDIUM |
| `FLORAGUARD_RISK_HIGH_THRESHOLD` | `65` | Minimum score classified HIGH |
| `FLORAGUARD_MAX_IMAGE_SIZE_MB` | `10` | Upload limit |
| `FLORAGUARD_WEATHER_TIMEOUT_SECONDS` | `4` | Weather request timeout |
| `FLORAGUARD_AI_ENABLED` | `false` | Master diagnosis gate; only enable after expert review, class coverage, grouping, and model evaluation |
| `FLORAGUARD_PREDICTOR` | empty | Callable import path; after approval and model activation, use `predictor:predict_image` |
| `FLORAGUARD_CORS_ORIGINS` | localhost Vite origins | Comma-separated allowed frontend origins |

Area coordinates must be supplied by the deployment team; none are guessed or bundled.

## Smartphone workflow

`POST /api/reports` accepts `multipart/form-data`:

```text
image: <JPEG, PNG, or WebP>
latitude: -1.9       (optional; supply with longitude)
longitude: 29.8      (optional; supply with latitude)
area: Gishari Flower Park  (optional; defaults to the first configured area)
timestamp: 2026-11-24T08:30:00Z  (optional ISO-8601)
```

The backend validates type, signature, and size; saves the image with a generated name; calls the predictor adapter; obtains weather when coordinates are available; evaluates recent same-area/nearby reports; stores the report and analysis; and creates an alert when the rule engine returns `HIGH`. Weather failure or missing model does not block storing the report.

Example response:

```json
{
  "id": 1,
  "input_channel": "SMARTPHONE",
  "image_url": "/api/reports/1/image",
  "image_available": true,
  "ai_status": "unavailable",
  "predicted_problem": null,
  "reported_problem": null,
  "problem": null,
  "severity": "unknown",
  "confidence": null,
  "area": "Gishari Flower Park",
  "weather_status": "unavailable",
  "temperature": null,
  "humidity": null,
  "risk_level": "LOW",
  "risk_score": 0,
  "risk_reasons": ["No recent concentration of similar reports was found."],
  "alert_generated": false,
  "is_sample": false,
  "review_status": "pending",
  "reviewed_at": null,
  "reviewed_by": null
}
```

Member 1 can expose a Python callable such as:

```python
def predict_image(image_path: str) -> dict:
    return {
        "problem": "spider_mite",
        "severity": "medium",
        "confidence": 0.87,
    }
```

Keep `FLORAGUARD_AI_ENABLED=false` until every required class has expert-reviewed labels, enough independent plant/session groups, and the trained model has been evaluated and approved. Only then set it to `true` and configure `FLORAGUARD_PREDICTOR=your_package.your_module:predict_image`. A configured predictor is ignored while the gate is false. Accepted problem values: `healthy`, `spider_mite`, `thrips`, `powdery_mildew`, `downy_mildew`, `grey_mould`, `black_spot`, `uncertain`. Severity values: `low`, `medium`, `high`, `unknown`. Confidence must be numeric from 0 to 1 or `null`. The adapter validates output and applies the configured confidence threshold. Invalid model output is logged and stored as uncertain, rather than fabricated.

## USSD workflow

`POST /api/ussd` accepts the provider's session id and cumulative menu text. The telecom adapter only needs to map its callback fields to this provider-independent shape:

```json
{"session_id":"provider-session-123","text":"1*1*2*1"}
```

Menu: `1` report; `2` check area risk; `3` latest alert; `4` help. A report selects problem, severity, then configured area. The response follows `CON ...` / `END ...` conventions. USSD entries use `reported_problem`, have `confidence: null`, and never invoke the vision model.

## IVR workflow

`POST /api/ivr` accepts one keypad event per call:

```json
{"session_id":"provider-call-123"}
{"session_id":"provider-call-123","digit":"1"}
```

The backend stores minimal call state in SQLite (no caller phone number). The provider adapter reads the returned prompt/state and plays it; each subsequent DTMF event is posted with the same session id. Users can file an observation or hear the latest alert/area risk. IVR observations use the same report service and risk engine as smartphone and USSD reports.

### Africa's Talking setup

1. Create an Africa's Talking account, enable Voice, and purchase or configure an approved voice number.
2. Copy `backend/.env.example` to `backend/.env`.
3. Set `AFRICASTALKING_USERNAME`, `AFRICASTALKING_API_KEY`, and `AFRICASTALKING_VOICE_NUMBER`.
   If your account requires an application name, set `AFRICASTALKING_APPLICATION_NAME`.
4. Deploy the backend to a publicly reachable HTTPS URL.
5. Set the Africa's Talking incoming voice callback to `https://YOUR-HOST/api/telephony/africastalking/voice`.
6. Optionally set `FLORAGUARD_IVR_CALLBACK_URL` to the public callback URL and `FLORAGUARD_IVR_WEBHOOK_TOKEN` to a random secret. If the token is set, send it as `X-FloraGuard-Token` or `?token=...`.
7. Set `FLORAGUARD_IVR_TTS_ENABLED=true` only after verifying spoken XML responses with your account. The callback currently uses English TTS and Kinyarwanda text is a menu fallback, not a claim of validated Kinyarwanda speech output.

Optional TTS variables:

- `AFRICASTALKING_VOICE_NAME` — provider voice name, if supported by the account.
- `FLORAGUARD_IVR_RW_TTS_LANGUAGE=rw-RW` — language code requested after Kinyarwanda selection. This is configured but not certified until tested with an actual call.

### Deployment verification

1. Deploy with an HTTPS callback URL.
2. Confirm `GET /api/health` reports database writes available.
3. Confirm `GET /api/telephony/status` lists no missing credentials.
4. Confirm `POST /api/telephony/africastalking/voice` returns `<Response>` XML.
5. Register the callback in Africa's Talking and make a real call.
6. Verify welcome audio, Kinyarwanda/English language selection, DTMF navigation, report persistence, and `/api/telephony/calls`.

The provider-independent `/api/ivr` and dashboard keypad simulator remain available for testing. They are not real telephone calls. Real call activation requires valid credentials, an approved number, and a public HTTPS callback.

### Exact Africa's Talking setup

Set these values only in `backend/.env` or the deployment secret store:

| Variable | Required for |
|---|---|
| `AFRICASTALKING_USERNAME` | Africa's Talking account/application username |
| `AFRICASTALKING_API_KEY` | Provider account API key; never place this in source or browser code |
| `AFRICASTALKING_VOICE_NUMBER` | Approved Africa's Talking voice number |
| `FLORAGUARD_IVR_CALLBACK_URL` | Public HTTPS callback, for example `https://api.example.rw/api/telephony/africastalking/voice` |
| `FLORAGUARD_IVR_WEBHOOK_TOKEN` | Shared callback secret sent as `X-FloraGuard-Token` or `token` |
| `AFRICASTALKING_VOICE_NAME` | Optional provider-supported TTS voice name |
| `FLORAGUARD_IVR_TTS_ENABLED=true` | Enable TTS XML generation after callback testing |
| `FLORAGUARD_IVR_RW_TTS_LANGUAGE=rw-RW` | Kinyarwanda language hint; actual device/provider support must be tested |

Configure the provider to call `/api/telephony/africastalking/voice` over HTTPS. If `FLORAGUARD_IVR_WEBHOOK_TOKEN` is set, every provider callback must include the secret. Callback event keys prevent duplicate provider events. No live call test is possible until credentials, an approved number, and a public endpoint are supplied by the deployment owner.

## Shared rule-based risk and alerts

The prototype risk engine combines recent confirmed same-problem report counts (18 points for 2, 30 for 3–4, 45 for 5+), reported severity (2/6/10 points by low/medium/high, capped at 20), proximity (10 points when several similar reports are within the configured radius), and problem/weather rules (15 points when conditions may favour the problem). Pending and dismissed reports never contribute. Confirming a report triggers area-risk recalculation; a `HIGH` result creates an alert available to smartphone/API, USSD, and IVR callers. Alert guidance is general; the backend does not provide pesticide instructions.

These are transparent prototype heuristics, not scientifically validated outbreak predictions. Weather context comes from Open-Meteo's current conditions when location coordinates are available. If Open-Meteo is down, the report is still saved and weather fields remain `null` with `weather_status: "unavailable"`.

## API reference for Member 3

All routes are under `/api`. Interactive request/response schemas are available at `/docs`.

| Method and URL | Purpose | Request | Main response |
|---|---|---|---|
| `POST /api/auth/login` | Sign in as administrator/reviewer | Username and password JSON | Bearer token and user |
| `GET /api/auth/me` | Get current signed-in user | Bearer token | User summary |
| `POST /api/auth/logout` | Revoke current session | Bearer token | 204 |
| `POST /api/auth/reviewers` | Create reviewer (admin only) | Username and password JSON | Reviewer summary |
| `GET /api/auth/reviewers` | List reviewers (admin only) | Bearer token | Reviewer summaries and active state |
| `PATCH /api/auth/reviewers/{id}` | Activate/deactivate reviewer (admin only) | Bearer token and `is_active` | Updated reviewer; deactivation revokes sessions |
| `POST /api/reports` | Submit smartphone photo and run prediction/risk | Multipart `image` required; optional coordinates, area, timestamp | Stored report, AI/weather/risk fields, `alert_generated` |
| `GET /api/reports` | List reports (reviewer/admin only) | Bearer token; optional `area`, `input_channel`, `limit` | Array of report records |
| `GET /api/reports/{id}` | Get one report (reviewer/admin only) | Bearer token and integer id | One report or 404 |
| `GET /api/reports/{id}/image` | Retrieve protected report image | Bearer token and integer id | Image bytes or 404 |
| `PATCH /api/reports/{id}/review` | Confirm/dismiss (reviewer/admin only) | Bearer token and `review_status` | Persisted report status |
| `GET /api/map/reports` | Coarse map aggregates | None | `{areas:[{area,latitude,longitude,risk_level,risk_score,problem,report_count}]}` |
| `GET /api/risk` | Recalculate area indicator | Optional `area`, `problem` query | Level, score, reasons, window, weather status, prototype notice |
| `GET /api/alerts` | List high-risk alerts | Optional `area`, `limit` | Alert array with guidance and delivery status |
| `POST /api/ussd` | Provider-independent USSD callback | `{"session_id":"...","text":"1*..."}` | `{"action":"continue/end","message":"CON/END ..."}` and report when submitted |
| `POST /api/ivr` | Provider-independent IVR/DTMF callback | `{"session_id":"...","digit":"1"}` | `{"action":"continue/end","state":"...","message":"..."}` |
| `GET /api/health` | Check API/database | None | API, database, AI availability, weather/risk mode |

Validation errors return 4xx JSON `detail`; storage failures return 500; database health failure returns 503. Invalid image MIME is 415, signature mismatch is 400, and oversize is 413. No credentials or telecom provider secrets are part of these APIs.

The map endpoint returns aggregates from confirmed reports only, with GPS centroids rounded to two decimal places. It omits report ids, farmer names, phone numbers, and exact farm coordinates. Report GET routes and image retrieval require a valid reviewer/admin bearer token; disease labels are redacted until confirmation.

## Sample data

Seed synthetic examples once:

```powershell
cd backend
python -m app.seed_demo
```

The generated areas are named `SAMPLE - ...`, every record has `is_sample: true`, and no farm identity, photo, coordinates, weather, or model confidence is fabricated. The seed includes low/medium/high cases and all three reporting channels. It is idempotent and will not add a second sample set when one already exists.

To include the synthetic areas in map results, set `FLORAGUARD_AREAS="SAMPLE - Low Risk,SAMPLE - Medium Risk,SAMPLE - High Risk"` in `backend/.env`; never relabel these records as actual Gishari observations.

## Tests

```powershell
cd backend
python -m pytest -q
```

The integration suite uses temporary SQLite databases and mocked model/weather dependencies; it does not call Open-Meteo or require Member 1's model.

## Graph RAG

Graph RAG is not implemented. It is intentionally deferred until the report, model, weather, shared-risk, channel, and alert flows are stable. Any future retrieval/LLM explanation must not determine or override the official rule-based risk level.

## Frontend connection

The React app's `src/api.js` uses the backend for reports, map aggregates,
alerts, and health status; it does not fall back to demo data when a request
fails. In development, `vite.config.js` proxies `/api` to
`http://127.0.0.1:8000`. When deploying the frontend and backend on separate
origins, set `VITE_API_BASE_URL` to the backend's `/api` URL and allow the
frontend origin in `FLORAGUARD_CORS_ORIGINS`.

The client normalizes `confidence`, `risk_reasons`, and `ai_status` at the API
boundary. If no model is configured, reports can still be saved, but their
AI status is unavailable and no diagnosis or confidence is fabricated.
USSD/IVR responses are self-reported and remain distinct from image-model
predictions.
