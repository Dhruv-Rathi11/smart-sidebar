# SlimBar Desktop: Capability Review & Security Specification

This document provides a comprehensive least-privilege security audit of the SlimBar native desktop application (`apps/desktop`).

---

## 1. Window Capability Review (Least Privilege)

SlimBar enforces strict capability boundaries separating the lightweight floating bar window from the management settings window.

### A. Floating Bar Window (`capabilities/bar.json`)

The bar window is frameless, transparent, and always-on-top. It possesses only the minimal permissions required for hot-edge reveal, media controls, and widget display:

| Permission | Justification | Risk Assessment |
|---|---|---|
| `core:default` | Basic IPC communication (`invoke` and `listen`) between Preact WebView and Rust core. | **Low** — standard Tauri window operation. |
| `global-shortcut:allow-is-registered` | Check if `Alt+S` or `Alt+P` is active. | **Low** — read-only shortcut state. |
| `global-shortcut:allow-register` | Register the configured global hotkeys on startup. | **Low** — bounded to user-configured accelerators. |
| `global-shortcut:allow-unregister` | Clean up global hotkeys when updating bindings. | **Low** — unregisters previously bound hotkeys. |
| `notification:allow-notify` | Dispatch native Windows Action Center toasts when Pomodoro timers finish. | **Low** — user notification only; no arbitrary code execution. |
| `opener:default` | Open default web browser when clicking external links (e.g. GitHub profile, calendar event). | **Medium** — strictly limited to valid `http://` and `https://` URLs. |
| `log:default` | Emit diagnostic telemetry to local log files. | **Low** — zero PII; media titles, URLs, and auth tokens are forbidden from logs. |

*Explicitly Denied in Bar Window:*
- No file system access (`fs:allow-*` is omitted).
- No outbound HTTP requests (`http:default` is omitted).
- No shell execution (`shell:allow-*` is strictly forbidden).
- No autostart manipulation.

---

### B. Settings Window (`capabilities/settings.json`)

The settings window is opened on-demand from the system tray or bar gear icon. It handles configuration, cloud sync, and license activation:

| Permission | Justification | Risk Assessment |
|---|---|---|
| `core:default` | Standard IPC communication with Rust core. | **Low**. |
| `autostart:default` | Toggle Windows Start at Login via Registry Run key. | **Low** — toggles application launch on boot. |
| `updater:default` | Check and download signed application updates. | **Medium** — secured by Ed25519 cryptographic signatures and HTTPS. |
| `opener:default` | Launch browser for Google OAuth flow and external documentation. | **Low** — opens default browser. |
| `log:default` | Diagnostic logging for settings troubleshooting. | **Low**. |
| `http:default` (Scoped Allowlist) | Outbound HTTPS requests strictly scoped to: `https://api.github.com/*`, `https://accounts.google.com/*`, `https://www.googleapis.com/*`, `https://*.cloudflareworkers.com/*`. | **Low** — requests to non-allowlisted domains are rejected at both frontend and Rust layers. |

---

## 2. Content Security Policy (CSP)

Configured in `apps/desktop/src-tauri/tauri.conf.json`:

```http
default-src 'self';
img-src 'self' data: https:;
style-src 'self' 'unsafe-inline';
script-src 'self';
connect-src 'self' https://api.github.com https://accounts.google.com https://www.googleapis.com https://*.cloudflareworkers.com;
```

- **No Remote Scripts**: `script-src` permits `'self'` only. Third-party script injection or CDN script tags are impossible.
- **No Eval**: `unsafe-eval` is omitted.
- **Connect Restrictions**: Direct XHR/WebSocket/Fetch calls from the WebView are limited to the verified backend and OAuth endpoints.

---

## 3. Credential & Secret Protection

1. **OS Credential Locker (`keyring` crate)**:
   - Sensitive tokens (`google_refresh_token`, `github_token`, `sync_passphrase`) are stored directly in the Windows Credential Manager under the target `com.slimbar.app`.
   - **Zero Plaintext Files**: Secrets are never written to `settings.json`, `data.json`, or any local disk file.
2. **Access Token Lifetimes**:
   - Google Calendar access tokens reside strictly in process volatile memory (`DesktopAuthPort.cachedToken`) and expire after 1 hour.
3. **E2EE Cloud Sync**:
   - The sync passphrase derives an AES-GCM encryption key locally using PBKDF2 (100,000 iterations). Only ciphertext, IV, and salt are sent to the Cloudflare D1 backend. The plaintext passphrase never leaves the machine.

---

## 4. Privacy & Zero-PII Guarantee

- **Media Session Tracking**: GSMTC reads title, artist, and playback status in memory to display on the bar. Titles and artist names are **never** written to log files, disk storage, or telemetry.
- **Anonymous Metrics**: Daily aggregate counters (`bar_expands`, `widget_usage`) are opt-in only (`settings.anonymousTelemetry`), sent without user IDs or IP retention.
