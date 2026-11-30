# FloraGuard Frontend — Implementation Plan

> **Run target:** `npm install && npm run dev` from `c:\Users\HP\Downloads\FloraGuard` must start with zero errors.
> **Stack:** React 18 · Vite · Tailwind CSS · React Router v6 · Leaflet · recharts · lucide-react

---

## Group 1 — Project Scaffold

- [ ] 1. **`package.json`**
      Root manifest declaring all production and dev dependencies: `react@^18`, `react-dom@^18`, `react-router-dom@^6`, `vite@^5`, `@vitejs/plugin-react`, `tailwindcss@^3`, `postcss`, `autoprefixer`, `leaflet`, `react-leaflet`, `recharts`, `lucide-react`. Include `scripts`: `dev`, `build`, `preview`, `lint`.
      Files: `package.json`
      Verify: `npm install` completes without errors; `node_modules` is populated.

- [ ] 2. **`vite.config.js`**
      Vite config using `@vitejs/plugin-react`; sets `base: './'` so assets resolve correctly when hosted in a subfolder; aliases `@` to `./src`.
      Files: `vite.config.js`
      Verify: `npm run build` exits 0 (even with an empty `src/main.jsx`).

- [ ] 3. **`tailwind.config.js`**
      Tailwind config extending the default theme with the FloraGuard design tokens: `fontFamily` for `plus-jakarta-sans` and `inter`, custom `colors` for `primary`, `accent`, `risk-low`, `risk-medium`, `risk-high`, `border-default`; `borderRadius` values (`card: '16px'`, `btn: '12px'`); `content` glob covers `./index.html` and `./src/**/*.{js,jsx,ts,tsx}`.
      Files: `tailwind.config.js`
      Verify: `npm run build` includes Tailwind utility classes in the output CSS.

- [ ] 4. **`postcss.config.js`**
      Minimal PostCSS config loading `tailwindcss` and `autoprefixer` plugins.
      Files: `postcss.config.js`
      Verify: CSS output in `dist/assets/` after `npm run build` contains vendor-prefixed rules.

- [ ] 5. **`index.html`**
      HTML entry point: `<meta charset="UTF-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1.0">`, Google Fonts preconnect + stylesheet for **Plus Jakarta Sans** (weights 400 600 700) and **Inter** (weights 400 500 600), `<link rel="manifest" href="/manifest.json">`, `<meta name="theme-color" content="#1F6F4A">`, service-worker registration inline `<script>` (checks `'serviceWorker' in navigator`, registers `/sw.js` on `load`), and `<div id="root">` with `<script type="module" src="/src/main.jsx">`.
      Files: `index.html`
      Verify: `npm run dev` serves the page; browser DevTools shows no 404 for fonts.

- [ ] 6. **`.gitignore`**
      Standard Node/.gitignore: ignores `node_modules`, `dist`, `.env*`, `.DS_Store`, `*.log`, `coverage`.
      Files: `.gitignore`
      Verify: `git status` does not list `node_modules` after initialising git.

---

## Group 2 — PWA Files

- [ ] 7. **`manifest.json`**
      Web App Manifest with `name: "FloraGuard"`, `short_name: "FloraGuard"`, `start_url: "/"`, `display: "standalone"`, `background_color: "#FAF8F5"`, `theme_color: "#1F6F4A"`, two icon entries (192×192 and 512×512, using inline SVG data-URIs as placeholders until real icons are added), and `orientation: "portrait"`.
      Files: `manifest.json`
      Verify: Chrome DevTools → Application → Manifest shows no errors.

- [ ] 8. **`sw.js`**
      Service worker implementing a **Cache-then-network** strategy for static assets (`/`, CSS, JS, fonts) and a **Network-first** strategy for API calls; on install, pre-caches the app shell; on fetch, serves cache when offline; uses `CACHE_VERSION` constant so stale caches are purged on activate. Does not intercept `chrome-extension://` or non-GET requests.
      Files: `sw.js`
      Verify: Chrome DevTools → Application → Service Workers shows "activated and running" after first page load.

---

## Group 3 — Design System & Global Styles

- [ ] 9. **`src/index.css`**
      Global stylesheet imported by `main.jsx`: imports Tailwind base/components/utilities; defines CSS custom properties on `:root` for the full light-theme token set (`--color-primary`, `--color-primary-hover`, `--color-primary-tint`, `--color-accent`, `--color-accent-hover`, `--color-accent-tint`, `--color-bg`, `--color-surface`, `--color-border`, `--color-text`, `--color-text-muted`, `--risk-low`, `--risk-low-tint`, `--risk-medium`, `--risk-medium-tint`, `--risk-high`, `--risk-high-tint`); mirrors all tokens under `[data-theme="dark"]` using the dark-mode values from spec; sets `body` to `font-family: 'Inter', system-ui, sans-serif`, `background: var(--color-bg)`, `color: var(--color-text)`, `font-size: 16px`, `line-height: 1.5`; adds global focus-ring reset and `@media (prefers-reduced-motion: reduce)` that sets `* { animation-duration: 0ms !important; transition-duration: 0ms !important; }`.
      Files: `src/index.css`
      Verify: `npm run dev` — the app background renders as `#FAF8F5`; toggling `data-theme="dark"` on `<html>` changes it to `#101714`.

---

## Group 4 — Configuration & Core Source

- [ ] 10. **`src/config.js`**
       Exports two named constants: `AREA_NAME = "Demo area"` (comment: "Update to the real area name before deployment") and `MAP_CENTER = [-1.9403, 29.8739]` (comment: "Approximate centre of Rwanda — update to the target rose-growing region"). Also exports `MAP_ZOOM_DEFAULT = 9` and `PROBLEMS` array with the seven possible AI outputs (`Healthy`, `Spider mite`, `Thrips`, `Powdery mildew`, `Downy mildew`, `Grey mould (Botrytis)`, `Black spot`) and `SEVERITY_LEVELS` array (`Low`, `Medium`, `High`).
       Files: `src/config.js`
       Verify: Import in browser console returns the expected values.

- [ ] 11. **`src/main.jsx`**
       React entry point: imports `React`, `ReactDOM`, `BrowserRouter` from `react-router-dom`, `App`, `index.css`; wraps `<App>` in `<BrowserRouter>`; calls `ReactDOM.createRoot(document.getElementById('root')).render(...)`.
       Files: `src/main.jsx`
       Verify: `npm run dev` renders without React errors in the console.

---

## Group 5 — Mock Data

- [ ] 12. **`src/mock/reports.js`**
       Exports a `MOCK_REPORTS` array of 40 objects, each with: `id` (uuid string), `zone` (one of `A`–`E`), `problem` (one of the 7 AI problems), `severity` (`Low`|`Medium`|`High`), `confidence` (integer 45–98, with at least 6 entries below 60 to exercise the low-confidence state), `date` (ISO string spread across the past 30 days), `status` (`pending`|`confirmed`|`dismissed`), `photo` (a small base64 data-URI of a 4×4 green pixel so no external images are needed), `lat` and `lng` (coordinates near Rwanda's rose belt, varied per zone). Distribute problems and severities realistically — most reports healthy or low severity, a few high.
       Files: `src/mock/reports.js`
       Verify: `import { MOCK_REPORTS } from './mock/reports.js'` in a test file; array length is 40 and every object has all required keys.

- [ ] 13. **`src/mock/zones.js`**
       Exports a `MOCK_ZONES` array of 5 zone objects (Zone A–E), each with: `id`, `name` (e.g., `"Zone A"`), `riskLevel` (`Low`|`Medium`|`High`), `coords` (GeoJSON polygon array of lat/lng pairs forming a rough area near Rwanda's rose belt), `reportCount` (integer), `mainProblems` (array of up to 2 problem strings), `lastUpdate` (ISO string), `weather` (object with `temp` in °C and `humidity` in %). Assign at least one High, two Medium, two Low risk zones.
       Files: `src/mock/zones.js`
       Verify: `import { MOCK_ZONES } from './mock/zones.js'` returns 5 objects each with a `coords` array.

- [ ] 14. **`src/mock/alerts.js`**
       Exports a `MOCK_ALERTS` array of 6 alert objects, each with: `id`, `riskLevel` (`Low`|`Medium`|`High`), `title` (short, plain-language), `message` (one sentence, under 15 words), `whatToDo` (array of 2–3 short action strings), `time` (ISO string, within the past 72 h), `read` (boolean — mix of true/false), `zone` (one of `A`–`E`).
       Files: `src/mock/alerts.js`
       Verify: Array length is 6; at least one alert has `read: false`.

---

## Group 6 — API Layer

- [ ] 15. **`src/api.js`**
       Exports four async functions, each simulating a network delay (`setTimeout` wrapped in a Promise, 600–1200ms): `submitReport(photo)` — receives a Blob/File, returns `{ id, problem, severity, confidence, advice }` drawn from `MOCK_REPORTS[random]`; `getReports()` — returns the full `MOCK_REPORTS` array; `getAreaRisk()` — returns `MOCK_ZONES`; `getAlerts()` — returns `MOCK_ALERTS`. Each function logs `[api] <functionName> called` to the console. Add a module-level comment: "Replace the mock implementations below with real HTTP calls when the backend is ready. All function signatures must remain identical."
       Files: `src/api.js`
       Verify: Calling `submitReport(new Blob())` in the browser console resolves after ~1 s with an object containing `problem`, `severity`, and `confidence`.

---

## Group 7 — Internationalisation

- [ ] 16. **`src/i18n/en.json`**
       Complete English translation file with every UI string keyed hierarchically (e.g., `"welcome.hero.headline"`, `"grower.checkRoses.uploadButton"`, `"dashboard.overview.title"`, `"common.riskLevel.high"`, `"nav.map"`, etc.). Cover all text appearing in every screen, component, toast, error message, aria-label, and empty state. Keys must be stable identifiers (kebab-case segments joined with dots). No translation value may be empty.
       Files: `src/i18n/en.json`
       Verify: Every string rendered in the app can be traced to a key in this file; no hardcoded English strings remain in JSX (audit with a grep for `"` inside JSX text nodes after implementation).

- [ ] 17. **`src/i18n/rw.json`**
       Kinyarwanda translation file with the same key structure as `en.json`. For values where a confident, natural Kinyarwanda phrasing is known (greetings, common UI words, numbers, common rose-farming terms), provide the translation. For every other key, set the value to `"TODO-native-review"`. Do not guess or machine-translate uncertain phrases. Add a file-level comment in a `"_meta"` key: `"Kinyarwanda translations — keys marked TODO-native-review need review by a native speaker."`.
       Files: `src/i18n/rw.json`
       Verify: File is valid JSON; every key present in `en.json` also exists in `rw.json`.

- [ ] 18. **`src/i18n/useTranslation.js`**
       Custom React hook that reads the current language from `localStorage` (key `"fg_lang"`, default `"en"`), imports the matching JSON file, and returns `{ t, lang, setLang }` where `t(key)` returns the string for that key (falling back to the key itself if missing) and `setLang(code)` persists the choice and triggers a re-render. Use `useState` + `useEffect`; no external i18n library needed.
       Files: `src/i18n/useTranslation.js`
       Verify: Calling `setLang('rw')` and then `t('common.riskLevel.high')` returns the Kinyarwanda value or `"TODO-native-review"`.

---

## Group 8 — Context & Hooks

- [ ] 19. **`src/context/ThemeContext.jsx`**
       React context providing `{ theme, toggleTheme }` where `theme` is `"light"` or `"dark"`. On mount, reads from `localStorage` (`"fg_theme"`) and falls back to `prefers-color-scheme`. Sets `data-theme` attribute on `document.documentElement` whenever theme changes. Wraps children; exports `useTheme` convenience hook.
       Files: `src/context/ThemeContext.jsx`
       Verify: Clicking the theme toggle in the Header switches the CSS token set visibly.

- [ ] 20. **`src/context/RoleContext.jsx`**
       React context providing `{ role, setRole }` where `role` is `"grower"` | `"manager"` | `null`. Persists to `localStorage` (`"fg_role"`). Exports `useRole` convenience hook.
       Files: `src/context/RoleContext.jsx`
       Verify: Selecting a role on the Welcome page persists across a browser refresh.

- [ ] 21. **`src/context/AlertContext.jsx`**
       React context providing `{ alerts, unreadCount, markRead, markAllRead }`. Initialises from `MOCK_ALERTS`; `markRead(id)` flips `read` to `true` and updates `unreadCount`. Exports `useAlerts` convenience hook.
       Files: `src/context/AlertContext.jsx`
       Verify: `unreadCount` decrements when `markRead` is called.

- [ ] 22. **`src/hooks/useOffline.js`**
       Hook that listens to `window.online` / `window.offline` events and returns `isOffline: boolean`. On mount reads `navigator.onLine`. Cleans up listeners on unmount.
       Files: `src/hooks/useOffline.js`
       Verify: Toggling "Offline" in Chrome DevTools Network tab causes `isOffline` to become `true`.

- [ ] 23. **`src/hooks/useRole.js`**
       Thin re-export of `useRole` from `RoleContext` to keep the import path `src/hooks/useRole.js` consistent with the file list in the brief. Simply `export { useRole } from '../context/RoleContext'`.
       Files: `src/hooks/useRole.js`
       Verify: Importing from `src/hooks/useRole.js` works without error.

- [ ] 24. **`src/hooks/useAlerts.js`**
       Thin re-export of `useAlerts` from `AlertContext`, same rationale as above.
       Files: `src/hooks/useAlerts.js`
       Verify: Importing from `src/hooks/useAlerts.js` works without error.

---

## Group 9 — Shared Components

Each component in this group accepts props, has a JSDoc comment listing its props, uses `useTranslation` for all displayed text, and must be accessible (semantic HTML, aria attributes, focus management).

- [ ] 25. **`src/components/Button.jsx`**
       Polymorphic button component with variants (`primary`, `secondary`, `ghost`, `danger`), sizes (`sm`, `md`, `lg`), `loading` boolean (shows a spinner and sets `aria-busy`), `disabled`, `fullWidth`, and `onClick`. Minimum height 48px for `md`/`lg`. Applies scale-down on press (CSS `active:scale-95`). Uses Tailwind classes derived from design tokens.
       Files: `src/components/Button.jsx`
       Verify: Renders in Storybook / browser with all variants visible; focus ring shows on Tab.

- [ ] 26. **`src/components/Card.jsx`**
       Container with `radius: 16px`, surface background, border, and soft shadow; accepts `className`, `onClick` (makes it keyboard-focusable with `role="button"` when provided), `padding` prop defaulting to `p-4`. Renders as a `<div>` or `<article>` depending on a `as` prop.
       Files: `src/components/Card.jsx`
       Verify: Rendered cards match the 16px border-radius in DevTools.

- [ ] 27. **`src/components/Badge.jsx`**
       Small pill label; accepts `label` (string), `color` (CSS variable name or hex), `bgColor`, `icon` (lucide component). Renders with 12px text, adequate padding, and high contrast. Used for problem names and status labels.
       Files: `src/components/Badge.jsx`
       Verify: Renders legibly at 12px with correct colours.

- [ ] 28. **`src/components/RiskBadge.jsx`**
       Renders risk level as icon + colour + text label — never colour alone. Accepts `level` (`Low`|`Medium`|`High`). Maps each level to a Shield icon from lucide-react, the appropriate risk CSS variable, and an accessible label. Passes `aria-label` with the full phrase (e.g., `"Risk level: High"`).
       Files: `src/components/RiskBadge.jsx`
       Verify: Rendered output includes both an icon and a text label for each of the three levels; colour is not the only differentiator.

- [ ] 29. **`src/components/SeverityMeter.jsx`**
       Horizontal progress bar representing a severity or confidence percentage. Accepts `value` (0–100), `label`, `colorScheme` (`primary`|`risk`). Colour shifts from green → amber → red at the 40% and 70% thresholds. Includes an `aria-valuenow` and `aria-label` for screen readers.
       Files: `src/components/SeverityMeter.jsx`
       Verify: At `value=85` the bar renders in red; at `value=30` it renders in green.

- [ ] 30. **`src/components/Alert.jsx`**
       Dismissible alert banner for inline messages (not the FloraGuard app-level alerts). Accepts `variant` (`info`|`success`|`warning`|`error`), `title`, `message`, `onDismiss`. Uses matching lucide icons per variant. Applies `role="alert"` and `aria-live="polite"` for screen-reader announcement.
       Files: `src/components/Alert.jsx`
       Verify: Renders with correct icon and colour for each variant; dismiss button removes it.

- [ ] 31. **`src/components/Modal.jsx`**
       Accessible modal dialog: traps focus inside when open, closes on Escape key and overlay click, uses `role="dialog"` with `aria-modal="true"` and `aria-labelledby`. Accepts `isOpen`, `onClose`, `title`, `children`. Animated fade+scale in/out (respects reduced-motion). Renders via `ReactDOM.createPortal` into `document.body`.
       Files: `src/components/Modal.jsx`
       Verify: Tab key cycles only within the modal when open; Escape closes it.

- [ ] 32. **`src/components/Skeleton.jsx`**
       Animated placeholder for loading states. Accepts `width`, `height`, `variant` (`line`|`block`|`circle`), `count` (renders N lines). Uses a shimmer CSS animation (gradient sweep). Respects `prefers-reduced-motion` by showing a static grey block instead.
       Files: `src/components/Skeleton.jsx`
       Verify: Skeleton animates in normal mode; becomes static with reduced-motion media query active.

- [ ] 33. **`src/components/EmptyState.jsx`**
       Empty-state illustration block. Accepts `icon` (lucide component), `title`, `message`, `action` (`{ label, onClick }`). Renders the decorative inline SVG rose/leaf shape from the design spec as the illustration. Centres content vertically.
       Files: `src/components/EmptyState.jsx`
       Verify: Renders with SVG illustration, title, message, and an optional CTA button.

- [ ] 34. **`src/components/RoleCard.jsx`**
       Large tappable card for role selection on the Welcome page. Accepts `icon` (lucide component), `title`, `description`, `onClick`, `selected` (boolean). Minimum touch target 48×44px. Shows a selection ring when `selected`. Keyboard-activatable.
       Files: `src/components/RoleCard.jsx`
       Verify: RoleCard responds to both click and Enter/Space keypress.

- [ ] 35. **`src/components/Toast.jsx` + `src/components/ToastProvider.jsx`**
       `ToastProvider` manages a queue of toasts (array in state), exposes `addToast(message, variant, duration)` via context. `Toast` renders a single notification pill (bottom-centre on mobile) with slide-up animation; auto-dismisses after `duration` ms (default 3000). Exports `useToast` hook. Variants: `success`, `error`, `info`, `warning`.
       Files: `src/components/Toast.jsx`, `src/components/ToastProvider.jsx`
       Verify: Calling `addToast('Saved', 'success')` shows a green pill that disappears after 3 s.

- [ ] 36. **`src/components/OfflineBanner.jsx`**
       Fixed top banner that appears when `useOffline()` returns `true`. Shows a WiFi-off icon and the message "You are offline. Changes will sync when you reconnect." Uses `aria-live="assertive"` and `role="status"`. Styled in amber with high-contrast text.
       Files: `src/components/OfflineBanner.jsx`
       Verify: Banner appears and disappears correctly when toggling offline in DevTools.

- [ ] 37. **`src/components/Header.jsx`**
       App header used in both layouts. Shows the FloraGuard logo (inline SVG rose+shield + wordmark) on the left; on the right: language switcher toggle (EN / RW), theme toggle (sun/moon icon), and role indicator with a "Switch role" link. The logo is a `<Link to="/">`. Responsive: collapses to icons only on small screens. `aria-label` on every icon button.
       Files: `src/components/Header.jsx`
       Verify: Logo navigates to `/`; language and theme toggles work; focus ring visible on each button.

- [ ] 38. **`src/components/BottomNav.jsx`**
       Mobile bottom navigation bar for the Grower layout (4 tabs: Home, Check, Map, Alerts). Renders as a `<nav aria-label="Main navigation">` with four `<Link>` buttons, each with an icon and label. Active tab highlighted. Touch targets ≥ 44px. Hidden on `md:` and above (desktop uses sidebar or top nav). Shows unread alert count badge on the Alerts tab.
       Files: `src/components/BottomNav.jsx`
       Verify: Active route highlights the correct tab; badge shows on Alerts when `unreadCount > 0`.

- [ ] 39. **`src/components/DemoDataBadge.jsx`**
       Small fixed badge (bottom-right corner) reading "Demo data — not real" to remind users the app is running with mock data. Styled subtly (muted colour, small font). Can be dismissed. Useful for demos and testing.
       Files: `src/components/DemoDataBadge.jsx`
       Verify: Badge renders in the bottom-right corner and disappears on dismiss.

---

## Group 10 — App Router

- [ ] 40. **`src/App.jsx`**
       Root component that wraps the app in all context providers (`ThemeContext`, `RoleContext`, `AlertContext`, `ToastProvider`) and defines the full React Router v6 route tree:
       - `/` → `WelcomePage`
       - `/grower` → `GrowerLayout` with nested:
         - index → `GrowerHome`
         - `check` → `CheckRoses`
         - `map` → `CommunityMap`
         - `alerts` → `GrowerAlerts`
       - `/dashboard` → `DashboardLayout` with nested:
         - index → `Overview`
         - `map` → `MapView`
         - `reports` → `Reports`
         - `alerts` → `DashboardAlerts`
         - `settings` → `Settings`
       - `/about` → `AboutPage`
       - `*` → `NotFoundPage`
       Also renders `<OfflineBanner>` and `<DemoDataBadge>` outside the route tree so they appear on every screen.
       Files: `src/App.jsx`
       Verify: Navigating to each route renders the correct component; unknown routes show `NotFoundPage`.

---

## Group 11 — Grower Pages

- [ ] 41. **`src/pages/grower/GrowerLayout.jsx`**
       Layout wrapper for the grower flow: renders `<Header>` at top, `<Outlet>` for page content, and `<BottomNav>` at bottom. Applies `max-w-screen-sm mx-auto` to keep content centred on tablet/desktop while feeling native on mobile.
       Files: `src/pages/grower/GrowerLayout.jsx`
       Verify: Navigating to `/grower` shows the header and bottom nav flanking the page content.

- [ ] 42. **`src/pages/grower/GrowerHome.jsx`**
       Grower home screen. Sections: (1) greeting card with `AREA_NAME` and current risk level (`RiskBadge`) fetched from `getAreaRisk()` while loading shows `Skeleton`; (2) a large primary button "Check my roses" that navigates to `/grower/check`; (3) a compact list of the 3 most recent alerts (from `useAlerts`), each tappable to navigate to `/grower/alerts`; (4) a small "View map" link card. All text from `useTranslation`. Shows `EmptyState` if no alerts.
       Files: `src/pages/grower/GrowerHome.jsx`
       Verify: Page loads with skeleton then real data; "Check my roses" button navigates correctly.

- [ ] 43. **`src/pages/grower/CheckRoses.jsx`**
       Core grower flow — the "photo → result" screen. States and transitions:
       1. **Idle/Upload**: large upload area with camera icon; tap to open file picker (accepts `image/*`); drag-and-drop also accepted on desktop. Shows file size limit hint.
       2. **Preview**: shows the selected photo in a rounded `<img>`, a "Looks good — analyse" primary button, and a "Retake" secondary button. Confirm before discarding.
       3. **Analysing**: full-screen skeleton with a progress pulse animation and status message "Checking your roses…".
       4. **Result (confident ≥60%)**: large problem name, `SeverityMeter` for severity, confidence percentage, 2–3 `whatToDo` advice strings, `RiskBadge`, a "Submit to community map" button, and a "Check another" button. Shows the disclaimer line.
       5. **Result (low confidence <60%)**: soft yellow banner "Not sure, please ask an expert", the raw problem guess in muted text, advice to show a photo to an agronomist, and the same CTA buttons.
       6. **Error**: `Alert` component with error message and retry button.
       Photo compression: use `<canvas>` to resize to max 1280px and quality 0.8 before `submitReport`. Offline queueing: if `isOffline`, store the report in `localStorage` and show a toast "Saved — will send when back online."
       Files: `src/pages/grower/CheckRoses.jsx`
       Verify: Uploading a photo transitions through all states; confidence < 60 shows the low-confidence UI; offline mode shows the queue toast.

- [ ] 44. **`src/pages/grower/CommunityMap.jsx`**
       Community-facing map (Leaflet, lazy-loaded with `React.lazy` + `<Suspense>`). Shows zone polygons colour-coded by risk level (Low/Medium/High colours from tokens). Each polygon popup shows: zone name, `RiskBadge`, report count, main problems. A legend (Low / Medium / High with coloured squares and text labels — never colour alone) is positioned absolutely inside the map container. The map does **not** show farm names or precise farm locations — only zone polygons. Shows `AREA_NAME` as the map title. Full-bleed on mobile, constrained to `max-w-screen-lg` on desktop. `aria-label` on the map container.
       Files: `src/pages/grower/CommunityMap.jsx`
       Verify: Map renders with zone polygons; popups open on click; no farm names visible.

- [ ] 45. **`src/pages/grower/GrowerAlerts.jsx`**
       Alerts list for growers. Fetches from `useAlerts`. Each alert is a `Card` with: `RiskBadge`, title, message, `whatToDo` list, time (relative, e.g., "2 h ago"), and a "Mark as read" button. Unread alerts have a subtle pulse animation. A "Mark all as read" button at the top. `EmptyState` when no alerts. Sorts unread first.
       Files: `src/pages/grower/GrowerAlerts.jsx`
       Verify: Unread alerts pulsed; "Mark as read" clears the pulse and decrements `unreadCount`.

---

## Group 12 — Dashboard Pages

- [ ] 46. **`src/pages/dashboard/DashboardLayout.jsx`**
       Layout for the manager/officer flow. On mobile: `<Header>` + `<Outlet>` + bottom tab bar (5 tabs: Overview, Map, Reports, Alerts, Settings). On `md:` and above: a left sidebar (220px wide) with nav links, `<Header>` spanning the top, and `<Outlet>` as the main content area (`max-w-screen-xl`). The sidebar shows the FloraGuard logo, nav items with icons, and the user's role label at the bottom.
       Files: `src/pages/dashboard/DashboardLayout.jsx`
       Verify: Sidebar appears on ≥768px; bottom nav appears below 768px.

- [ ] 47. **`src/pages/dashboard/Overview.jsx`**
       Dashboard overview. Contains: (1) summary `KPICard` row — total reports (last 7 days), confirmed cases, high-risk zones count, unread alerts — each with an icon and trend label; (2) a `recharts` `BarChart` showing reports per day for the last 14 days, grouped by severity (colour-coded); (3) a `recharts` `PieChart` showing problem distribution; (4) a compact list of the 5 most recent high-or-medium reports with `RiskBadge` and `SeverityMeter`. All chart colours derived from CSS token values (passed as props, not hardcoded hex). Shows skeletons while `getReports()` and `getAreaRisk()` resolve.
       Files: `src/pages/dashboard/Overview.jsx`
       Verify: Charts render with mock data; skeleton → data transition visible on slow throttle in DevTools.

- [ ] 48. **`src/pages/dashboard/MapView.jsx`**
       Full dashboard map (Leaflet, lazy-loaded). Same zone polygons as `CommunityMap` but with additional controls for the manager role: a sidebar panel listing all zones with their `RiskBadge` and report counts; clicking a zone row flies the map to that zone. A filter dropdown to show only High / Medium / Low / All risk zones. Shows `AREA_NAME` as the page title. Respects the same privacy rule — no farm names.
       Files: `src/pages/dashboard/MapView.jsx`
       Verify: Zone filter hides/shows polygons correctly; clicking a zone row centres the map.

- [ ] 49. **`src/pages/dashboard/Reports.jsx`**
       Reports table/list. Fetches `getReports()`. Shows a data table on desktop (columns: Zone, Problem, Severity via `SeverityMeter`, Confidence, Date, Status, Actions) and a stacked card list on mobile. Features: sort by date/severity/confidence (client-side), filter by problem, severity, zone, and status (dropdowns + search input), pagination (10 per page). Each row has a "Confirm" / "Dismiss" action button (updates status in local state). "Confirm" opens a `Modal` asking "Are you sure you want to confirm this case?" Shows `EmptyState` when filters return nothing.
       Files: `src/pages/dashboard/Reports.jsx`
       Verify: Filter, sort, and pagination all work with mock data; "Confirm" modal appears and updates status.

- [ ] 50. **`src/pages/dashboard/DashboardAlerts.jsx`**
       Full alerts management view for managers. Same alert cards as `GrowerAlerts` but with an additional "Severity timeline" chart (`recharts` `LineChart`) showing alert count per day. Filter by risk level and read/unread. Bulk-mark-read.
       Files: `src/pages/dashboard/DashboardAlerts.jsx`
       Verify: Timeline chart renders; bulk mark-read sets all visible alerts to read.

- [ ] 51. **`src/pages/dashboard/Settings.jsx`**
       Settings screen. Sections: (1) language toggle (EN / RW) with `useTranslation`; (2) theme toggle (Light / Dark) with `useTheme`; (3) role information card showing current role with a "Switch role" button that clears the role and navigates to `/`; (4) about section linking to `/about`. Purely UI — no backend calls.
       Files: `src/pages/dashboard/Settings.jsx`
       Verify: Language and theme changes persist on page refresh.

---

## Group 13 — Welcome Page

- [ ] 52. **`src/pages/WelcomePage.jsx`**
       The first screen. Full-scroll, mobile-first. Sections in order:
       1. **Hero**: inline SVG logo (rose+shield, `<svg>` drawn with paths, no external file), headline "Spot rose problems early. Protect your neighbours." (from `en.json`), supporting sentence, two buttons ("Get started" scrolls to role-chooser section, "How it works" scrolls to that section). Soft green radial gradient background. Decorative inline SVG rose-petal and leaf shapes. Gentle CSS float animation (off with reduced-motion).
       2. **Choose role**: two `<RoleCard>` components. Selecting one sets the role via `setRole` and navigates to `/grower` or `/dashboard`.
       3. **How it works**: four numbered step cards with lucide icons (Camera, Cpu, Map, Bell). One short line each from `en.json`.
       4. **Why it matters**: three `<Card>` components with the three factual statements from the brief.
       5. **Who it is for**: three short cards (Growers & Scouts, Managers & Agronomists, NAEB & Officers).
       6. **Built for Rwandan rose growers**: a strip with a simple SVG outline of Rwanda's shape (approximate, decorative — not geographically precise) and the tagline. No specific town or farm name.
       7. **Trust section**: "FloraGuard gives guidance. Confirm serious cases with an agronomist." in a soft accent-tinted block.
       8. **Footer**: logo, language switcher, `© FloraGuard`, link to `/about`.
       Files: `src/pages/WelcomePage.jsx`
       Verify: Page renders all 8 sections; role selection navigates to the correct layout.

---

## Group 14 — Shared / Utility Pages

- [ ] 53. **`src/pages/shared/AboutPage.jsx`**
       Simple page explaining what FloraGuard is, the disclaimer ("FloraGuard gives guidance. Confirm serious cases with an agronomist."), and a list of the seven detectable problems. Link back to `/`.
       Files: `src/pages/shared/AboutPage.jsx`
       Verify: Page renders at `/about` with the disclaimer text visible.

- [ ] 54. **`src/pages/shared/NotFoundPage.jsx`**
       404 page with a rose SVG illustration, "Page not found" message, and a "Go home" button navigating to `/`.
       Files: `src/pages/shared/NotFoundPage.jsx`
       Verify: Navigating to `/nonexistent` renders this page.

- [ ] 55. **`src/pages/shared/ErrorPage.jsx`**
       React Router v6 `errorElement` page. Uses `useRouteError()` to display the error message and a "Reload" button.
       Files: `src/pages/shared/ErrorPage.jsx`
       Verify: Throwing an error inside a route renders this page (can be simulated in development).

---

## Group 15 — Documentation

- [ ] 56. **`README.md`**
       Project readme covering: what FloraGuard is, quick start (`npm install && npm run dev`), environment requirements (Node ≥ 18), project structure tree, design system summary (tokens, font choices), i18n instructions (how to add a language, how to request native review), how to replace mock data with a real API (pointing to the comment in `api.js`), and PWA notes.
       Files: `README.md`
       Verify: File exists and is readable; quick-start command is accurate.

- [ ] 57. **`design-notes.md`**
       Design decisions document covering: colour token rationale and WCAG contrast audit (listing each text/background pair and its ratio), typography scale, spacing system, motion principles, the "never colour alone for risk" rule and how it is enforced in `RiskBadge`, the low-confidence threshold and why 60% was chosen, privacy rules for the map, and the role-based routing structure.
       Files: `design-notes.md`
       Verify: File exists and documents the low-confidence threshold and privacy rules.

---

## Dependency Order Summary

```
1–6   → Project scaffold (must exist before any source)
7–8   → PWA files (reference manifest in index.html from step 5)
9     → Global CSS (must exist before any component)
10–11 → config.js and main.jsx (foundation for all src/)
12–14 → Mock data (required by api.js in step 15)
15    → api.js (required by all pages)
16–18 → i18n (required by all components)
19–24 → Context + hooks (required by components and pages)
25–39 → Shared components (required by layout and pages)
40    → App.jsx router (requires all layouts and pages)
41–45 → Grower pages (requires layouts, components, api, i18n)
46–51 → Dashboard pages (requires layouts, components, api, i18n)
52    → WelcomePage (requires RoleCard, contexts, i18n)
53–55 → Utility pages (requires Router, components)
56–57 → Docs (written last, describes completed code)
```

## Final Acceptance Criteria

- `npm install && npm run dev` starts with zero errors from `c:\Users\HP\Downloads\FloraGuard`.
- All 7 routes render correct pages; unknown routes show `NotFoundPage`.
- Role selection on the Welcome page persists across refresh.
- Photo upload in CheckRoses cycles through all states (idle → preview → analysing → result).
- Low-confidence result (< 60%) shows the "Not sure" state, not a confident diagnosis.
- Both risk badges and severity meters appear on result and dashboard screens.
- Leaflet map renders zone polygons with risk colours and popups showing zone name, risk level, report count — no farm names.
- Language switcher toggles between English and Kinyarwanda.
- Theme toggle switches between light and dark mode; preference persists in localStorage.
- Offline banner appears when DevTools Network is set to offline.
- All text/background colour pairs meet WCAG AA (4.5:1) contrast ratio.
- `prefers-reduced-motion` suppresses all CSS animations.
- Every interactive element has a visible focus ring and keyboard operability.
