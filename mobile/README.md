# FloraGuard Mobile

Native Android-first Expo / React Native client for the existing FloraGuard FastAPI service. It is a separate app under `mobile/`; it does not embed or rewrite the web app and does not introduce another backend.

## What is connected

- Health status: `GET /api/health`
- Photo report and AI response: `POST /api/reports`
- Reviewer/admin-only report history and review decisions: `GET /api/reports`, `PATCH /api/reports/{id}/review`
- Area aggregates, report counts, risk, and weather observations: `GET /api/map/reports`
- Real backend alerts: `GET /api/alerts`
- IVR session and keypad steps: `POST /api/ivr`, `POST /api/ivr/hangup`
- Camera/gallery permissions, optional device dictation, and device text-to-speech
- Image resizing and JPEG conversion before upload
- English/Kinyarwanda interface, saved language, larger text, and local offline image drafts

The app reflects backend status and does not fabricate diagnoses, monitoring data, or alert delivery.

## Backend behavior and limitations

- The backend supports administrator/reviewer accounts and persistent review. In the Reports tab, authorized administrators/reviewers can sign in, view the shared review queue, and confirm or dismiss reports. Decisions are saved by the backend and shared with the web client.
- Report list/detail reads, image retrieval, and IVR call history require reviewer/admin authorization. There is no public `/uploads` route. Report submission and USSD/IVR callbacks remain anonymous; farmer registration and farmer-owned report history are not implemented.
- Mobile bearer tokens are stored with Expo SecureStore, removed on logout, and cleared when the API reports an expired session. This does not replace HTTPS; production API URLs must use HTTPS.
- The backend AI switch is **off by default** (`FLORAGUARD_AI_ENABLED=false`). A photo can still be submitted, but it may be stored without a diagnosis. The mobile app displays the returned status, confidence, and prediction exactly as returned.
- The checked-in disease source manifest is header-only, the curated training folders are empty, and there is no reviewed reference library or attributable reference-image set. The app displays the seven model class labels and marks expert-reviewed descriptions/images as pending rather than inventing disease content.
- Monitoring is based on server-side report aggregates and prototype risk rules. There is no sensor feed, validated outbreak forecast, or time-series endpoint.
- Review status is stored in the backend database and survives refreshes, logouts, and backend restarts. Pending and dismissed disease labels are hidden; area risk aggregates use confirmed reports only.
- IVR keypad workflows are integrated. Device speech recognition is optional and depends on installed operating-system services; the transcript is not treated as an AI diagnosis or silently sent as a report. Kinyarwanda IVR prompts/TTS/recognition are not fully verified by the backend.
- No human agent, SMS sender, or mobile push-notification delivery is claimed.

## Requirements

- Node.js supported by the installed Expo SDK (Node 20.19+ recommended).
- Android phone with Expo Go for basic preview, or an Android development build for microphone speech recognition.
- FastAPI backend running on the same network or reachable over HTTPS.

## Run on an Android emulator

From this directory:

```powershell
npm install
npm start
```

The default Android emulator API address is `http://10.0.2.2:8000/api`. In a second terminal at the repository root, start the backend:

```powershell
python -m uvicorn backend.app.main:app --reload --host 0.0.0.0 --port 8000
```

Scan the Expo QR code with the development client or run:

```powershell
npm run android
```

Camera/gallery functions require device permission. Speech recognition uses a native module and therefore needs a development build; it is not guaranteed to work in Expo Go.

## Connect a physical phone

1. Connect the phone and development computer to the same trusted Wi-Fi network.
2. Find the computer's private LAN IPv4 address.
3. Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_API_BASE_URL` to `http://<computer-LAN-IP>:8000/api`.
4. Start FastAPI with `--host 0.0.0.0` and allow the local development port through the computer firewall.
5. Restart Expo after changing `.env.local`.

The sample IP in `.env.example` is only a placeholder. Do not use `localhost` on a physical phone: it points to the phone itself. For deployments, use an HTTPS API URL.

Android cleartext HTTP is enabled only when the configured API URL is HTTP (or unset for the emulator default). Set the API URL to HTTPS for production builds; their Android manifest disables cleartext traffic. iOS local development should use HTTPS because iOS App Transport Security may block HTTP.

## Backend setup

Follow the root [backend README](../backend/README.md) to create the Python environment, configure `backend/.env`, and run the API. Check `http://<backend-host>:8000/api/health` before using the mobile app.

To view report history and use Confirm/Dismiss, sign in from the Reports tab with the bootstrap administrator or an administrator-created reviewer account. The same account can sign in on web and mobile; status is loaded from the backend after sign-in. Report submission remains available without sign-in, but the anonymous submitter cannot retrieve the saved report later. Do not upload sensitive personal information.

To enable AI diagnosis, the backend operator must complete the review and model-approval process documented in the backend README and explicitly configure the backend predictor. Merely having a model file in the repository does not enable AI.

## Offline behavior

- The disease class list and interface translations are bundled and work offline.
- If the app confirms that the device is offline before upload starts, the photo is copied to app-private storage and listed as an unsent draft.
- Drafts are not labelled as submitted and are not auto-sent. The API has no idempotency key, so automatic retries after ambiguous network failures could create duplicate server reports. When reconnected, the user can explicitly submit a draft. The app warns them to check history first if an earlier upload may have been interrupted.
- A failed API request is not silently converted into a successful offline report.

## Android APK

This repository environment does not have Java or the Android SDK, so a local Gradle APK build cannot run here. The project includes an Expo cloud-build profile that produces an installable internal-test APK:

1. Create/sign in to an Expo account and install the EAS CLI when prompted.
2. Set `EXPO_PUBLIC_API_BASE_URL` in the build environment to the deployed HTTPS API ending in `/api`.
3. From `mobile/`, run:

```powershell
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

4. Follow the build link from Expo and download/install the generated APK. Android may ask the tester to allow installation from that source.

The cloud builder and account are separate from this repository; no cloud build or APK is created until an account owner runs the command. Build availability and quotas depend on Expo's current plan.

### Android environment status

The current verification environment does not have Java, `JAVA_HOME`, Android SDK tools, `ANDROID_HOME`, or `ANDROID_SDK_ROOT`. An installable APK could not be generated locally. Install Microsoft OpenJDK 17 and Android Studio/SDK, or use the EAS cloud build:

```powershell
winget install --id Microsoft.OpenJDK.17 -e
# Install Android Studio separately and accept its SDK licenses if using a local emulator/build.
```

Set the public API URL before building:

```powershell
$env:EXPO_PUBLIC_API_BASE_URL="https://api.example.rw/api"
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

The APK is generated in the Expo/EAS account only after authentication and build queue availability. This repository will not claim a successful APK or physical-device test until an APK is downloaded and exercised.

For a signed Google Play release, build the production Android App Bundle:

```powershell
npx eas-cli@latest build --platform android --profile production
```

Review app identity, privacy disclosures, permission text, backend HTTPS configuration, and signing credentials before publication.

## iOS readiness

The project is Expo/React Native rather than Android-only and includes an iOS bundle identifier. Camera, image picking, speech, storage, and navigation use Expo-compatible modules. An iOS archive still requires an Apple developer account and signing credentials; it can be built with Expo's cloud service or locally on macOS with Xcode. Device-specific Kinyarwanda speech support must be verified on actual hardware.

## Tests and checks

```powershell
npm run typecheck
npx expo-doctor
npx expo export --platform android
```

The Android export validates Metro bundling but is not an installable APK. Test camera, backend connectivity, the configured model's real prediction, and voice services on a physical device/development build before production.
