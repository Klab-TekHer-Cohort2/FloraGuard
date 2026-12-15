# FloraGuard Final Readiness Report

**Report date:** 2026-12-15

## Executive result

FloraGuard is significantly more complete than before this verification, but it is **not ready for production users yet**.

The local application is suitable for controlled demonstrations and local workflow testing. Public deployment remains blocked by:

- PostgreSQL adapter and migration implementation
- Public HTTPS deployment
- Live Africa's Talking credentials and callback
- Expert approval and field validation of the AI model
- Android emulator or physical-device testing
- Java/Android SDK/EAS APK generation
- Production backup, monitoring, secret management, and recovery verification

## Feature status

| Feature | Status | Actual tests/evidence | Bugs fixed | Remaining requirements |
|---|---|---|---|---|
| Farmer accounts and history | **WORKING** | 69 Python 3.11 backend tests; farmer registration, report ownership, isolation, and idempotency tests passed. | Added farmer role, private history, owner isolation, and stable submission keys. | Public/browser and physical-device verification. |
| Offline drafts and web synchronization | **PARTIALLY WORKING** | Stable web IndexedDB submission keys and backend replay tests executed. | Added stable idempotency keys and synchronization retry handling. | Automatic reconnection testing on an emulator/real browser network transition; expire-session UX testing. |
| Mobile offline synchronization | **PARTIALLY WORKING** | Mobile typecheck passed; Expo 20/20 and Android export passed. | Added durable app-private drafts, reconnect sync, retry backoff, and draft status fields. | Real emulator closure/reopening, network disable/enable, and device workflow tests. |
| Mobile reviewer workflow | **PARTIALLY WORKING** | Mobile TypeScript and bundle export passed. | SecureStore sign-in, review actions, loading, success, and errors are implemented. | Emulator/physical Android testing and installable APK. |
| Android environment/APK | **NOT WORKING** | Checked Java, `JAVA_HOME`, Android SDK, `ANDROID_HOME`, `ANDROID_SDK_ROOT`, emulator, ADB, and EAS token: unavailable. | Android export profile and APK EAS profile already exist. | Install Java/SDK or Android Studio; configure EAS account/token; install APK and test device. |
| Real AI model/API | **PARTIALLY WORKING** | Direct TensorFlow v2 inference returned `powdery_mildew`, confidence `0.8843`. Python 3.11 API suite: 47 tests passed; 34 AI pipeline tests passed. | Real model API test was added; unsupported-image and unavailable-model behavior is covered. | Expert approval and independent field validation. Model is not an approved diagnosis engine. |
| AI unavailable/failure behavior | **WORKING** | 69 backend tests passed under Python 3.11; unavailable model, invalid output, low confidence, MIME, signature, and size failures are covered. | Backend stores uncertain/unavailable state instead of inventing predictions. | Live model service dependency testing outside the local process. |
| Voice/IVR | **PARTIALLY WORKING** | Callback XML, Kinyarwanda language hint, keypad, masking, and duplicate callback tests passed. | Callback authentication and duplicate-event handling exist. | Live Africa's Talking credentials, public HTTPS callback, telephone call, and provider TTS verification. |
| Production database | **NOT WORKING** | SQLite migration and 69-test persistence suite passed. | SQLite migrations include farmer ownership and idempotency. | PostgreSQL adapter/migrations not implemented; `DATABASE_URL` is rejected rather than silently accepted. |
| HTTPS and secure sessions | **PARTIALLY WORKING** | HTTPS enforcement and request-ID middleware tests passed. | Private/no-store responses, bearer authentication, HSTS response support, CORS, and rate limiting exist. | Public TLS deployment, trusted reverse-proxy verification, secure-cookie decision, and live intrusion testing. |
| Private reports/images | **WORKING** | Authorization, ownership isolation, outside-directory image rejection, and cache tests passed. | Protected `/reports`, `/reports/mine`, private image route, and call-history route. | Production storage permission and public reverse-proxy verification. |
| Review/risk/alerts | **WORKING** | Confirm/Dismiss, pending/dismissed exclusion, alert recalculation, and status persistence tests passed. | Database-backed status and confirmed-only recalculation. | Live weather/telecom notification delivery. |
| Web application | **WORKING** | 6 frontend tests, lint, and production build passed. | Farmer report page and API integration added. | Complete public browser workflow testing. |
| Mobile dependency security | **WORKING** | Mobile audit: 0 vulnerabilities after overriding `minimatch` to 11.0.13. Expo typecheck, Doctor, and Android export passed. | Safe compatible patch override removed the 3 moderate findings without upgrading Expo. | Re-run on future Expo dependency updates. |
| Monitoring/logging/backups | **PARTIALLY WORKING** | Health endpoint, request IDs, HSTS/HTTPS middleware, and backup script exist. | Added `X-Request-ID`, structured health output, HTTPS option, rate limiting, and backup PowerShell script. | Centralized logs/Sentry/Prometheus and verified restore procedure. |

## Actual test evidence

### Backend

- Python 3.11 virtual environment: **69 backend tests passed**
- Default Python 3.15 environment: **68 passed, 1 skipped**
- Skipped test: real TensorFlow API inference because TensorFlow is not installed in the default runner
- Starlette/httpx emitted one deprecation warning

### AI

- Direct v2 model inference: successful
- Prediction: `powdery_mildew`
- Confidence: `0.8843`
- 34 AI pipeline tests passed under Python 3.11
- 47 API tests passed under Python 3.11

### Frontend

- 6 frontend tests passed
- Frontend lint passed
- Frontend production build passed

### Mobile

- Mobile TypeScript check passed
- Expo Doctor: **20/20 passed**
- Android Metro export passed
- Mobile production audit: **0 vulnerabilities**
- No APK, emulator, or physical-device test

### Android

- Java: not found
- Android SDK/ADB/emulator: not found
- `JAVA_HOME`: unset
- `ANDROID_HOME`: unset
- `ANDROID_SDK_ROOT`: unset
- Expo EAS token: unset
- JDK installer requires elevated confirmation and did not complete in this environment

## Bugs fixed

1. Added secure farmer registration and report ownership.
2. Added private farmer history and cross-farmer access protection.
3. Added stable report idempotency keys on backend, web, and mobile.
4. Added mobile reconnection synchronization and bounded retry behavior.
5. Added request IDs and optional production HTTPS/HSTS enforcement.
6. Added application-level login/register/report/rate limiting.
7. Removed public static upload access and protected report images.
8. Added `minimatch` 11.0.13 override to resolve the mobile audit findings without upgrading Expo.
9. Added a real Keras model/API test and clear TensorFlow environment distinction.
10. Removed unsupported PostgreSQL claims from the deployment guide and code configuration.

## Remaining configuration requirements

1. Configure Python 3.11 for backend AI deployments.
2. Obtain expert approval and field validation before enabling real AI diagnosis for users.
3. Provide Africa's Talking credentials, approved voice number, public HTTPS callback, and optional TTS settings.
4. Deploy PostgreSQL through a separately implemented database adapter; SQLite is the only supported adapter today.
5. Configure a real domain, TLS certificates, reverse proxy, CORS origins, and `FLORAGUARD_REQUIRE_HTTPS=true`.
6. Configure upload storage permissions, database backups, upload backups, logs, monitoring, and restore testing.
7. Install Java and Android SDK or authenticate an Expo/EAS account.
8. Build and test an APK on an emulator and a physical Android device.

## Android build instructions

For local Android build:

```powershell
winget install --id Microsoft.OpenJDK.17 -e
```

Install Android Studio and the Android SDK, accept SDK licenses, and set:

```powershell
$env:JAVA_HOME="C:\path\to\jdk"
$env:ANDROID_HOME="C:\Users\<name>\AppData\Local\Android\Sdk"
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
```

For EAS APK build:

```powershell
cd mobile
$env:EXPO_PUBLIC_API_BASE_URL="https://api.example.rw/api"
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

No APK is claimed until an account owner downloads and physically/emulator-tests it.

## Production deployment instructions

1. Run on Python 3.11.
2. Copy `backend/.env.example` to `backend/.env`.
3. Set the bootstrap administrator credentials and CORS origins.
4. Keep SQLite paths private on the server until PostgreSQL support exists.
5. Terminate HTTPS at Nginx or another reverse proxy.
6. Set `FLORAGUARD_REQUIRE_HTTPS=true`.
7. Set `LOG_LEVEL=INFO` and configure external log/monitoring storage.
8. Run migrations by starting the application or invoking `Database(...).initialize()`.
9. Run the database/upload backup script regularly and test restoration.
10. Do not enable AI until expert-approved model configuration is complete.

## Database migration instructions

The current adapter uses SQLite and runs `Database.initialize()` automatically during application startup. Runtime database and upload paths are:

```env
FLORAGUARD_DATABASE_PATH=/opt/floraguard/backend/data/floraguard.db
FLORAGUARD_UPLOAD_DIR=/opt/floraguard/backend/data/uploads
```

PostgreSQL `DATABASE_URL` values are intentionally rejected. The migration implementation must replace raw SQLite SQL, transactions, indexes, and foreign keys with a PostgreSQL-compatible adapter before production use.

## Environment variables

### Core

```env
FLORAGUARD_DATABASE_PATH=backend/data/floraguard.db
FLORAGUARD_UPLOAD_DIR=backend/data/uploads
FLORAGUARD_AREAS=Gishari Flower Park
FLORAGUARD_CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
FLORAGUARD_REQUIRE_HTTPS=false
LOG_LEVEL=INFO
```

### Administrator

```env
FLORAGUARD_ADMIN_USERNAME=
FLORAGUARD_ADMIN_PASSWORD=
```

Use a unique password of at least 12 characters. Never commit real credentials.

### AI

```env
FLORAGUARD_AI_ENABLED=false
FLORAGUARD_PREDICTOR=predictor:predict_image
FLORAGUARD_MODEL_PATH=models/floraguard_v2.keras
FLORAGUARD_CONFIDENCE_THRESHOLD=0.60
```

Enable AI only after expert approval and field validation.

### Africa's Talking

```env
AFRICASTALKING_USERNAME=
AFRICASTALKING_API_KEY=
AFRICASTALKING_VOICE_NUMBER=
AFRICASTALKING_APPLICATION_NAME=
FLORAGUARD_IVR_CALLBACK_URL=
FLORAGUARD_IVR_WEBHOOK_TOKEN=
FLORAGUARD_IVR_TTS_ENABLED=false
AFRICASTALKING_VOICE_NAME=
FLORAGUARD_IVR_RW_TTS_LANGUAGE=rw-RW
```

Never expose `AFRICASTALKING_API_KEY` or `FLORAGUARD_IVR_WEBHOOK_TOKEN` in frontend, mobile, or source code.

## Security audit results

- Private reports, private images, and call history require bearer authentication and correct roles.
- Farmer reports are isolated to the owning farmer account.
- Uploaded image paths are constrained to the configured upload directory.
- Auth/report responses use private/no-store cache headers.
- PWA protected API routes bypass Cache Storage.
- Report submission supports stable idempotency keys.
- Login/register/report/telephony callback request limits exist.
- `HSTS` and `X-Request-ID` headers exist for production HTTPS deployments.
- Mobile audit: 0 vulnerabilities after the `minimatch` override.
- Root production audit: 0 vulnerabilities.
- Remaining security work: public TLS, production database, secret storage, restore testing, central monitoring, and live penetration testing.

## Final decision

**Can real farmers use it:** NO, not yet for public real-user deployment.

**Can reviewers manage reports:** YES in the local implementation, subject to account security and HTTPS deployment.

**Does real AI diagnosis work:** PARTIALLY: genuine local Keras inference exists, but it is not expert-approved or field-validated.

**Does offline synchronization work:** PARTIALLY: implementation exists, but no emulator/device network-transition test was performed.

**Does real IVR work:** NOT TESTED: provider credentials and public callback are absent.

**Is it secure:** PARTIALLY: application security controls exist, but production infrastructure and penetration testing remain incomplete.

**Is it ready for production deployment:** NO.

No commit, push, or merge was made.
