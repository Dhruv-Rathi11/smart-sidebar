# SlimBar Architecture: Desktop Migration Map

> **Stage 1 Platform Translation Reference**  
> **Status:** PROPOSED — AWAITING USER APPROVAL  
> **Source Platform:** Chrome MV3 Extension (`apps/extension`)  
> **Target Platform:** Windows Tauri v2 Native Desktop App (`apps/desktop`)

---

## Overview

This document provides a comprehensive, field-by-field and API-by-API mapping between the Chrome MV3 Extension architecture and the native Windows Desktop architecture powered by Tauri v2 and Rust. It ensures that 100% of capabilities are accounted for, with zero feature loss, zero security regressions, and clean separation of concerns.

---

## Table a: Chrome / Browser APIs to Desktop Equivalents

| Chrome / Browser API | Extension Usage Location | Desktop Equivalent (Tauri v2 / Win32 / Web Standard) | Strategy & Fallback |
|---|---|---|---|
| `chrome.storage.sync` | `src/lib/storage.ts` (settings, layout) | Tauri Plugin Store / Local JSON (`%APPDATA%/SlimBar/settings.json`) | Encrypted sync via existing Cloudflare Worker D1 sync endpoint (`/v1/sync`). |
| `chrome.storage.local` | `src/lib/storage.ts` (tasks, notes, pomodoro, cache) | Tauri Plugin Store / SQLite (`%APPDATA%/SlimBar/local.json`) | Direct filesystem persistence with schema validation via Zod. |
| `chrome.storage.session` | `src/entrypoints/background.ts` (active tab media cache) | In-memory Rust `AppState` (`Arc<Mutex<MediaPayload>>`) | Transient session state maintained during process lifetime. |
| `chrome.alarms` | `src/lib/alarms.ts` (pomodoro, calendar refresh, sync) | Tokio async timer tasks / `std::thread::sleep` in Rust | Rust background threads with `tokio::time::interval` emitting Tauri events to frontend. |
| `chrome.identity.getAuthToken` | `src/lib/calendar.ts` (Google OAuth token) | System browser OAuth 2.0 with loopback redirect (`http://127.0.0.1:port`) | Secure token exchange via PKCE; tokens saved in Windows Credential Locker or encrypted store. |
| `chrome.notifications.create` | `src/entrypoints/background.ts` (pomodoro chime/break) | Tauri Notification Plugin (`@tauri-apps/plugin-notification`) or Win32 Toast | Native Windows Action Center toast notifications with action buttons. |
| `chrome.action.onClicked` | `src/entrypoints/background.ts` (toolbar click) | Windows System Tray icon click handler (`tauri::tray`) | Clicking tray icon toggles bar visibility or opens settings window. |
| `chrome.commands.onCommand` | `src/entrypoints/background.ts` (Alt+S shortcut) | `tauri-plugin-global-shortcut` | OS-wide global hotkey (`Alt+S`) hooked into `HotEdgeController::toggle()`. |
| `chrome.tabs.query` / `sendMessage` | `src/entrypoints/background.ts` (media control, toggle) | Tauri IPC (`invoke` and `emit` / `listen`) | Decoupled from browser tabs; bar communicates directly with Rust core. |
| `chrome.tabs.create` | `src/entrypoints/options/main.tsx` (external links) | Tauri Opener Plugin / `open::that(url)` in Rust | Opens URL in the user's default OS web browser. |
| `chrome.windows.update` | `src/entrypoints/background.ts` (focus media tab) | Win32 `SetForegroundWindow(hwnd)` | Focuses the native window of the application playing media. |
| `chrome.offscreen` | `src/entrypoints/offscreen/*` (audio chime playback) | Web Audio API inside WebView or Rust native audio (`rodio`) | No offscreen document required; desktop WebView has full audio playback rights. |
| `chrome.permissions` | `src/lib/permissions.ts` (optional host permissions) | N/A (Desktop has native network access) | Desktop app has unrestricted outbound network access to GitHub/LeetCode APIs. |
| `chrome.runtime.onInstalled` | `src/entrypoints/background.ts` (first run onboarding) | First-run flag in settings store (`first_run: true`) | If flag is unset, show onboarding window on initial application launch. |
| `chrome.runtime.getURL` | Resource loading (sounds, icons) | Asset protocol / Vite bundled assets (`import icon from '@/assets/...'`) | Packaged assets bundled directly into the compiled desktop binary. |

---

## Table b: Manifest.json Configuration Mapping

| Manifest Field | Extension Value | Desktop Equivalent | Desktop Mechanism |
|---|---|---|---|
| `permissions: storage` | `storage` | Tauri FS / Store permissions | `capabilities/default.json` granting store access. |
| `permissions: alarms` | `alarms` | Native Tokio asynchronous runtime | Rust background worker threads. |
| `permissions: identity` | `identity` | System browser OAuth loopback | Native local HTTP listener on random high port. |
| `permissions: scripting` | `scripting` | N/A (Desktop does not inject into browser DOM) | Desktop queries Windows GSMTC instead of DOM scraping. |
| `permissions: notifications` | `notifications` | `tauri-plugin-notification` | Windows Toast Notification API (`WinRT`). |
| `permissions: offscreen` | `offscreen` | N/A | Direct HTML5 `Audio` element in WebView. |
| `permissions: tabs` | `tabs` | N/A | Desktop controls media via Windows GSMTC session manager. |
| `host_permissions` | `<all_urls>` | N/A (Desktop process) | Native OS network stack. |
| `optional_host_permissions` | `api.github.com`, `leetcode.com` | N/A | Direct HTTPS fetch from desktop frontend/Rust. |
| `oauth2: client_id` | Google OAuth Client ID | Desktop OAuth Client ID | Google Cloud Console "Desktop Application" client ID. |
| `commands: toggle-bar` | `Alt+S` | Global shortcut `Alt+S` | `tauri-plugin-global-shortcut` registered in `main.rs`. |
| `commands: pomodoro-toggle` | Hotkey | Global shortcut | Configurable in desktop settings. |

---

## Table c: Entry Points and Desktop Fate

| Extension Entrypoint | Location in Extension | Purpose | Desktop Fate / Mapping |
|---|---|---|---|
| Background Service Worker | `src/entrypoints/background.ts` | Core daemon: alarms, media coordinator, messaging | Handled by Tauri Rust Core (`src-tauri/src/main.rs`, `edge.rs`, `media.rs`). |
| Content Script UI | `src/entrypoints/content/index.ts` | Injects floating bar into web page DOM | Tauri Main Window (`apps/desktop/index.html` + `App.tsx`), borderless, always-on-top. |
| Options Page | `src/entrypoints/options/main.tsx` | Widget customization, settings, licensing | Separate Tauri Settings Window (`apps/desktop/settings.html`), opened from tray or bar gear icon. |
| Onboarding Wizard | `src/entrypoints/onboarding/main.tsx` | 3-step setup (intro, widgets, calendar) | First-run modal inside Settings or a dedicated setup window. |
| Offscreen Document | `src/entrypoints/offscreen/main.ts` | Audio playback for pomodoro chime | Eliminated. Desktop WebView plays audio directly via `new Audio('/sounds/ding.mp3').play()`. |
| Media Content Bridge | `src/entrypoints/bridge.content.ts` | Cross-world DOM bridge for web players | Eliminated. Desktop uses Windows Global System Media Transport Controls (GSMTC). |
| Main World Script | `src/entrypoints/main-world.ts` | Intercepts Spotify/YouTube player APIs | Eliminated. Replaced entirely by OS-level media integration. |

---

## Table d: Message Types and Desktop IPC Translation

| Message Type | Extension Sender | Extension Handler | Desktop Equivalent | Mechanism |
|---|---|---|---|---|
| `MEDIA_UPDATE` | Content script (`media.ts`) | Background (`media-hub.ts`) | Tauri Event: `media-changed` | Emitted from Rust media thread to WebView. |
| `MEDIA_COMMAND` | Bar widget (`MusicWidget.tsx`) | Background -> Content tab | Tauri Command: `media_play_pause`, `media_next`, `media_prev` | Invoked via IPC `invoke('media_play_pause')`. |
| `GET_ACTIVE_MEDIA` | Bar widget on mount | Background (`media-hub.ts`) | Tauri Command: `get_current_media` | Direct IPC call on widget mount. |
| `ACTIVE_MEDIA_CHANGED` | Background | Bar widget | Tauri Event: `media-changed` | Frontend listens via `listen('media-changed', cb)`. |
| `TOGGLE_BAR` | Background (command / action) | Content script (`bar.ts`) | Tauri Event: `visibility-changed` | Emitted by `HotEdgeController` on trigger or hotkey. |
| `POMODORO_ACTION` | Bar widget | Background timer | Direct Frontend Timer / Rust IPC | Handled directly by UI domain logic or local state. |
| `PLAY_SOUND` | Background / Pomodoro | Offscreen document | Web Audio API / Native Audio | Handled in WebView directly via `NotifyPort`. |
| `FOCUS_TAB` | Bar widget | Background (`chrome.tabs.update`) | Tauri Command: `focus_media_app` | Rust Win32 call: `SetForegroundWindow`. |

---

## Table e: Storage Keys, Schemas, Size Risk, and Widget Users

| Storage Key | Area | Schema / Type | Used By Widgets | Desktop Storage Mechanism | Size & Sync Risk |
|---|---|---|---|---|---|
| `sync:settings` | Sync | `SettingsSync` | All widgets, Options | Tauri Store (`settings.json`) | Minimal (< 2 KB). Synchronized via Cloudflare D1. |
| `sync:layout` | Sync | `LayoutSync` | Layout engine, Bar | Tauri Store (`layout.json`) | Minimal (< 1 KB). Compact widget array. |
| `local:tasks` | Local | `TaskItem[]` | `TasksWidget` | Tauri Store / Local JSON | Medium (< 100 KB). Array of user tasks. Safe. |
| `local:notes` | Local | `string` | `NotesWidget` | Tauri Store / Local JSON | Medium (capped at 50 KB in UI). Safe. |
| `local:pomodoro` | Local | `PomodoroState` | `PomodoroWidget` | Tauri Store / Local JSON | Minimal (< 500 B). Current session state. |
| `local:calendarCache` | Local | `CalendarCache` | `CalendarWidget` | Tauri Store / Local JSON | Low (< 20 KB). 24h event cache. Cleared on logout. |
| `local:license` | Local | `LicenseLocal` | `ProGate`, Options | Tauri Store / Windows Credential | Low (< 2 KB). Key hash and signed JWT token. |
| `local:counters` | Local | `CustomCounter[]`| `CountersWidget` | Tauri Store / Local JSON | Low (< 5 KB). Custom numeric counters. |
| `local:countdowns` | Local | `CountdownItem[]`| `CountdownsWidget`| Tauri Store / Local JSON | Low (< 5 KB). Target dates and titles. |
| `local:githubCache` | Local | `GitHubCache` | `DevGitHubWidget` | Tauri Store / Local JSON | Low (< 10 KB). Cached commit count & streak. |
| `local:leetcode` | Local | `LeetCodeState` | `DevLeetCodeWidget`| Tauri Store / Local JSON | Low (< 5 KB). Solved count and history. |
| `local:syncPassphrase`| Local| `string` | Cloud Sync | Windows Credential Manager | Sensitive. Must be stored in native credential vault. |
| `local:syncMeta` | Local | `SyncMeta` | Cloud Sync | Tauri Store (`sync_meta.json`) | Minimal (< 500 B). Version, hash, timestamp. |

---

## Table f: Alarms, Periods, and Triggers

| Alarm Name | Period / Trigger | Handler / Action in Extension | Desktop Equivalent Mechanism |
|---|---|---|---|
| `pomodoro-end` | One-shot (session duration) | Play chime, increment count, notify | Tokio one-shot timer or Web `setTimeout`. |
| `calendar-refresh` | Every 15 minutes | Fetch Google Calendar events | Tokio recurring interval (`tokio::time::interval`). |
| `license-refresh` | Every 24 hours | Re-validate JWT with license server | Tokio daily background task. |
| `media-gc` | Every 1 minute | Clean up stale tabs | N/A (Desktop uses OS session updates). |
| `sync-layout` | Every 30 minutes | Cloudflare D1 encrypted sync | Tokio periodic sync worker. |
| `metrics-flush` | Every 24 hours | Flush anonymous daily counts | Tokio daily flush worker (if opt-in enabled). |

---

## Table g: Options Page Controls & Settings Mapping

| Option / Control Section | Extension Implementation | Desktop Settings Window Equivalent |
|---|---|---|
| General: Bar Position | Top, Bottom, Left, Right | Top, Bottom, Left, Right monitor edge selection. |
| General: Theme Mode | Light, Dark, System Auto | Light, Dark, System Auto (Win32 dark mode detection). |
| General: Hot-Edge Trigger | Toggle bar on edge hover | Configurable dwell delay (ms) and edge zone thickness. |
| General: Global Hotkey | Chrome Commands API (`Alt+S`) | Native hotkey input recorder using `tauri-plugin-global-shortcut`. |
| General: Sound Effects | Audio checkbox | Sound effects toggle (uses Web Audio API). |
| Widget Customization | Enable/disable, reorder, size | Identical UI component imported from `packages/ui`. |
| Integrations: Google Calendar | Connect via `chrome.identity` | Connect via system browser OAuth loopback flow. |
| Integrations: GitHub | Personal Access Token input | Token input; stored in Windows Credential Locker. |
| Integrations: LeetCode | Username input | Username input; direct GraphQL query. |
| Pro License: Activation | License key activation modal | Identical Pro activation modal; validates against API. |
| Cloud Sync: E2EE | Passphrase entry & sync status | Passphrase entry; runs sync via background Rust thread. |
| About & Privacy | Disclosures, manifest version | App version from `tauri.conf.json`, links to website. |

---

## Table h: Keyboard Shortcuts & Desktop Commands

| Command Name | Extension Suggested Key | Extension Action | Desktop Tauri Shortcut | Native Win32 Details |
|---|---|---|---|---|
| `toggle-bar` | `Alt+S` | Send `TOGGLE_BAR` to active tab | Registered global shortcut `Alt+S` | Triggers `HotEdgeController::toggle()`. |
| `pomodoro-toggle` | Configurable in `chrome://extensions/shortcuts` | Start / pause active Pomodoro | Configurable global shortcut | Dispatches `pomodoro-action` event. |
| `media-play-pause` | Tab media key | Play / Pause media | Native Windows Media Key / Hotkey | Handled via GSMTC or global media key. |

---

## Table i: External Network Calls & Security Policy

| Feature | Target Endpoint / URL | Auth / Headers | Desktop Mechanism |
|---|---|---|---|
| Google Calendar | `https://www.googleapis.com/calendar/v3/calendars/primary/events` | `Bearer <token>` | Standard `fetch` from frontend or Rust `reqwest`. |
| GitHub Widget | `https://api.github.com/graphql` | `Bearer <gh_pat>` | Standard `fetch` from frontend or Rust `reqwest`. |
| LeetCode Widget | `https://leetcode.com/graphql` | None (Public profile query) | Standard `fetch` with CORS handled natively. |
| License Verification | `https://api.slimbar.app/v1/license/activate` | `Content-Type: application/json` | Standard HTTPS `fetch`. |
| Cloud Sync | `https://api.slimbar.app/v1/sync` | `X-Sync-Key`, Encrypted Blob | Standard HTTPS `fetch`. |
| Anonymous Metrics | `https://api.slimbar.app/v1/metrics` | Daily aggregate payload | Standard HTTPS `fetch` (opt-in only). |

---

## Table j: Authentication Config & License Activation Flow

| Step / Flow Component | Chrome Extension Implementation | Desktop Implementation | Key Differences |
|---|---|---|---|
| License Key Entry | User pastes key into UI modal | Identical modal from `packages/ui` | Shared UI component. |
| Instance Identifier | `chrome.runtime.id` + install hash | Machine GUID / Hardware UUID | Desktop generates stable anonymous machine GUID. |
| Activation Request | POST `/v1/license/activate` with `instanceId` | POST `/v1/license/activate` with `instanceId` | API contract is 100% identical. |
| Token Storage | `chrome.storage.local.set('local:license')` | Tauri Secure Store / Credential Vault | Desktop secures token against unauthorized user access. |
| JWT Verification | Web Crypto API (`jose`) verifying Ed25519 signature | Web Crypto API (`jose`) | Identical cryptographic verification in UI layer. |

---

## Table k: Per-Site Features and Desktop Fate

| Extension Per-Site Feature | Extension Purpose | Desktop Fate / Behavior |
|---|---|---|
| "Disable on this site" toggle | Allows user to suppress bar on specific web domains | **Replaced by Application Blacklist**: Users can configure specific Windows apps (e.g. games, video editors) where SlimBar remains hidden. |
| Fullscreen Detection | Automatically hides bar when tab enters fullscreen | Handled by `fullscreen.rs` using Win32 `GetForegroundWindow` and monitor rect checking. |
| Per-Site Position Override | Memorizes custom bar anchor per domain | Desktop bar maintains fixed screen anchor across all applications. |

---

## Table l: Test Classification & Relocation Strategy

| Test File | Current Location | Test Type | New Package / Location | Mocks Needed & Runner |
|---|---|---|---|---|
| `tasks.test.ts` | `apps/extension/tests` | Pure logic & component tests | `packages/ui/tests/tasks.test.ts` | FakeStoragePort, Vitest (happy-dom) |
| `customization.test.ts` | `apps/extension/tests` | Pure logic (counters, countdowns) | `packages/ui/tests/customization.test.ts` | None, Vitest |
| `layoutEngine.test.ts` | `apps/extension/tests` | Pure algorithm test | `packages/ui/tests/layoutEngine.test.ts` | None, Vitest |
| `widget-registry.test.ts` | `apps/extension/tests` | Component registry tests | `packages/ui/tests/widget-registry.test.ts` | Preact, Vitest (happy-dom) |
| `dev-widgets.test.ts` | `apps/extension/tests` | API client parsing logic | `packages/ui/tests/dev-widgets.test.ts` | Mock fetch, Vitest |
| `license.test.ts` | `apps/extension/tests` | Cryptographic JWT verification | `packages/ui/tests/license.test.ts` | Web Crypto, Vitest |
| `metrics.test.ts` | `apps/extension/tests` | Counter aggregation logic | `packages/ui/tests/metrics.test.ts` | FakeStoragePort, Vitest |
| `pomodoro.test.ts` | `apps/extension/tests` | Hybrid (pure logic + background) | Split: pure tests to `packages/ui`, background alarm test stays in `apps/extension` | FakeStoragePort, Vitest |
| `calendar.test.ts` | `apps/extension/tests` | Hybrid (parsing + auth) | Split: parsing tests to `packages/ui`, auth mock test stays in `apps/extension` | Mock AuthPort, Vitest |
| `adapters.test.ts` | `apps/extension/tests` | DOM scraper tests | **STAY** in `apps/extension/tests` | DOM mocks, Vitest |
| `bar.test.ts` | `apps/extension/tests` | Shadow DOM injection tests | **STAY** in `apps/extension/tests` | DOM mocks, Vitest |
| `media.test.ts` | `apps/extension/tests` | Extension tab media bridge | **STAY** in `apps/extension/tests` | Chrome runtime mocks, Vitest |
| `media-hub.test.ts` | `apps/extension/tests` | Tab priority arbitration | **STAY** in `apps/extension/tests` | None, Vitest |
| `background-media.test.ts`| `apps/extension/tests` | Extension session storage | **STAY** in `apps/extension/tests` | Chrome session storage mock, Vitest |
| `storage.test.ts` | `apps/extension/tests` | WXT storage integration | **STAY** in `apps/extension/tests` | WXT mock, Vitest |
| `sync.test.ts` | `apps/extension/tests` | Cloudflare D1 encrypted sync | **STAY** in `apps/extension/tests` | Mock fetch, Vitest |
| `extension.spec.ts` | `apps/extension/tests/e2e`| Browser MV3 E2E test | **STAY** in `apps/extension/tests/e2e` | Playwright + Chromium extension flag |

---

## Table m: Web & Documentation Copy Updates for Desktop Launch

| File / Document | Current Chrome-Specific Copy | Planned Desktop Update |
|---|---|---|
| `apps/web/src/pages/index.astro` | "Add to Chrome — It's Free" | Add secondary CTA: "Download for Windows (Desktop App)". |
| `apps/web/src/pages/pricing.astro` | "One license covers all your Chrome browsers" | "One license covers both Chrome Extension and Windows Desktop App". |
| `README.md` | "SlimBar: Music, Focus & Productivity Sidebar for Chrome" | "SlimBar: Music, Focus & Productivity Sidebar for Chrome & Windows". |
| `docs/PRIVACY.md` | Describes extension permissions (`storage`, `identity`) | Add section detailing Windows native data access (GSMTC read-only, local JSON storage). |

---

## Table n: Backend API References to Extension

| Backend Route / File | Extension-Specific Reference | Desktop Compatibility Action |
|---|---|---|
| `apps/api/src/routes/license.ts` | Validates `instanceId` format | Fully compatible. Accepts both extension instance IDs and desktop machine UUIDs. |
| `apps/api/src/routes/sync.ts` | Accepts encrypted binary sync blob | Fully compatible. Sync blob format is platform-agnostic AES-GCM. |
| `apps/api/src/routes/metrics.ts` | Reads `version` and `platform` field | Extend `platform` schema enum from `['chrome']` to `['chrome', 'windows_desktop']`. |
| `apps/api/src/routes/feedback.ts`| Stores user feedback metadata | Fully compatible. Includes platform identifier in feedback record. |

---

## Table o: Desktop Prototype Analysis & Production Refinement Plan

| Feature / Subsystem | Prototype Status (`apps/desktop`) | Known Issues / Shortcuts Identified | Production Refinement Plan |
|---|---|---|---|
| **Hot-Edge Controller** | Working via Win32 polling loop (`edge.rs`) | 60ms polling consumes minor background CPU; hardcoded monitor edge (Top). | Optimize polling rate dynamically (idle backoff); support multi-monitor and Left/Right/Bottom edges. |
| **Window Activation & Focus** | Working via Win32 `WS_EX_NOACTIVATE` (`bar.rs`) | Bar never steals focus, but mouse clicks inside text inputs (Notes/Tasks) require input focus. | Implement dynamic window focus toggle: allow focus when user clicks into interactive form inputs. |
| **Click-Through Mode** | Working via `WS_EX_TRANSPARENT` (`bar.rs`) | When hidden, cursor correctly passes through to desktop icons/titlebars. | Production ready. Add regression test on window style toggling. |
| **Fullscreen Detection** | Working via `fullscreen.rs` | Detects borderless fullscreen windows to prevent covering games/videos. | Fine-tune threshold check for taskbar auto-hide configurations. |
| **Windows GSMTC Media** | Working via Windows WinRT API (`media.rs`) | Reads title, artist, artwork; play/pause/prev/next functional. | Add position/duration timeline tracking and volume control via Windows Audio Endpoint API. |
| **Frontend UI Integration** | Prototype has hardcoded Clock & Music components | Prototype UI is decoupled from monorepo widgets. | Stage 7 replaces prototype components with universal widgets from `packages/ui`. |

---
*End of Migration Map. Ready for user approval.*
