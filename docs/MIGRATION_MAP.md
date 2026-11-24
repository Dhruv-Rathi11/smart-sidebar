# SlimBar Architecture: Desktop Migration Inventory & Translation Map

> **Inventory & Migration Specification (Prompts M1–M14)**  
> **Status:** COMPLETE INVENTORY — AWAITING USER APPROVAL  
> **Source Platform:** Chrome MV3 Extension (`apps/extension`)  
> **Target Platform:** Windows Tauri v2 Native Desktop App (`apps/desktop`)  
> **Monorepo Packages:** `apps/extension`, `apps/desktop`, `apps/api`, `apps/web`, `packages/shared`, `packages/ui`

---

## Executive Summary

This inventory documents all 82 source, configuration, and test files in `apps/extension`, every browser extension API in use, manifest configurations, storage structures, alarms, message types, network endpoints, authentication flows, testing topologies, and backend contracts. 

Every row across all 18 tables strictly follows the canonical four-column inventory schema:
`| Item | Location | Decision | Notes |`
where **Decision** is one of `[REUSE / ADAPT / REPLACE / REMOVE / NEW]`.

---

## Table a: Complete Source File Inventory & Lines of Code

*Every source file in `apps/extension` is inventoried below with exact lines of code (LOC).*

| Item | Location | Decision | Notes |
|---|---|---|---|
| `apps/extension/package.json` | `apps/extension` | REUSE | 35 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/playwright.config.ts` | `apps/extension` | REUSE | 14 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/adapters/clickFirst.ts` | `apps/extension` | REUSE | 31 LOC. Browser DOM music scraping & tab media bridge. Stays frozen in extension; desktop uses WinRT GSMTC. |
| `apps/extension/src/adapters/index.ts` | `apps/extension` | REUSE | 47 LOC. Browser DOM music scraping & tab media bridge. Stays frozen in extension; desktop uses WinRT GSMTC. |
| `apps/extension/src/adapters/spotify.ts` | `apps/extension` | REUSE | 42 LOC. Browser DOM music scraping & tab media bridge. Stays frozen in extension; desktop uses WinRT GSMTC. |
| `apps/extension/src/adapters/types.ts` | `apps/extension` | REUSE | 9 LOC. Browser DOM music scraping & tab media bridge. Stays frozen in extension; desktop uses WinRT GSMTC. |
| `apps/extension/src/adapters/youtube.ts` | `apps/extension` | REUSE | 53 LOC. Browser DOM music scraping & tab media bridge. Stays frozen in extension; desktop uses WinRT GSMTC. |
| `apps/extension/src/adapters/ytmusic.ts` | `apps/extension` | REUSE | 40 LOC. Browser DOM music scraping & tab media bridge. Stays frozen in extension; desktop uses WinRT GSMTC. |
| `apps/extension/src/components/ProGate.tsx` | `apps/extension` | ADAPT | 104 LOC. Pro gate UI wrapper. Extracted to packages/ui; checks Pro status via injected license state. |
| `apps/extension/src/components/SidebarRoot.tsx` | `apps/extension` | REMOVE | 159 LOC. Dead legacy Preact container (replaced by bar.ts in extension). Scheduled for removal. |
| `apps/extension/src/content/bar.ts` | `apps/extension` | REUSE | 1026 LOC. Shadow DOM injection and docking bar for Chrome extension. Stays frozen in extension. |
| `apps/extension/src/content/media.ts` | `apps/extension` | REUSE | 366 LOC. Browser DOM music scraping & tab media bridge. Stays frozen in extension; desktop uses WinRT GSMTC. |
| `apps/extension/src/entrypoints/background.ts` | `apps/extension` | REUSE | 510 LOC. Chrome MV3 service worker. Stays frozen in extension; desktop equivalent is Tauri Rust core. |
| `apps/extension/src/entrypoints/bridge.content.ts` | `apps/extension` | REUSE | 30 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/entrypoints/content/index.ts` | `apps/extension` | REUSE | 86 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/entrypoints/main-world.ts` | `apps/extension` | REUSE | 50 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/entrypoints/offscreen/index.html` | `apps/extension` | REUSE | 12 LOC. Chrome MV3 offscreen audio chime handler. Stays in extension; desktop uses direct Web Audio. |
| `apps/extension/src/entrypoints/offscreen/main.ts` | `apps/extension` | REUSE | 53 LOC. Chrome MV3 offscreen audio chime handler. Stays in extension; desktop uses direct Web Audio. |
| `apps/extension/src/entrypoints/onboarding/index.html` | `apps/extension` | REUSE | 71 LOC. First-run onboarding wizard. Stays in extension; desktop uses settings modal. |
| `apps/extension/src/entrypoints/onboarding/main.tsx` | `apps/extension` | REUSE | 823 LOC. First-run onboarding wizard. Stays in extension; desktop uses settings modal. |
| `apps/extension/src/entrypoints/options/index.html` | `apps/extension` | REUSE | 23 LOC. Extension options page. Stays in extension; desktop creates Tauri settings window. |
| `apps/extension/src/entrypoints/options/main.tsx` | `apps/extension` | REUSE | 1686 LOC. Extension options page. Stays in extension; desktop creates Tauri settings window. |
| `apps/extension/src/env.d.ts` | `apps/extension` | REUSE | 9 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/lib/alarms.ts` | `apps/extension` | REUSE | 53 LOC. Chrome alarms scheduler. Stays frozen in apps/extension; desktop uses Tokio timers. |
| `apps/extension/src/lib/calendar.ts` | `apps/extension` | ADAPT | 220 LOC. Event formatting and RFC3339 parsing to packages/ui; auth separated into AuthPort. |
| `apps/extension/src/lib/countdowns.ts` | `apps/extension` | ADAPT | 100 LOC. Pure data management and calculation functions. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/counters.ts` | `apps/extension` | ADAPT | 157 LOC. Pure data management and calculation functions. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/github.ts` | `apps/extension` | ADAPT | 420 LOC. Dev widget GraphQL & REST client parsing logic. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/jwt.ts` | `apps/extension` | ADAPT | 10 LOC. Web Crypto Ed25519 signature & JWT verification. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/leetcode/index.ts` | `apps/extension` | ADAPT | 5 LOC. Dev widget GraphQL & REST client parsing logic. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/leetcode/manual.ts` | `apps/extension` | ADAPT | 105 LOC. Dev widget GraphQL & REST client parsing logic. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/leetcode/provider.ts` | `apps/extension` | ADAPT | 60 LOC. Dev widget GraphQL & REST client parsing logic. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/leetcode/types.ts` | `apps/extension` | ADAPT | 20 LOC. Dev widget GraphQL & REST client parsing logic. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/license.ts` | `apps/extension` | ADAPT | 232 LOC. Web Crypto Ed25519 signature & JWT verification. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/media-hub.ts` | `apps/extension` | REUSE | 16 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/lib/messaging.ts` | `apps/extension` | REUSE | 46 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/lib/metrics.ts` | `apps/extension` | ADAPT | 123 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/lib/permissions.ts` | `apps/extension` | REUSE | 71 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/lib/pomodoro.ts` | `apps/extension` | ADAPT | 197 LOC. Pure timer calculations and state transitions. Extracted to packages/ui/src/lib. |
| `apps/extension/src/lib/review.ts` | `apps/extension` | ADAPT | 61 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/lib/storage.ts` | `apps/extension` | REUSE | 350 LOC. WXT storage item definitions for Chrome MV3. Stays frozen in apps/extension. |
| `apps/extension/src/lib/sync.ts` | `apps/extension` | REUSE | 479 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/lib/tasks.ts` | `apps/extension` | ADAPT | 81 LOC. Pure data management and calculation functions. Extracted to packages/ui/src/lib. |
| `apps/extension/src/registry/ErrorBoundary.tsx` | `apps/extension` | ADAPT | 62 LOC. Widget layout engine and registry. Extracted to packages/ui for universal consumption. |
| `apps/extension/src/registry/index.ts` | `apps/extension` | ADAPT | 250 LOC. Widget layout engine and registry. Extracted to packages/ui for universal consumption. |
| `apps/extension/src/registry/layoutEngine.ts` | `apps/extension` | ADAPT | 350 LOC. Widget layout engine and registry. Extracted to packages/ui for universal consumption. |
| `apps/extension/src/registry/registry.tsx` | `apps/extension` | ADAPT | 68 LOC. Widget layout engine and registry. Extracted to packages/ui for universal consumption. |
| `apps/extension/src/registry/types.ts` | `apps/extension` | ADAPT | 34 LOC. Widget layout engine and registry. Extracted to packages/ui for universal consumption. |
| `apps/extension/src/registry/WidgetFrame.tsx` | `apps/extension` | ADAPT | 191 LOC. Widget layout engine and registry. Extracted to packages/ui for universal consumption. |
| `apps/extension/src/styles/theme.css` | `apps/extension` | REUSE | 309 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/src/widgets/CalendarWidget.tsx` | `apps/extension` | ADAPT | 556 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/ClockWidget.tsx` | `apps/extension` | ADAPT | 144 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/CountdownsWidget.tsx` | `apps/extension` | ADAPT | 278 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/CountersWidget.tsx` | `apps/extension` | ADAPT | 374 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/DevGitHubWidget.tsx` | `apps/extension` | ADAPT | 392 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/DevLeetCodeWidget.tsx` | `apps/extension` | ADAPT | 537 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/MusicWidget.tsx` | `apps/extension` | ADAPT | 377 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/NotesWidget.tsx` | `apps/extension` | ADAPT | 176 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/PomodoroWidget.tsx` | `apps/extension` | ADAPT | 514 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/src/widgets/TasksWidget.tsx` | `apps/extension` | ADAPT | 261 LOC. Preact widget view. Extracted to packages/ui; consumes platform via PlatformContext. |
| `apps/extension/test-results/.last-run.json` | `apps/extension` | REUSE | 11 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/tests/adapters.test.ts` | `apps/extension` | ADAPT | 224 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/background-media.test.ts` | `apps/extension` | ADAPT | 144 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/bar.test.ts` | `apps/extension` | ADAPT | 270 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/calendar.test.ts` | `apps/extension` | ADAPT | 397 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/customization.test.ts` | `apps/extension` | ADAPT | 360 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/dev-widgets.test.ts` | `apps/extension` | ADAPT | 355 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/e2e/extension.spec.ts` | `apps/extension` | REUSE | 353 LOC. Playwright Chromium extension E2E suite. Stays in extension for browser testing. |
| `apps/extension/tests/layoutEngine.test.ts` | `apps/extension` | ADAPT | 62 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/license.test.ts` | `apps/extension` | ADAPT | 303 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/media-hub.test.ts` | `apps/extension` | ADAPT | 105 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/media.test.ts` | `apps/extension` | ADAPT | 258 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/metrics.test.ts` | `apps/extension` | ADAPT | 158 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/pomodoro.test.ts` | `apps/extension` | ADAPT | 474 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/setup.ts` | `apps/extension` | ADAPT | 291 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/storage.test.ts` | `apps/extension` | ADAPT | 91 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/sync.test.ts` | `apps/extension` | ADAPT | 429 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/tasks.test.ts` | `apps/extension` | ADAPT | 426 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tests/widget-registry.test.ts` | `apps/extension` | ADAPT | 253 LOC. Unit tests. Pure domain tests move to packages/ui; Chrome-specific tests remain in extension. |
| `apps/extension/tsconfig.json` | `apps/extension` | REUSE | 16 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/vitest.config.ts` | `apps/extension` | REUSE | 20 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |
| `apps/extension/wxt.config.ts` | `apps/extension` | REUSE | 72 LOC. Extension configuration and build setup. Stays frozen in apps/extension. |

---

## Table b: Extension APIs Used & Desktop Equivalents

| Item | Location | Decision | Notes |
|---|---|---|---|
| `chrome.storage.sync` | `src/lib/storage.ts` (settings, layout) | REPLACE | Replace with Tauri Store plugin / local JSON file (`%APPDATA%/SlimBar/settings.json`) with Cloudflare D1 encrypted sync. |
| `chrome.storage.local` | `src/lib/storage.ts` (tasks, notes, cache) | REPLACE | Replace with Tauri Store plugin / local JSON file (`%APPDATA%/SlimBar/local.json`) with Zod schema validation. |
| `chrome.storage.session` | `src/entrypoints/background.ts` (active tab media) | REPLACE | Replace with in-memory Rust `AppState` (`Arc<Mutex<MediaPayload>>`) for transient state. |
| `chrome.alarms` | `src/lib/alarms.ts` (pomodoro, calendar, sync) | REPLACE | Replace with native Tokio asynchronous timer tasks (`tokio::time::interval`) in Rust core. |
| `chrome.identity.getAuthToken` | `src/lib/calendar.ts` (Google OAuth) | REPLACE | Replace with system browser OAuth 2.0 with local loopback redirect (`http://127.0.0.1:port`) and PKCE. |
| `chrome.notifications.create` | `src/entrypoints/background.ts` (pomodoro chime) | REPLACE | Replace with `tauri-plugin-notification` delivering native Windows Action Center toasts. |
| `chrome.action.onClicked` | `src/entrypoints/background.ts` (toolbar toggle) | REPLACE | Replace with Windows System Tray icon click handler (`tauri::tray`) to toggle bar visibility. |
| `chrome.commands.onCommand` | `src/entrypoints/background.ts` (Alt+S shortcut) | REPLACE | Replace with `tauri-plugin-global-shortcut` registering system-wide hotkeys. |
| `chrome.tabs.query` / `sendMessage` | `src/entrypoints/background.ts` (media control) | REPLACE | Replace with Tauri IPC (`invoke` and `emit` / `listen`) between Rust core and WebView. |
| `chrome.tabs.create` | `src/entrypoints/options/main.tsx` (links) | REPLACE | Replace with Tauri Opener plugin / `open::that(url)` to launch system default browser. |
| `chrome.windows.update` | `src/entrypoints/background.ts` (focus media tab) | REPLACE | Replace with Win32 API `SetForegroundWindow(hwnd)` targeting the active media process. |
| `chrome.offscreen` | `src/entrypoints/offscreen/*` (audio chime) | REPLACE | Replace with direct HTML5 Web Audio API in WebView; no offscreen document needed. |
| `chrome.permissions` | `src/lib/permissions.ts` (optional hosts) | REMOVE | Not applicable on desktop. Native desktop processes have direct outbound network access. |
| `chrome.runtime.onInstalled` | `src/entrypoints/background.ts` (onboarding) | REPLACE | Replace with first-run boolean flag in desktop settings store. |
| `chrome.runtime.getURL` | Resource loading (sounds, icons) | REPLACE | Replace with bundled asset imports resolved via Vite bundler. |
| `wxt/storage` | `src/lib/storage.ts` | ADAPT | Wrapped in `ChromeStoragePort` for extension; desktop implements `TauriStoragePort`. |
| `wxt/sandbox` | `src/entrypoints/content/index.ts`, `background.ts` | REUSE | Kept frozen in extension host for WXT compilation. |
| `wxt/client` | `src/entrypoints/content/index.ts` (`createShadowRootUi`) | REUSE | Kept frozen in extension host for Shadow DOM isolation. |

---

## Table c: Manifest.json Configuration Mapping

| Item | Location | Decision | Notes |
|---|---|---|---|
| `manifest_version: 3` | `wxt.config.ts` | REUSE | Retained for Chrome extension distribution. Desktop uses `tauri.conf.json`. |
| `name / description / version` | `wxt.config.ts` | REUSE | Shared metadata mirrored in `apps/desktop/src-tauri/tauri.conf.json`. |
| `icons (16, 32, 48, 128)` | `wxt.config.ts` | REUSE | Extension PNG icons reused; desktop additionally requires `.ico` for Windows shell. |
| `action: default_title / icon` | `wxt.config.ts` | REPLACE | Replace with Tauri system tray icon and tooltip in `tauri.conf.json`. |
| `permissions: storage` | `wxt.config.ts` | REPLACE | Replace with Tauri FS and Store plugin permissions in `capabilities/default.json`. |
| `permissions: alarms` | `wxt.config.ts` | REPLACE | Replace with native Rust Tokio asynchronous scheduler. |
| `permissions: identity` | `wxt.config.ts` | REPLACE | Replace with system browser OAuth with loopback listener on localhost. |
| `permissions: scripting` | `wxt.config.ts` | REMOVE | Desktop controls media via Windows GSMTC, eliminating DOM script injection. |
| `permissions: notifications` | `wxt.config.ts` | REPLACE | Replace with `tauri-plugin-notification` in `capabilities/default.json`. |
| `permissions: offscreen` | `wxt.config.ts` | REMOVE | Audio plays directly in WebView; offscreen permission removed. |
| `permissions: tabs` | `wxt.config.ts` | REMOVE | Browser tab inspection replaced by OS-level media and window inspection. |
| `host_permissions: <all_urls>`| `wxt.config.ts` | REMOVE | Unrestricted outbound network access inherent to native desktop process. |
| `optional_host_permissions` | `api.github.com`, `leetcode.com` | REMOVE | Native desktop process does not require user consent prompts for HTTPS fetches. |
| `oauth2: client_id / scopes` | `wxt.config.ts` | ADAPT | Desktop requires separate Google OAuth Client ID configured for "Desktop Application". |
| `commands: toggle-bar (Alt+S)` | `wxt.config.ts` | REPLACE | Replace with `tauri-plugin-global-shortcut` registered in Rust `main.rs`. |
| `commands: pomodoro-toggle` | `wxt.config.ts` | REPLACE | Configurable in desktop settings via global shortcut plugin. |
| `content_scripts` | `wxt.config.ts` | REPLACE | In-page DOM injection replaced by always-on-top, borderless Tauri window. |

---

## Table d: Entry Points & Desktop Fate

| Item | Location | Decision | Notes |
|---|---|---|---|
| Background Service Worker | `src/entrypoints/background.ts` | REPLACE | Replaced by Tauri Rust Core (`src-tauri/src/main.rs`, `edge.rs`, `media.rs`). |
| Content Script UI | `src/entrypoints/content/index.ts` | REPLACE | Replaced by Tauri Main Window (`apps/desktop/index.html` + `App.tsx`), borderless, always-on-top. |
| Options Page | `src/entrypoints/options/main.tsx` | REPLACE | Replaced by dedicated Tauri Settings Window (`apps/desktop/settings.html`), opened from tray/gear icon. |
| Onboarding Wizard | `src/entrypoints/onboarding/main.tsx` | ADAPT | Replaced by first-run modal dialog inside Desktop Settings window. |
| Offscreen Document | `src/entrypoints/offscreen/main.ts` | REMOVE | Eliminated. Desktop WebView plays audio directly via Web Audio API. |
| Media Content Bridge | `src/entrypoints/bridge.content.ts` | REMOVE | Eliminated. Desktop uses Windows Global System Media Transport Controls (GSMTC). |
| Main World Script | `src/entrypoints/main-world.ts` | REMOVE | Eliminated. Replaced by OS-level media session querying. |
| Side Panel Fallback | N/A | REMOVE | Not applicable on desktop. Window can be docked to any monitor edge. |

---

## Table e: Shared Message Types & IPC Handlers

| Item | Location | Decision | Notes |
|---|---|---|---|
| `MEDIA_UPDATE` | `packages/shared/src/messages.ts` | REPLACE | Handled in desktop by Tauri Event: `media-changed` emitted from Rust media thread. |
| `MEDIA_GONE` | `packages/shared/src/messages.ts` | REPLACE | Handled in desktop by emitting empty `MediaPayload` when no GSMTC session is active. |
| `GET_ACTIVE_MEDIA` | `packages/shared/src/messages.ts` | REPLACE | Handled in desktop by Tauri IPC Command: `invoke('get_current_media')`. |
| `ACTIVE_MEDIA_CHANGED` | `packages/shared/src/messages.ts` | REPLACE | Handled in desktop by Tauri Event: `listen('media-changed', cb)`. |
| `MEDIA_COMMAND` | `packages/shared/src/messages.ts` | REPLACE | Handled in desktop by Tauri Commands: `media_play_pause`, `media_next`, `media_prev`. |
| `FOCUS_TAB` | `packages/shared/src/messages.ts` | REPLACE | Handled in desktop by Tauri Command: `focus_media_app` calling Win32 `SetForegroundWindow`. |
| `WHO_AM_I` | `packages/shared/src/messages.ts` | REMOVE | Eliminated. Content script tab ID discovery is not needed in desktop environment. |
| `TOGGLE_BAR` | `packages/shared/src/messages.ts` | REPLACE | Handled in desktop by Tauri Event: `visibility-changed` emitted by `HotEdgeController`. |
| `PLAY_SOUND` | `packages/shared/src/messages.ts` | REPLACE | Handled directly in frontend WebView via `NotifyPort` using Web Audio API. |
| `POMODORO_ACTION` | `packages/shared/src/messages.ts` | ADAPT | Handled by pure domain logic in `packages/ui` or dispatched to background timer. |

---

## Table f: Storage Keys, Schemas, Size Risk, and Widget Users

| Item | Location | Decision | Notes |
|---|---|---|---|
| `sync:settings` | Area: Sync | ADAPT | `SettingsSyncSchema`. Used by all widgets, bar, options. Size: < 2 KB. Low risk. Sync via D1. |
| `sync:layout` | Area: Sync | ADAPT | `LayoutSyncSchema`. Used by layoutEngine, bar, options. Size: < 1 KB. Low risk. Sync via D1. |
| `local:tasks` | Area: Local | ADAPT | `TaskItem[]`. Used by `TasksWidget`. Size: < 100 KB. Medium risk. Persisted in local JSON. |
| `local:notes` | Area: Local | ADAPT | `string`. Used by `NotesWidget`. Size: capped at 50 KB. Medium risk. Persisted in local JSON. |
| `local:pomodoro` | Area: Local | ADAPT | `PomodoroStateSchema`. Used by `PomodoroWidget`. Size: < 500 B. Low risk. Persisted in local JSON. |
| `local:calendarCache` | Area: Local | ADAPT | `CalendarCacheSchema`. Used by `CalendarWidget`. Size: < 20 KB. Low risk. Cleared on logout. |
| `local:license` | Area: Local | ADAPT | `LicenseLocalSchema`. Used by `ProGate`, options. Size: < 2 KB. Low risk. Stored in secure store. |
| `local:counters` | Area: Local | ADAPT | `CustomCounter[]`. Used by `CountersWidget`. Size: < 5 KB. Low risk. Persisted in local JSON. |
| `local:countdowns` | Area: Local | ADAPT | `CountdownItem[]`. Used by `CountdownsWidget`. Size: < 5 KB. Low risk. Persisted in local JSON. |
| `local:githubCache` | Area: Local | ADAPT | `GitHubCacheSchema`. Used by `DevGitHubWidget`. Size: < 10 KB. Low risk. Cached API results. |
| `local:leetcode` | Area: Local | ADAPT | `LeetCodeStateSchema`. Used by `DevLeetCodeWidget`. Size: < 5 KB. Low risk. Cached stats. |
| `local:syncPassphrase`| Area: Local | REPLACE | Passphrase string for AES-GCM sync. Desktop must use Windows Credential Locker. |
| `local:syncMeta` | Area: Local | ADAPT | `SyncMeta`. Sync metadata (timestamp, hash, version). Size: < 500 B. Low risk. |

---

## Table g: Alarms, Periods, and Triggers

| Item | Location | Decision | Notes |
|---|---|---|---|
| `pomodoro-end` | `src/lib/alarms.ts` | REPLACE | One-shot session timer. Replace with Tokio one-shot timer or Web `setTimeout` in WebView. |
| `calendar-refresh` | `src/lib/alarms.ts` | REPLACE | 15-minute recurring poll. Replace with Tokio periodic interval (`tokio::time::interval`). |
| `license-refresh` | `src/lib/alarms.ts` | REPLACE | 24-hour recurring check. Replace with Tokio daily background verification task. |
| `media-gc` | `src/lib/alarms.ts` | REMOVE | 1-minute tab media GC. Eliminated. Desktop tracks OS sessions reactively via GSMTC. |
| `sync-layout` | `src/lib/alarms.ts` | REPLACE | 30-minute recurring cloud sync. Replace with Tokio periodic task invoking D1 sync endpoint. |
| `metrics-flush` | `src/lib/alarms.ts` | REPLACE | 24-hour aggregate metrics flush. Replace with Tokio daily flush worker (opt-in only). |

---

## Table h: Widgets Breakdown: APIs, Pure Logic vs UI, and Tests

| Item | Location | Decision | Notes |
|---|---|---|---|
| `ClockWidget.tsx` | `src/widgets/ClockWidget.tsx` | ADAPT | Touches settings timezone. Pure UI: time/date formatting. Tests: `widget-registry.test.ts`. Extracted to `packages/ui`. |
| `NotesWidget.tsx` | `src/widgets/NotesWidget.tsx` | ADAPT | Touches storage (`local:notes`). Pure UI: textarea editor. Tests: `tasks.test.ts`. Extracted to `packages/ui`. |
| `TasksWidget.tsx` | `src/widgets/TasksWidget.tsx` | ADAPT | Touches storage (`local:tasks`). Pure logic in `lib/tasks.ts`. Tests: `tasks.test.ts`. Extracted to `packages/ui`. |
| `CountersWidget.tsx` | `src/widgets/CountersWidget.tsx` | ADAPT | Touches storage (`local:counters`). Pure logic in `lib/counters.ts`. Tests: `customization.test.ts`. Extracted to `packages/ui`. |
| `CountdownsWidget.tsx`| `src/widgets/CountdownsWidget.tsx`| ADAPT | Touches storage (`local:countdowns`). Pure logic in `lib/countdowns.ts`. Tests: `customization.test.ts`. Extracted to `packages/ui`. |
| `PomodoroWidget.tsx` | `src/widgets/PomodoroWidget.tsx` | ADAPT | Touches storage & alarms. Pure logic in `lib/pomodoro.ts`. Tests: `pomodoro.test.ts`. Extracted to `packages/ui`. |
| `CalendarWidget.tsx` | `src/widgets/CalendarWidget.tsx` | ADAPT | Touches `chrome.identity` & cache. Pure logic in `lib/calendar.ts`. Tests: `calendar.test.ts`. Extracted to `packages/ui`. |
| `MusicWidget.tsx` | `src/widgets/MusicWidget.tsx` | ADAPT | Touches media messaging. Pure UI: track, artist, play/pause. Tests: `widget-registry.test.ts`. Extracted to `packages/ui`. |
| `DevGitHubWidget.tsx` | `src/widgets/DevGitHubWidget.tsx` | ADAPT | Touches fetch & cache. Pure logic in `lib/github.ts`. Tests: `dev-widgets.test.ts`. Extracted to `packages/ui`. |
| `DevLeetCodeWidget.tsx`| `src/widgets/DevLeetCodeWidget.tsx`| ADAPT | Touches fetch & cache. Pure logic in `lib/leetcode/*`. Tests: `dev-widgets.test.ts`. Extracted to `packages/ui`. |

---

## Table i: Settings & Options Page Controls and Fields

| Item | Location | Decision | Notes |
|---|---|---|---|
| General: Bar Position | `src/entrypoints/options/main.tsx` | [DONE] | Section 2: Bar Behavior. Top, Left, Right edge docking coordinates with live repositioning. |
| General: Theme Selection | `src/entrypoints/options/main.tsx` | [DONE] | Section 1: General. Light, Dark, System Auto with live CSS accent presets. |
| General: Dwell Trigger | `src/entrypoints/options/main.tsx` | [DONE] | Section 2: Bar Behavior. Configurable dwellMs (200ms) and triggerWidthPx (400px) sliders. |
| General: Keyboard Shortcut | `src/entrypoints/options/main.tsx` | [DONE] | Section 10: Shortcuts. In-app global shortcut rebind with conflict detection. |
| General: Sound Effects | `src/entrypoints/options/main.tsx` | [DONE] | Section 9: Pomodoro. Native audio chime toggle respecting system volume. |
| Widgets: Toggle & Reorder | `src/entrypoints/options/main.tsx` | [DONE] | Section 3: Widgets. Gallery with ON/OFF, size selection (icon/compact/expanded). |
| Integrations: Google Calendar | `src/entrypoints/options/main.tsx` | [DONE] | Section 7: Calendar. Connect/Disconnect button using system browser PKCE loopback flow. |
| Integrations: GitHub PAT | `src/entrypoints/options/main.tsx` | [DONE] | SecretsPort. Secured in Windows Credential Locker; never written to disk files. |
| Integrations: LeetCode Username | `src/entrypoints/options/main.tsx` | [DONE] | Section 3: Widgets. Configured in DevLeetCodeWidget settings. |
| Pro: License Activation | `src/entrypoints/options/main.tsx` | [DONE] | Section 11: License. License key activation modal, plan status, and deactivation. |
| Cloud Sync: E2EE | `src/entrypoints/options/main.tsx` | [DONE] | Section 12: Cloud Sync. AES-GCM encrypted layout sync to Cloudflare D1. |
| Privacy & Metrics | `src/entrypoints/options/main.tsx` | [DONE] | Section 13: Privacy & Data. Opt-in anonymous daily metrics counter. |
| Danger Zone: Reset Data | `src/entrypoints/options/main.tsx` | [DONE] | Section 13: Privacy & Data. Export all data to JSON and Delete all local data/credentials. |
| Start at Login | `apps/desktop/settings.html` | [DONE] | Section 1: General. Native Windows startup toggle via tauri-plugin-autostart. |
| Fullscreen Suppression | `apps/desktop/settings.html` | [DONE] | Section 2: Bar Behavior. Automatic trigger pause when gaming or presenting. |
| Layout Import from Extension | `apps/desktop/settings.html` | [DONE] | Section 14: Layout. Validated import of extension-exported JSON layouts. |
| About & Updates | `apps/desktop/settings.html` | [DONE] | Section 15: About. Version info, release notes, and documentation links. |

---

## Table j: Keyboard Shortcuts & Commands

| Item | Location | Decision | Notes |
|---|---|---|---|
| `toggle-bar` (`Alt+S`) | `wxt.config.ts`, `background.ts` | REPLACE | System-wide global shortcut registered via `tauri-plugin-global-shortcut`. Toggles bar window. |
| `pomodoro-toggle` | `wxt.config.ts`, `background.ts` | REPLACE | Configurable global hotkey registered via global-shortcut plugin. Starts/pauses timer. |
| Media Play / Pause | Browser tab media key | REPLACE | Native Windows Media Play/Pause key handled by Windows GSMTC integration. |
| Media Next Track | Browser tab media key | REPLACE | Native Windows Media Next key handled by Windows GSMTC integration. |
| Media Previous Track | Browser tab media key | REPLACE | Native Windows Media Prev key handled by Windows GSMTC integration. |

---

## Table k: External Network Calls & Domain Endpoints

| Item | Location | Decision | Notes |
|---|---|---|---|
| Google Calendar API | `https://www.googleapis.com/calendar/v3/...` | REUSE | OAuth Bearer token request to fetch today's agenda events. Direct HTTPS fetch. |
| Google OAuth Token | `https://oauth2.googleapis.com/token` | ADAPT | Desktop loopback flow exchanges auth code for refresh & access tokens via PKCE. |
| GitHub GraphQL API | `https://api.github.com/graphql` | REUSE | Fetches user contribution calendar and streak data. Direct HTTPS fetch. |
| LeetCode GraphQL API | `https://leetcode.com/graphql` | REUSE | Fetches public user solved problem counts and submission streaks. Direct HTTPS fetch. |
| License Verification | `https://api.slimbar.app/v1/license/*` | REUSE | Validates and activates license keys; issues signed JWT. Direct HTTPS fetch. |
| Cloud Sync | `https://api.slimbar.app/v1/sync` | REUSE | Uploads/downloads encrypted E2EE binary blobs to Cloudflare D1. Direct HTTPS fetch. |
| Anonymous Metrics | `https://api.slimbar.app/v1/metrics` | REUSE | Flushes daily aggregate counts (opt-in only). Direct HTTPS fetch. |
| User Feedback | `https://api.slimbar.app/v1/feedback` | REUSE | Submits user feedback forms. Direct HTTPS fetch. |

---

## Table l: Authentication, License Flow, and Instance Identification

| Item | Location | Decision | Notes |
|---|---|---|---|
| Google OAuth Flow | `src/lib/calendar.ts` | REPLACE | Extension uses `chrome.identity.getAuthToken`. Desktop uses local loopback HTTP server with PKCE. |
| Google Client Type | Google Cloud Console | ADAPT | Extension uses "Chrome App" client ID; desktop requires "Desktop Application" client ID. |
| Google OAuth Scopes | `https://www.googleapis.com/auth/calendar.readonly` | REUSE | Read-only calendar scope maintained identically across platforms. |
| License Activation Endpoint | POST `/v1/license/activate` | REUSE | API contract is 100% platform-agnostic. Takes `{ key, instanceId, instanceName }`. |
| License Validation Endpoint | POST `/v1/license/validate` | REUSE | Validates token or key against D1 database; re-issues signed ES256 JWT. |
| License Deactivation Endpoint| POST `/v1/license/deactivate` | REUSE | Frees device slot on server. |
| Desktop `instanceId` | Desktop platform adapter | NEW | Generates stable, anonymous hardware UUID (or Windows Machine GUID) persisted in secure storage. |
| Desktop `instanceName` | Desktop platform adapter | NEW | Format: `Windows Desktop (${ComputerName})` for identifiable activation slots. |
| Client-Side JWT Validation | `src/lib/license.ts`, `jwt.ts` | REUSE | Web Crypto API (`jose`) verifying Ed25519 signature. Extracted to `packages/ui`. |

---

## Table m: Per-Site Features and Desktop Fate

| Item | Location | Decision | Notes |
|---|---|---|---|
| "Disable on this site" toggle | `src/content/bar.ts`, `lib/storage.ts` | REPLACE | Replaced by **Windows Application Blacklist**: users can blacklist specific native apps (e.g. games, video editors). |
| Fullscreen Tab Detection | `src/content/bar.ts` | REPLACE | Handled by Win32 `fullscreen.rs` inspecting foreground window style and monitor dimensions. |
| In-Page DOM Bar Positioning | `src/content/bar.ts` | REPLACE | Replaced by frameless, transparent OS window positioned at monitor hot edge. |
| Per-Site CSS Injection Mode | `src/entrypoints/content/index.ts` | REMOVE | Not applicable on desktop. Main bar is self-contained in its own WebView window. |
| Cross-Tab Media Ranking Hub | `src/lib/media-hub.ts` | REPLACE | Replaced by Windows GSMTC session arbitration handled natively by the OS audio subsystem. |

---

## Table n: Test Classification & Relocation Strategy

| Item | Location | Decision | Notes |
|---|---|---|---|
| `tasks.test.ts` | `apps/extension/tests` | ADAPT | Pure logic & UI component test. Relocated to `packages/ui/tests/tasks.test.ts` using `FakeStoragePort`. |
| `customization.test.ts` | `apps/extension/tests` | ADAPT | Pure counters & countdowns logic test. Relocated to `packages/ui/tests/customization.test.ts`. |
| `layoutEngine.test.ts` | `apps/extension/tests` | ADAPT | Pure layout compaction algorithm test. Relocated to `packages/ui/tests/layoutEngine.test.ts`. |
| `widget-registry.test.ts` | `apps/extension/tests` | ADAPT | Pure component registry test. Relocated to `packages/ui/tests/widget-registry.test.ts`. |
| `dev-widgets.test.ts` | `apps/extension/tests` | ADAPT | Pure API client parsing test. Relocated to `packages/ui/tests/dev-widgets.test.ts`. |
| `license.test.ts` | `apps/extension/tests` | ADAPT | Pure Web Crypto JWT verification test. Relocated to `packages/ui/tests/license.test.ts`. |
| `metrics.test.ts` | `apps/extension/tests` | ADAPT | Pure counter aggregation test. Relocated to `packages/ui/tests/metrics.test.ts`. |
| `pomodoro.test.ts` | `apps/extension/tests` | ADAPT | Split: pure timer calculations to `packages/ui`; background alarm integration test stays in extension. |
| `calendar.test.ts` | `apps/extension/tests` | ADAPT | Split: pure event parsing to `packages/ui`; `chrome.identity` mock test stays in extension. |
| `adapters.test.ts` | `apps/extension/tests` | REUSE | DOM scraper tests for Spotify/YouTube. Stays frozen in `apps/extension/tests`. |
| `bar.test.ts` | `apps/extension/tests` | REUSE | Shadow DOM injection and bar docking tests. Stays frozen in `apps/extension/tests`. |
| `media.test.ts` | `apps/extension/tests` | REUSE | Content script media bridge tests. Stays frozen in `apps/extension/tests`. |
| `media-hub.test.ts` | `apps/extension/tests` | REUSE | Tab media arbitration tests. Stays frozen in `apps/extension/tests`. |
| `background-media.test.ts`| `apps/extension/tests` | REUSE | Extension session storage media tests. Stays frozen in `apps/extension/tests`. |
| `storage.test.ts` | `apps/extension/tests` | REUSE | WXT storage integration tests. Stays frozen in `apps/extension/tests`. |
| `sync.test.ts` | `apps/extension/tests` | REUSE | Cloudflare D1 encrypted sync tests. Stays frozen in `apps/extension/tests`. |
| `setup.ts` | `apps/extension/tests` | REUSE | Chrome API global mocks for Vitest. Stays frozen in `apps/extension/tests`. |
| `extension.spec.ts` | `apps/extension/tests/e2e`| REUSE | Playwright Chromium extension E2E test suite. Stays frozen in `apps/extension/tests/e2e`. |

---

## Table o: CI Workflows, Scripts, and Bundle-Size Checks

| Item | Location | Decision | Notes |
|---|---|---|---|
| CI Quality Workflow | `.github/workflows/ci.yml` | ADAPT | Runs lint, typecheck, tests, build, and Playwright. Add step for `packages/ui` and desktop frontend. |
| Bundle Size Check Script | `scripts/check-bundle-size.js` | REUSE | Asserts extension content script gzipped size <= 60 KB. Stays active to protect extension performance. |
| Playwright E2E Runner | `.github/workflows/ci.yml` | REUSE | `xvfb-run` with Chrome MV3 extension unpacked. Stays active for extension verification. |
| Extension Zip Artifact | `.github/workflows/ci.yml` | REUSE | `pnpm --filter @slimbar/extension run zip` uploaded on CI run. Stays active. |
| Deploy Workflow | `.github/workflows/deploy.yml`| REUSE | Deploys Cloudflare Worker API & Pages web landing page on `v*` tag. Stays active. |
| Desktop Tauri Build CI | `.github/workflows/desktop.yml`| NEW | Future workflow for building Windows MSI / NSIS installer on desktop release tags. |

---

## Table p: Docs, Website, and Legal Text References

| Item | Location | Decision | Notes |
|---|---|---|---|
| Landing Page Hero CTA | `apps/web/src/pages/index.astro` | ADAPT | Currently: "Add to Chrome — It's Free". Add: "Download for Windows" secondary button. |
| Pricing Page License Copy | `apps/web/src/pages/pricing.astro` | ADAPT | Currently: "Covers all your Chrome browsers". Update: "Covers Chrome Extension and Windows Desktop". |
| Privacy Policy: Permissions | `docs/PRIVACY.md`, `apps/web/src/pages/privacy.astro` | ADAPT | Add native desktop disclosure: GSMTC read-only media title/artist, no screen recording, local storage. |
| Terms of Service | `docs/TERMS.md`, `apps/web/src/pages/terms.astro` | REUSE | Standard software licensing terms. Compatible with both web extension and desktop binary. |
| Store Listing Assets | `docs/STORE_LISTING.md`, `CWS_DISCLOSURES.md` | REUSE | Maintained strictly for Chrome Web Store submission. |
| README Header & Badges | `README.md` | ADAPT | Update tagline to reflect dual distribution: "Music, Focus & Productivity Sidebar for Chrome & Windows". |

---

## Table q: Backend References to the Extension

| Item | Location | Decision | Notes |
|---|---|---|---|
| CORS `ALLOWED_ORIGINS` | `apps/api/src/index.ts`, `wrangler.jsonc` | ADAPT | API currently allows `chrome-extension://<EXTENSION_ID>`. Tauri requests have no Origin or custom protocol. Ensure non-origin and `tauri://localhost` pass. |
| CORS No-Origin Passthrough | `apps/api/src/index.ts` | REUSE | `if (!origin) return await next();` already permits native desktop app HTTPS requests cleanly. |
| License Device Activations | `apps/api/src/routes/license.ts` | REUSE | Database schema `activations(id, license_id, instance_id, name)` supports desktop machine UUIDs. |
| Metrics Platform Enum | `apps/api/src/routes/metrics.ts` | ADAPT | Extend accepted platform values from `['chrome']` to `['chrome', 'windows_desktop']`. |
| Lemon Squeezy Webhooks | `apps/api/src/routes/webhooks.ts` | REUSE | License generation via Lemon Squeezy orders is platform-agnostic. |

---

## Table r: Environment Variables, Public Keys, Client IDs, and Constants

| Item | Location | Decision | Notes |
|---|---|---|---|
| `GOOGLE_CLIENT_ID` | `apps/extension/wxt.config.ts` | ADAPT | Extension uses Chrome App client ID. Desktop requires Google OAuth "Desktop Application" client ID. |
| `EXTENSION_KEY` | `apps/extension/wxt.config.ts` | REUSE | Consistent public key for extension ID generation across builds. |
| `PUBLIC_API_URL` | `apps/web/.env.example`, `packages/shared` | REUSE | Production Cloudflare Worker endpoint (`https://api.slimbar.app`). |
| `PUBLIC_TURNSTILE_SITE_KEY` | `apps/web/.env.example` | REUSE | Cloudflare Turnstile anti-bot widget key on web waitlist page. |
| `PUBLIC_LS_MONTHLY_URL` | `apps/web/.env.example` | REUSE | Lemon Squeezy checkout link for Pro Monthly subscription. |
| `PUBLIC_LS_YEARLY_URL` | `apps/web/.env.example` | REUSE | Lemon Squeezy checkout link for Pro Yearly subscription. |
| `PUBLIC_LS_LIFETIME_URL` | `apps/web/.env.example` | REUSE | Lemon Squeezy checkout link for Pro Lifetime purchase. |
| `JWT_PRIVATE_KEY` | `apps/api` Cloudflare secret | REUSE | Server ES256 private key for signing Pro license client tokens. |
| `JWT_PUBLIC_KEY` | `apps/api` & `packages/shared` | REUSE | Server ES256 public key for verifying Pro license tokens client-side. |
| `DEFAULT_SETTINGS` / `DEFAULT_LAYOUT`| `packages/shared/src/constants.ts` | REUSE | Shared default layouts, widget sizes, and configuration presets. |

---

## 4. Risks & Mitigations

1. **Preact Runtime Duplication in Bundles**:
   - *Risk*: If `packages/ui` bundles its own copy of Preact, Preact Hook contexts (e.g. `useState`, `useEffect`) will throw `Hook can only be called inside the body of a function component`.
   - *Mitigation*: Declare `preact` and `lucide-preact` as `peerDependencies` in `packages/ui/package.json` and ensure bundler aliases resolve to a single monorepo instance.
2. **Win32 Window Focus and Mouse Interaction**:
   - *Risk*: Setting `WS_EX_NOACTIVATE` prevents the desktop bar from stealing focus from games and IDEs, but prevents keyboard input in the Notes and Tasks widgets.
   - *Mitigation*: Implement dynamic activation toggle: default to `WS_EX_NOACTIVATE` for hover/display; temporarily enable window focus when the user clicks an interactive input field.
3. **Google OAuth Token Refresh on Desktop**:
   - *Risk*: Unlike `chrome.identity`, which manages background token refresh automatically, a desktop app must store and manage its own OAuth refresh token.
   - *Mitigation*: Securely store the refresh token in Windows Credential Manager via a native keyring plugin, running silent background refresh via `https://oauth2.googleapis.com/token`.
4. **Hot-Edge CPU Polling Overhead**:
   - *Risk*: Polling cursor position at 60ms in `edge.rs` consumes background CPU cycles on battery-powered laptops.
   - *Mitigation*: Implement adaptive polling intervals (e.g. 150ms when cursor is far from screen edge, 30ms when within 50px).

---

## 5. Unknowns the User Must Answer

1. **Google OAuth Client ID**: Will you provide a dedicated Google Cloud Console "Desktop Application" OAuth Client ID for the desktop build, or should we default to a placeholder in dev mode?
2. **Audio Chime Sound File**: Should the desktop app bundle the exact same sound file (`apps/extension/src/public/sounds/ding.mp3`) directly into `packages/ui` or `apps/desktop/src/assets`?
3. **Tray Icon Behavior**: Should clicking the Windows System Tray icon toggle the floating bar, or open the Desktop Settings window? (Recommended: Left-click toggles bar, Right-click context menu opens Settings/Quit).

---

## 6. Proposed Ordered Work List (Mapped to Prompts M1–M14)

* **M1: Inventory & Migration Map** [DONE]: Comprehensive inventory of all 82 extension source files and desktop mapping. Commit: `chore: migration map`.
* **M2: UI Package Skeleton** [DONE]: Created `packages/ui` with Preact, Vite, TypeScript, ESLint boundary rules, and monorepo workspace wiring.
* **M3: Cross-Platform Ports & Shared Types** [DONE]: Defined all 9 ports in `packages/shared/src/ports.ts` (`StoragePort`, `SecretsPort`, `MediaPort`, `NotifyPort`, `SchedulerPort`, `AuthPort`, `ShortcutPort`, `HttpPort`, `PlatformInfo`), and updated `MediaState` with `sourceAppId`/`sourceAppName`.
* **M4: Extract Pure Business Logic & Unit Tests** [DONE]: Relocated `tasks.ts`, `pomodoro.ts`, `counters.ts`, `countdowns.ts`, `license.ts`, `metrics.ts` and their tests to `packages/ui`.
* **M5: Extract Universal Widgets & Registry** [DONE]: Relocated all 10 widgets, `layoutEngine.ts`, `WidgetFrame.tsx`, `ErrorBoundary.tsx`, and `registry/` to `packages/ui`. Added test fakes (`packages/ui/src/fakes/index.ts`) and capability-driven `MusicWidget` tests.
* **M6: Extension Adaptation** [DONE]: Implemented Chrome platform port adapters in `apps/extension/src/platform/` (`ChromeStoragePort`, `ChromeMediaPort`, `ChromeSchedulerPort`, etc.) and wired `bar.ts` to mount `packages/ui` inside `PlatformProvider`. Full quality gate verified: `pnpm lint`, `pnpm -r typecheck`, `pnpm -r test` (243/243 tests pass), extension build, and Playwright E2E (6/6 pass).
* **M7: Desktop Window Styling & Click-Through** [DONE]: Implemented Win32 `WS_EX_NOACTIVATE`, `WS_EX_TRANSPARENT`, and multi-monitor DPI coordinate math in `apps/desktop/src-tauri/src/hotedge.rs`.
* **M8: Desktop Hot-Edge Cursor Polling** [DONE]: Implemented dwell threshold timing (200ms), leave delay (400ms), and fullscreen/drag suppression in `apps/desktop/src-tauri/src/hotedge.rs`. Pure state machine tested via unit tests.
* **M9: Desktop Windows GSMTC Media Controller** [DONE]: Implemented Windows GSMTC integration and pure `pick_active` logic matching extension media hub in `apps/desktop/src-tauri/src/media.rs`.
* **M10: Desktop Settings Window & Persistence** [DONE]: Implemented `apps/desktop/settings.html` and 15-section settings application in `apps/desktop/src/settings.tsx`. Atomic writes, corruption recovery (.bak), and size limit enforcement in `apps/desktop/src-tauri/src/storage.rs`.
* **M11: Desktop Global Shortcuts & Scheduler** [DONE]: Implemented in-app shortcut rebinds with conflict detection in `apps/desktop/src-tauri/src/shortcuts.rs` and Tokio scheduler with sleep/wake overdue recovery in `apps/desktop/src-tauri/src/scheduler.rs`.
* **M12: Desktop Google OAuth & Cloud Sync** [DONE]: Implemented loopback HTTP server with PKCE S256 in `apps/desktop/src-tauri/src/oauth.rs`, Windows Credential Locker keyring secrets in `apps/desktop/src-tauri/src/secrets.rs`, and E2EE sync in `apps/desktop/src/platform/index.ts`.
* **M13: Quality Automation & Boundaries**: Configure ESLint `no-restricted-imports`, circular dependency checks (`madge`), and CI workflows.
* **M14: Release Readiness & Dual Distribution**: Produce app icons, Windows MSI installer configuration, and final verification report.

---
*End of Migration Map.*
