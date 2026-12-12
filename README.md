# FloraGuard — Integrated Full-Stack Build

FloraGuard helps Rwandan flower growers report rose problems (smartphone photo,
USSD or IVR), see community-level outbreak risk, and follow one plant's
recovery over time with photo check-ins. This repository is the single
integrated application: React frontend, FastAPI backend, SQLite storage, and
the trained rose-problem image classifier with its dataset tooling.

Integration branch: `integration/full-merge` (merges `origin/main`,
`origin/master`, `origin/final-integration` via main, and `origin/AIandData`,
plus the monitoring logic preserved from local branch
`feature/plant-health-monitoring` commit `4c65a1f`).

## What FloraGuard does

- Grower uploads a rose photo → backend validates it → trained model predicts
  one of 7 classes (`black_spot`, `downy_mildew`, `grey_mould`, `healthy`,
  `powdery_mildew`, `spider_mite`, `thrips`) with a real confidence score.
- Low-confidence or unavailable AI returns `uncertain` with no fabricated
  confidence; the report is still stored.
- Reports feed an area-level risk engine; high risk creates a deduplicated
  alert with preventive guidance (no SMS is claimed delivered — none is sent).
- Open-Meteo weather enriches risk when coordinates are configured; failures
  degrade gracefully.
- USSD and IVR provider-independent endpoints plus an in-app Channel Simulator
  (no real telecom integration is claimed).
- Recovery Tracker: start a case from a photo, add check-ins, see a prototype
  healing estimate (clearly labelled), monitoring direction-of-change
  (IMPROVING / STABLE / WORSENING / UNKNOWN), possible-resolution and
  expert-review flags, and localized advice in English and Kinyarwanda.
- Anonymous area aggregates only: map endpoints never expose GPS coordinates.

Scope honesty: the trained model classifies rose plant health problems
(leaf/flower images from the documented Mendeley rose dataset). It is not a
general bouquet/flower-type classifier; see "AI model" below.

## Project structure

```
backend/            FastAPI app (app/, tests/, requirements.txt, .env.example)
  app/main.py       routes & app factory (lifespan, health, reports, USSD/IVR,
                    cases, recovery summary, static uploads)
  app/channels.py   USSD/IVR session state machines
  app/services.py   report + recovery services (prediction, weather, storage)
  app/predictor.py  backend-side predictor adapter & output validation
  app/monitoring.py monitoring direction/streak logic (from commit 4c65a1f)
  app/recovery.py   healing estimate, status, reliability, progress payload
  app/database.py    SQLite schema (reports, weather, risk, alerts, ivr,
                    treatment_cases, case_checkins) + optional DB URL handling
src/                React (Vite) frontend: grower + dashboard suites, i18n
src/i18n/           en.json / rw.json translations
models/             trained model versions (weights, metadata, evaluation)
data/rose/          dataset source images, manifests, splits
scripts/            dataset/training utilities + i18n maintenance script
tests/              AI/data pipeline tests (predictor contract, splits, tools)
dataset_tools.py    dataset validation/split tooling (class list lives here)
train_model.py      versioned training entry point
predictor.py        root AI predictor used by the backend (loads models/)
severity.py         prototype visible-damage severity estimation
```

## Prerequisites (Windows, VS Code)

- Python 3.11 or 3.12 for the full AI stack. (Observation from the
  integration machine: TensorFlow's wheel installs under Python 3.14, but its
  native DLL failed to initialize at runtime — install the latest Microsoft
  Visual C++ Redistributable (x64) and prefer Python 3.11/3.12 for AI work.)
  The backend itself runs on 3.14. One venv per purpose is fine.
- Node.js 18+ and npm (frontend).
- Internet access is needed only for: Open-Meteo weather (optional),
  package installation, and model hosting if deployed online.

## Backend setup and startup (PowerShell)

```powershell
cd C:\path\to\FloraGuard
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env   # then edit values as needed
.\.venv\Scripts\python -m uvicorn backend.app.main:app --reload --port 8000
```

Health check: open http://localhost:8000/api/health — it reports service,
database, and AI availability honestly.

### Environment variables (backend/.env)

Copy `backend/.env.example`. Key variables:

| Variable | Meaning |
|---|---|
| `FLORAGUARD_DATABASE_PATH` | SQLite file path (default `backend/data/floraguard.db`) |
| `FLORAGUARD_DATABASE_URL` | Optional explicit URL; SQLite honoured, MySQL fails fast with a clear message (see Database status) |
| `FLORAGUARD_UPLOAD_DIR` | Upload directory |
| `FLORAGUARD_AREAS` | Coarse area names used across channels |
| `FLORAGUARD_AREA_COORDINATES` | Optional `Area:lat,lon` pairs for weather |
| `FLORAGUARD_AI_ENABLED` | `false` until the model is approved for use |
| `FLORAGUARD_PREDICTOR` | `predictor:predict_image` to use the trained model |
| `FLORAGUARD_MODEL_PATH` | Optional explicit model file (else `models/active_model.json`) |
| `FLORAGUARD_CONFIDENCE_THRESHOLD` | Low-confidence → `uncertain` (default 0.60) |
| `FLORAGUARD_CORS_ORIGINS` | Allowed browser origins |

Never commit `.env`; only `.env.example` is tracked.

### Enabling real AI predictions

1. Keep `models/` artifacts present (`floraguard_v2.keras`, its metadata, and
   `active_model.json`, all included in this branch).
2. Install AI requirements into a Python 3.11/3.12 venv:
   `python -m pip install -r requirements.txt` (TensorFlow, NumPy, Pillow).
3. In `backend/.env` set:
   `FLORAGUARD_AI_ENABLED=true`
   `FLORAGUARD_PREDICTOR=predictor:predict_image`
4. Start the backend from the repository root so `predictor.py`,
   `dataset_tools.py`, and `models/` resolve.

With AI disabled or the model missing, uploads still succeed and are stored
with `ai_status: unavailable` and no invented confidence.

## Frontend setup and startup

```powershell
cd C:\path\to\FloraGuard
npm install
npm run dev     # http://localhost:5173, proxies /api to the backend
```

Production build: `npm run build` (output in `dist/`). Set
`VITE_API_BASE_URL` when serving the build against a remote backend.

## Database status

- SQLite is the implemented, tested storage. All tables are created on
  startup (`CREATE TABLE IF NOT EXISTS`); existing data is never dropped.
- MySQL: configuration plumbing exists (`FLORAGUARD_DATABASE_URL`), but the
  SQLAlchemy/MySQL data layer is not implemented in this release; a MySQL URL
  intentionally raises a clear startup error instead of silently breaking.
  Migration path: introduce SQLAlchemy models mirroring
  `backend/app/database.py`'s schema, add `pymysql`, and add Alembic
  migrations. No MySQL server was available here, so no MySQL run is claimed.

## AI model and dataset (facts only)

- Active pointer: `models/active_model.json` → `floraguard_v2.keras`
  (MobileNetV2 transfer learning, 224×224 input, ImageNet base frozen).
- Classes (from `models/floraguard_v2_metadata.json`): `black_spot`,
  `downy_mildew`, `healthy`, `powdery_mildew`, `spider_mite`, `thrips`,
  `grey_mould`. The predictor validates each version's own metadata class
  order before use.
- Split sizes recorded in metadata: train 347 / validation 247 / test 254
  (dataset version `rose-data-2`, group-aware split per `split_manifest.csv`).
- Held-out test metrics recorded by the team in
  `models/floraguard_v2_evaluation.json`: accuracy 0.877953; per-class
  precision/recall/F1 and confusion matrix are in that file (e.g. thrips
  F1 0.91358, grey_mould F1 0.969072, black_spot F1 0.763636). These are the
  training team's recorded artifacts on the stated held-out split — treat
  them as project-recorded evaluation, not an independent re-audit.
- Dataset source (from `data/rose/source_manifest.csv`): "Multifaceted Rose
  Leaf Disease Dataset for AI-Driven Plant Pathology v3" (MD Hasan Ahmad,
  Mendeley Data, https://data.mendeley.com/datasets/8jtfk9szbg/3), CC BY 4.0,
  with per-image checksums, review flags, and licence columns in the manifest.
- Dataset scope is rose plant health imagery (leaves and plants). A general
  bouquet/flower-type classifier is not part of this release; if that becomes
  a requirement it needs new labelled data and a new model version.
- Tooling: `dataset_tools.py` (validation, duplicates, group-aware splits),
  `train_model.py` (versioned training, never overwrites a version),
  `activate_model.py` (switch `active_model.json`), `severity.py`
  (prototype visible-damage estimation), `scripts/apply_rw_translations.py`
  (Kinyarwanda maintenance).

## API overview

`GET /api/health` · `POST/GET /api/reports` · `GET /api/reports/{id}` ·
`GET /api/risk` · `GET /api/alerts` · `GET /api/map/reports` ·
`POST /api/ussd` · `POST /api/ivr` · `POST /api/cases` ·
`POST /api/cases/{code}/checkins` · `GET/DELETE /api/cases/{code}` ·
`GET /api/admin/recovery-summary` · uploaded images served from the backend.

Interactive docs: http://localhost:8000/docs (FastAPI OpenAPI).

## Testing

Backend suite (from repository root, backend venv):

```powershell
cd backend
..\.venv\Scripts\python -m pytest tests -q
```

Covers health, report creation, upload validation (MIME/signature/size),
AI-unavailable and low-confidence behaviour, risk engine, weather failure
paths, alert deduplication, USSD/IVR flows, map/risk aggregation, recovery
tracker, and monitoring direction/streak rules (`tests/test_monitoring.py`).

AI/data pipeline contract tests (no model download needed; they stub the
model): from the repository root run
`python -m pytest tests -q` in the AI venv.

Frontend: `npm run lint` and `npm run build`.

## Languages

English and Kinyarwanda UI translations (`src/i18n/en.json`, `rw.json`).
The remaining 126 Kinyarwanda `TODO-native-review` placeholders were filled
in this integration (script: `scripts/apply_rw_translations.py`); a native
speaker review is still recommended. The model itself is language-agnostic
image classification — it does not "understand" Kinyarwanda; translations
cover application text, advice, and guidance only.

## Demo data

`backend/app/seed_demo.py` exists for clearly labelled demonstration
records; any seeded row is flagged (`is_sample`) and surfaced as sample data
in API responses so it is never presented as real community data. Demo
predictions are never fabricated: without the model, statuses say
`unavailable`.

## Deployment notes (free options)

- Recommended for presentation: run locally as above (backend + frontend).
- Free hosting sketch (no charges, no paid APIs):
  - Frontend: Vercel/Netlify free tier — build `npm run build`, set
    `VITE_API_BASE_URL` to the backend URL.
  - Backend: Render free web service — repo root, start command
    `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`, add the
    `FLORAGUARD_*` environment variables, attach a small persistent disk for
    `backend/data` (SQLite + uploads).
  - The 9.3 MB `.keras` weights fit free tiers; TensorFlow startup memory is
    the practical constraint on free plans — if the free instance cannot host
    it, run AI locally and keep the deployed backend reporting
    `ai_available: false` honestly.
  - Weather uses Open-Meteo (no key). USSD/IVR remain simulator-level until a
    telecom provider is integrated; SMS delivery is recorded as skipped unless
    a provider confirms delivery.
- Redeploy: push to the deployed branch or click "Redeploy" on the service;
  apply the same environment variables.

## Known limitations

1. MySQL data layer not implemented (see Database status).
2. Live TensorFlow inference could not be executed on the integration machine:
   the wheel installs, but the native DLL fails to initialize (`DllMain`
   returned false). Smallest fixes: install the latest Microsoft Visual C++
   Redistributable (x64), or run the AI venv on Python 3.11/3.12. Until then
   the backend correctly reports `ai_model: unavailable` and stores reports
   with an explicit uncertain status instead of inventing predictions.
3. USSD/IVR are provider-independent simulators; no telecom integration yet.
4. Healing percent and severity fractions are labelled prototype visual
   estimates, not expert measurements.
5. Recovery "possibly resolved" is never reported as confirmed recovery.
6. Kinyarwanda strings are machine-reviewed translations pending native
   review.
7. Weather/risk quality depends on optional coordinates configuration.
