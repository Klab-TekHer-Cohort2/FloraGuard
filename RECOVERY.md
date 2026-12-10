# FloraGuard Recovery Tracker (`RECOVERY.md`)

The Recovery Tracker lets a grower follow one affected rose plant or branch over time using periodic photo check-ins (recommended every 3–7 days). It complements one-off area reporting by tracking visible symptom changes across check-ins.

> **Important honesty notice:** All recovery percentages, trend classifications, and visual severity measurements are **prototype heuristics**, not expert diagnoses or scientifically validated clinical assessments.

---

## 1. How Healing Percentage Is Computed

1. **Damage fraction (`damage_fraction`)**:
   - When the AI predictor is enabled, confident, and returns `visible_damage_fraction`, the backend preserves and stores that value (`backend/app/predictor.py`).
   - When the AI predictor is unavailable, uncertain (confidence below threshold), or omits `visible_damage_fraction`, the backend estimates `damage_fraction` using `severity.py:estimate_severity(image, case_problem)` against the **user-confirmed problem class** on the case. No confidence score is ever invented.
2. **Healing formula (`backend/app/recovery.py`)**:
   - Let `baseline` be the first check-in's `damage_fraction`, and `current` be the latest check-in's `damage_fraction`.
   - If `baseline < 0.01` (`DEFAULT_MIN_BASELINE`, i.e. < 1% visible damaged plant area), the backend sets `measurable = false` and returns **"Not enough damage to measure"** instead of a percentage.
   - Otherwise:
     ```text
     healing_percent = clamp(((baseline - current) / baseline) * 100, 0.0, 100.0)
     ```
   - The UI labels this honestly as: *"Visible damage reduced by X% since first photo"*.
   - If `current > baseline`, `healing_percent` clamps to `0%` and `damage_change_fraction` (`current - baseline`) is positive so worsening is reflected in the status and trend chart.

## 2. Status & Trend Rules

Status is computed deterministically in `backend/app/recovery.py:determine_status`:

- **`active`**: Fewer than 2 check-ins recorded.
- **`recovered`**: Only triggered when **all 3 of the most recent consecutive check-ins** satisfy every criterion:
  1. `damage_fraction < recovery_damage_threshold` (configurable via `FLORAGUARD_RECOVERY_THRESHOLD`, default `0.02`).
  2. `new_spots == false` (no new spots or fresh symptoms reported).
  3. If the AI model was available on that check-in, it read `healthy` or `low` severity (if the AI was unavailable, this criterion does not block recovery).
- **`worsening`**: Over the last 2–3 check-ins, damage increased by `>= 0.015`, or `new_spots` was reported without a meaningful reduction in damage.
- **`improving`**: Over the last 2–3 check-ins, damage decreased by `>= 0.015` with `new_spots == false` and no sharp rebound on the latest photo.
- **`stalled`**: Change across the last 2–3 check-ins remained within `±0.015` with no new spots.
- **`closed`**: Preserved if explicitly closed.

## 3. Reliability Assessment

`backend/app/recovery.py:assess_reliability` marks reliability as **`low`** (with explicit reason tags) whenever any of the following hold:
- `near_zero_baseline`: First photo had `< 0.01` visible symptom coverage.
- `ai_model_unavailable`: Any check-in had `ai_status != "available"`.
- `brightness_difference`: Mean luminance between first and latest photos differs by `> 45` (on a 0–255 scale).
- `colour_balance_difference`: Mean-subtracted RGB channel shift between first and latest photos exceeds `32`.

Otherwise reliability is marked **`moderate`** (never "high", because the underlying measurement is a colour-threshold heuristic).

## 4. Known Limitations & What Is Not Validated

- **Old lesions do not disappear:** On roses (for example, black spot or thrips scarring), damaged tissue on older leaves often stays scarred even after the plant stops getting sicker or grows healthy new shoots. Pruning infected leaves changes the visible pixel ratio in subsequent photos.
- **Lighting, shadows, and framing affect results:** Colour-based symptom estimation (`severity.py`) is sensitive to direct sun vs. shade, white balance, background soil/leaves, and camera distance.
- **Not agronomically validated:**
  - The `0.02` recovery threshold, `0.01` minimum baseline, `0.015` trend epsilon, and lighting shift thresholds are prototype engineering defaults, **not** field-calibrated or agronomist-validated cutoffs.
  - All cultural, sanitation, and monitoring advice in `backend/app/recovery_advice.py` is tagged `TODO-agronomist-review` and has **not** been signed off by a rose agronomist.
  - Kinyarwanda recovery UI strings in `src/i18n/rw.json` are tagged `TODO-native-review`.
  - No chemical product names, pesticide dosages, or guaranteed healing durations are provided; any chemical control decision is referred to a qualified agronomist or extension officer under local regulations.

## 5. Privacy & Security Decisions

- **No GPS, phone numbers, or farm names:** `treatment_cases` and `case_checkins` store only a coarse configured zone (`area`), never `latitude`/`longitude`, farm names, or farmer phone numbers.
- **Anonymous case codes & device-only owner secret:** Creating a case generates a random `case_code` (e.g. `FG-XXXXXX`) and a random 24-byte `secret`. Only a salted PBKDF2-HMAC-SHA256 hash (`secret_hash`) is stored in SQLite. The plaintext secret is returned once at creation and saved in the browser's `localStorage` (`fg_recovery_cases`, with a clear *"this device only"* notice).
- **Owner-authorized deletion:** `DELETE /api/cases/{code}` requires the owner secret via `X-Case-Secret` (or `secret` query parameter) and deletes both database rows and uploaded check-in image files from disk.
- **No risk inflation on follow-ups:** `POST /api/cases` creates one initial area report (coarse zone only) so community alerts/maps stay accurate. Follow-up check-ins (`POST /api/cases/{code}/checkins`) do **not** create extra area reports unless the AI model (when enabled and confident) detects a *different* disease/pest class.
- **Anonymous manager aggregates:** `GET /api/admin/recovery-summary` returns only aggregate counts, percentages, and median days to recovery — never case codes, secrets, images, or farm identifiers.

## 6. Design Decisions Recorded

- **User-confirmed problem on case start:** Because the AI classifier may be disabled (`FLORAGUARD_AI_ENABLED=false`) or uncertain, `POST /api/cases` accepts one of the 7 problem classes (`problem`) as user-confirmed (or uses the confident AI prediction when omitted). If AI is unavailable and no problem is supplied, it returns HTTP `422` instead of guessing.
- **Offline check-in queue:** Follow-up check-ins work offline by storing compressed images and answers in the browser's IndexedDB (`floraguard-offline` v2, `caseCheckins` store) and syncing automatically when connectivity returns. Starting a brand-new case requires connectivity so the server can issue a unique `case_code` and `secret`.
- **Single-port deployment for Colab/tunneling:** `backend/app/main.py` serves `dist/` (with SPA fallback) when `dist/index.html` exists while leaving `/api/*` and `/uploads/*` unaffected, and serves `index.html` at `/` only for browser `Accept: text/html` requests so API root checks continue returning JSON.
