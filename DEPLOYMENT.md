# FloraGuard — Free-Tier Deployment Guide

No paid services, APIs, or upgrades are required by this project. All steps
below use free tiers. Nothing here claims a deployment is live until the URLs
are opened and verified.

## 1. Backend (Render free web service)

1. Push branch `integration/full-merge` to GitHub (see README for commands).
2. On https://render.com sign in with GitHub (free account; no card).
3. New → Blueprint → select the FloraGuard repository and branch
   `integration/full-merge`; `render.yaml` at the repo root configures the
   service (Python 3.11.9, `pip install -r backend/requirements.txt`,
   `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT`, 1 GB disk at
   `/var/data` for SQLite + uploads).
4. Set the synced secret env vars in the Render dashboard:
   - `FLORAGUARD_CORS_ORIGINS` = your frontend URL(s), comma separated.
   - `FLORAGUARD_AI_ENABLED` = `true` only if you also complete step 5.
   - `FLORAGUARD_PREDICTOR` = `predictor:predict_image`.
5. AI on free hosting: TensorFlow (with Keras 3) must load the committed
   `.keras` weights (9.3 MB). If the free instance cannot initialize
   TensorFlow, leave AI disabled — the deployed health endpoint will honestly
   report `ai_model: unavailable` and reports will store `uncertain` results
   instead of fabricating predictions. Verified locally: TensorFlow 2.17.0 on
   Python 3.11 loads the model and returns real predictions; TensorFlow 2.15
   cannot load Keras-3 artifacts.
6. Verify: open `https://<service>.onrender.com/api/health` and expect
   `{"status":"healthy", "database":"connected", "database_writable":true}`.

## 2. Frontend (Vercel or Netlify free tier)

1. Import the same repository/branch.
2. Build command `npm run build`; output directory `dist`.
3. Env var: `VITE_API_BASE_URL` = `https://<service>.onrender.com/api`.
4. Verify the deployed page loads and the dashboard/recovery pages call the
   backend (browser network tab) successfully.

## 3. Database

SQLite on the attached disk is the supported deployment database. MySQL is not
implemented in this release; a MySQL DSN fails fast with a clear error. If a
managed MySQL instance is desired later, add SQLAlchemy models + Alembic and a
`FLORAGUARD_DATABASE_URL`; never commit credentials.

## 4. Redeploy / restart

- Render: service page → Manual Deploy → Deploy latest commit.
- Vercel/Netlify: redeploy the production branch, keeping the same env vars.
