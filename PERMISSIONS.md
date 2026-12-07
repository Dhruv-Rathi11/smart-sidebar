# SlimBar Chrome Extension Permissions Reference

This document details every Chrome Extension (Manifest V3) permission declared in [wxt.config.ts](apps/extension/wxt.config.ts) (`manifest.json`), why it is required, which files use it, and copy-paste justification text for Chrome Web Store review.

---

## 1. Active Permissions

| Permission | What It Is Used For | Files That Use It | User-Facing / Chrome Web Store Justification |
| :--- | :--- | :--- | :--- |
| **`storage`** | Stores user settings (`theme`, `position`, `width`, `disabledSites`), widget layouts, local tasks, scratchpad notes, Pomodoro state (`startedAt`, `durationMs`), custom counters, GitHub/LeetCode/Calendar caches, and session media state (`chrome.storage.session`). | [storage.ts](apps/extension/src/lib/storage.ts), [platform/index.ts](apps/extension/src/platform/index.ts), [background.ts](apps/extension/src/entrypoints/background.ts) | Saves your sidebar preferences, tasks, notes, Pomodoro timer timestamps, and caches locally so your setup persists across tabs and browser restarts without needing an account. |
| **`alarms`** | Runs reliable Manifest V3 timers (`chrome.alarms`) for Pomodoro session completion (`pomodoro-end`), media session garbage collection (`media-gc`), calendar refresh (`calendar-refresh`), license refresh (`license-refresh`), encrypted sync (`sync-layout`), and opt-in metrics flush (`metrics-flush`). | [alarms.ts](apps/extension/src/lib/alarms.ts), [background.ts](apps/extension/src/entrypoints/background.ts), [platform/index.ts](apps/extension/src/platform/index.ts) | Powers accurate Pomodoro timers and periodic background refreshes even when Chrome suspends the inactive MV3 service worker. |
| **`identity`** | Obtains a read-only Google OAuth 2.0 access token via `chrome.identity.getAuthToken()` and revokes cached tokens on disconnect (`chrome.identity.removeCachedAuthToken()`). | [calendar.ts](apps/extension/src/lib/calendar.ts), [platform/index.ts](apps/extension/src/platform/index.ts), [background.ts](apps/extension/src/entrypoints/background.ts) | Allows you to connect your Google Calendar (read-only) to display today's meetings and next-event countdowns directly inside the sidebar without sending tokens to any SlimBar server. |
| **`notifications`** | Displays desktop notifications via `chrome.notifications.create()` when a Pomodoro focus or break session finishes (including sessions that elapsed while the browser was closed). | [background.ts](apps/extension/src/entrypoints/background.ts), [platform/index.ts](apps/extension/src/platform/index.ts) | Alerts you with a desktop notification when a Pomodoro focus interval or break timer ends. |
| **`offscreen`** | Opens `offscreen.html` via `chrome.offscreen.createDocument()` (`AUDIO_PLAYBACK` reason) to play the gentle completion chime (`ding.mp3` or Web Audio fallback). | [background.ts](apps/extension/src/entrypoints/background.ts), [offscreen/main.ts](apps/extension/src/entrypoints/offscreen/main.ts) | Required by Manifest V3 so the background service worker can play the Pomodoro completion bell chime when timers finish. |
| **`host_permissions: ["<all_urls>"]`** | Injects the isolated Shadow DOM sidebar UI (`content/index.ts`) and MAIN-world `MediaSession` observer (`bridge.content.ts`) across web pages, and allows the background service worker (`BG_HTTP_FETCH`) to query `api.github.com`, `leetcode.com`, and Google Calendar APIs without page-level CORS issues. | [content/index.ts](apps/extension/src/entrypoints/content/index.ts), [bridge.content.ts](apps/extension/src/entrypoints/bridge.content.ts), [background.ts](apps/extension/src/entrypoints/background.ts), [github.ts](packages/ui/src/lib/github.ts), [provider.ts](packages/ui/src/lib/leetcode/provider.ts) | Allows SlimBar's floating sidebar and universal music controls to work seamlessly on any webpage you visit (such as YouTube, Spotify Web, GitHub, Gmail, or Wikipedia) without needing to leave your tab. SlimBar never reads, logs, or transmits page DOM content or browsing history. |

---

## 2. Permissions Explicitly Removed / Omitted

During security & manifest hardening, the following redundant or unused permissions were **removed**:

- **`optional_host_permissions` (`https://api.github.com/*`, `https://leetcode.com/*`)**: Removed because `host_permissions: ["<all_urls>"]` already grants access to every host, making those optional permissions redundant (which caused Chrome to display an omitted-permission warning in `chrome://extensions`).
- **`tabs`**: Removed after auditing every `chrome.tabs.*` call in the codebase. SlimBar only uses `tab.id`, `tab.windowId`, `chrome.tabs.query` (without reading `url`, `title`, or `favIconUrl`), `chrome.tabs.sendMessage`, `chrome.tabs.create`, `chrome.tabs.update`, `chrome.windows.update`, and `chrome.tabs.onRemoved` — all of which function in Manifest V3 without the `"tabs"` permission.
- **`scripting`**: Removed because dynamic script registration is not active in the current build (content scripts are declared statically in the manifest).

---

## 3. Future Optional Mode: "Only Run on Selected Sites" (Not Yet Implemented)

In a future privacy-enhanced release, SlimBar could offer an optional **"Run only on selected sites"** installation mode instead of `<all_urls>`:

- Replace static `host_permissions: ["<all_urls>"]` with `optional_host_permissions: ["<all_urls>"]`.
- Request host access per-domain via `chrome.permissions.request({ origins: [...] })` when the user adds a site.
- Re-add the **`scripting`** permission and dynamically register `content-scripts/content.js` and `content-scripts/bridge.js` via `chrome.scripting.registerContentScripts()` strictly for user-approved origins.

*(Note: This mode is documented here for architectural planning and is intentionally not implemented in the current release.)*
