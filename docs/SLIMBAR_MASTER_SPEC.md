# SlimBar: Master Project Specification (v3.0 - Desktop Evolution)

**Project**: SlimBar  
**Primary Target**: Windows 11 & 10 Desktop Application (Tauri v2 + Rust)  
**Reference Companion**: Chrome MV3 Extension (FROZEN at git tag `extension-v0`)  
**Owner**: Dhruv  
**Version**: 3.0 (Desktop Evolution) — November 2026  
**Status**: Feature Complete & Release-Ready

---

## 1. Executive Summary

SlimBar is an auto-hiding 380px floating bar positioned at the top edge of the screen. Hovering the cursor within the top-center 400px band (or pressing `Alt+S`) reveals a sleek control dock providing universal media controls, Google Calendar schedule previews, background Pomodoro focus, tasks checklist, and developer habit trackers—across all desktop applications.

### Key Principles
- **Speed & Efficiency**: Cold start <320ms, reveal-to-paint 44ms, <0.1% CPU idle overhead, ~42MB RAM footprint.
- **Privacy-First**: Zero screen recording, zero keystroke logging, zero telemetry by default.
- **OS Native Integration**: WinRT GSMTC for universal media control (Spotify Desktop, Chrome, Edge, VLC); Windows Credential Manager (DPAPI) for OAuth tokens.
- **Local-First & Resilient**: Atomic file writes to `%LOCALAPPDATA%\SlimBar\data\` with corruption recovery and `.bak` backups.
- **Zero-Privilege Installation**: Standard NSIS per-user installer requiring zero administrator elevation.

---

## 2. Monorepo Architecture & Platform Decoupling

```text
slimbar/
├── apps/
│   ├── desktop/      # Tauri v2 desktop application (Rust + Preact + Vite)
│   ├── extension/    # Chrome MV3 extension (FROZEN at tag: extension-v0)
│   ├── api/          # Cloudflare Worker API (Hono + D1 + KV + Resend)
│   └── web/          # Astro static documentation & download website
├── packages/
│   ├── ui/           # Shared Preact UI components, widgets, and themes
│   └── shared/       # Shared Zod schemas, constants, and Port interfaces
├── docs/             # Technical specifications, ADRs, and release guides
└── .github/          # CI/CD workflows for Desktop and Web
```

### 2.1 The Ports & Adapters Pattern (`packages/shared/src/ports.ts`)
All UI widgets and settings logic in `packages/ui` are platform-agnostic, interacting only through abstract TypeScript port interfaces:
1. **`StoragePort`**: Get/set/remove JSON entities and watch for cross-window change events.
2. **`SecretsPort`**: Secure credential storage (Windows Credential Manager via `keyring` on desktop; `chrome.storage.local` on extension).
3. **`MediaPort`**: Playback state, track metadata, and controls (WinRT GSMTC on desktop; content-script DOM/mediaSession on extension).
4. **`NotifyPort`**: Native OS desktop notifications.
5. **`SchedulerPort`**: Background timers with overdue catch-up upon wake from sleep.
6. **`AuthPort`**: Google OAuth 2.0 PKCE with localhost loopback server on desktop.
7. **`ShortcutPort`**: Global keyboard shortcuts (`Alt+S`, `Alt+P`).
8. **`HttpPort`**: Strict domain-allowlisted HTTP requests.
9. **`PlatformInfo`**: Runtime detection (`isDesktop: true`, OS version).

---

## 3. Desktop Application Architecture (`apps/desktop`)

### 3.1 Windows Structure (`tauri.conf.json`)
- **`bar` Window**:
  - Size: 380 x 72 px, centered horizontally at top screen edge.
  - Attributes: Frameless (`decorations: false`), transparent (`transparent: true`), always-on-top (`alwaysOnTop: true`), no taskbar entry (`skipTaskbar: true`), click-through when hidden (`WS_EX_TRANSPARENT`).
  - Capabilities: Restricted to least-privilege IPC commands (`bar.json`).
- **`settings` Window**:
  - Size: 640 x 520 px, normal decorated window.
  - Opened on demand from tray icon or bar gear icon.
  - Full 15-section preferences panel (`settings.json` capabilities).

### 3.2 Rust Backend Subsystems (`src-tauri/src/`)
- **`hotedge.rs`**: Mouse cursor polling sensor (400px wide top band, 120ms dwell, 450ms hide delay). Automatically suppresses when active foreground window is fullscreen.
- **`media.rs`**: WinRT GSMTC session observer with `pick_active` heuristic.
- **`storage.rs`**: Single-writer atomic file transactions (`.tmp` write followed by atomic rename). Size limits, schema migrations, and backup recovery.
- **`secrets.rs`**: Windows Credential Locker bridge (`com.slimbar.app`).
- **`scheduler.rs`**: Background Tokio interval scheduler with disk persistence in `scheduler.json` for overdue timer recovery.
- **`sound.rs`**: Native Windows system sound playback (`MessageBeep(MB_ICONASTERISK)`).
- **`shortcuts.rs`**: Global hotkey registration.
- **`tray.rs`**: System tray icon with context menu (Open Bar, Settings, Pause 1h, Quit).
- **`oauth.rs`**: PKCE OAuth 2.0 S256 with ephemeral localhost loopback server.

---

## 4. Quality & Release Standards

### 4.1 Automated Gates
- **Typecheck**: Full workspace zero TypeScript error guarantee (`pnpm -r typecheck`).
- **Unit Tests**: 158+ tests passing across `@slimbar/ui`, `@slimbar/shared`, `@slimbar/extension`, and `@slimbar/desktop`.
- **Rust Unit Tests**: `cargo test` covering hot-edge state machine, GSMTC `pick_active`, scheduler persistence, and storage atomic operations.
- **E2E Automation**: `pnpm --filter @slimbar/desktop test:e2e` validating launch, shortcut reveal, data persistence, Pomodoro cycles, and license activation.

### 4.2 Security Audits
- Zero PII logged to disk or console.
- Zero screen capture, zero keystroke logging.
- `cargo audit` and `pnpm audit --prod` clean.
- Code signing via Azure Trusted Signing or self-hosted Ed25519 updater signatures.
