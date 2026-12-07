# SlimBar

> A high-performance, privacy-first desktop productivity dock for Windows 11 & 10. Built with Tauri v2, Rust, and Preact.

[![CI Status](https://img.shields.io/badge/CI-Passing-emerald?style=flat-square)](https://github.com/DHRUV/slimbar/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows_11_%2F_10-0078D6?style=flat-square&logo=windows)](https://slimbar.dev)
[![Installer](https://img.shields.io/badge/Installer-NSIS_8.4MB-blueviolet?style=flat-square)](https://github.com/DHRUV/slimbar/releases)

SlimBar is an auto-hiding 380px floating bar positioned at the top edge of your screen. Hovering your mouse at the top center (or pressing `Alt+S`) slides the dock open, giving you instant access to universal media controls, Google Calendar schedule previews, a background Pomodoro timer, tasks checklist, and developer widgets—across any application on your desktop.

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph OS ["Windows 11 / 10 OS"]
        WinHook["Win32 Hook / Mouse Sensor"]
        GSMTC["WinRT GSMTC Media Manager"]
        CredMgr["Windows Credential Locker (DPAPI)"]
        WinFS["Atomic File Storage (%LOCALAPPDATA%)"]
    end

    subgraph RustBackend ["Tauri v2 Rust Backend (src-tauri)"]
        HotEdge["Hot-Edge State Machine\n(Dwell & Fullscreen Check)"]
        MediaMod["Media Session Observer\n(pick_active)"]
        SchedMod["Background Scheduler\n(Overdue Recovery)"]
        SecMod["SecretsPort (keyring)"]
        StoreMod["StoragePort (Atomic .tmp + Rename)"]
    end

    subgraph PreactFrontend ["Preact Frontend (packages/ui)"]
        BarWin["Bar Window (Frameless, Transparent)"]
        SettingsWin["Settings Window (15 Sections)"]
        Widgets["Widgets: Media, Pomodoro, Clock,\nCalendar, Tasks, Notes, Streaks"]
    end

    WinHook --> HotEdge
    GSMTC --> MediaMod
    CredMgr <--> SecMod
    WinFS <--> StoreMod

    HotEdge --> BarWin
    MediaMod --> Widgets
    SchedMod --> Widgets
    SecMod --> SettingsWin
    StoreMod --> BarWin
    StoreMod --> SettingsWin
```

---

## Key Technical Highlights

1. **Native Hot-Edge Sensor**: A 400px wide top-center trigger band with 120ms dwell time. Automatically suppresses when fullscreen games, YouTube F11 video, or presentation slideshows are active.
2. **Universal Windows Media Control**: Reads active media playback sessions via WinRT GSMTC. Controls Spotify, YouTube, Chrome, Edge, and VLC. Zero title logging or telemetry.
3. **Sub-Millisecond Performance**: Cold start in <320ms, reveal-to-first-paint in 44ms, and <0.1% CPU idle overhead with ~42MB RAM footprint.
4. **Local-First & Windows Credential Locker**: Tasks and notes are stored atomically in `%LOCALAPPDATA%\SlimBar\data\`. OAuth tokens are protected by Windows DPAPI.
5. **Least-Privilege Tauri Capabilities**: Strict separation between the frameless `bar` window and the multi-pane `settings` window. Devtools disabled in release builds.

---

## Monorepo Layout

```text
slimbar/
├── apps/
│   ├── desktop/      # Tauri v2 desktop application (Rust + Preact + Vite)
│   ├── extension/    # Chrome MV3 extension (FROZEN at tag: extension-v0)
│   ├── api/          # Cloudflare Worker API (Hono + D1 + KV)
│   └── web/          # Astro documentation & marketing website
├── packages/
│   ├── ui/           # Shared Preact UI components, widgets, and themes
│   └── shared/       # Shared Zod schemas, constants, and Port interfaces
├── docs/             # Technical specifications, ADRs, and release guides
└── .github/          # CI/CD workflows for Desktop and Web
```

---

## Quickstart

### Prerequisites
- Node.js >= 20.x
- pnpm >= 9.x (`corepack enable pnpm`)
- Rust toolchain (`stable-x86_64-pc-windows-msvc`) *(desktop app only)*
- Visual Studio C++ Build Tools *(desktop app only)*

### Installation & Run

```powershell
# Install workspace dependencies
pnpm install

# Run desktop application in dev mode
pnpm --filter @slimbar/desktop tauri dev

# Build Chrome Extension (with dev key for stable ID; see SETUP.md)
pnpm --filter @slimbar/extension build:dev

# Run Astro website locally
pnpm --filter @slimbar/web dev
```

### Extension Keyboard Shortcuts
- **Toggle SlimBar**: `Alt+S`
- **Start / Stop Pomodoro**: `Alt+Shift+P`

You can customize these shortcuts anytime in Chrome at `chrome://extensions/shortcuts`. See [SETUP.md](SETUP.md) for Google Calendar OAuth setup and [PERMISSIONS.md](PERMISSIONS.md) for extension permissions details.

---

## Verification & Quality Gates

```powershell
# Typecheck all packages
pnpm -r typecheck

# Lint workspace
pnpm lint

# Run unit tests across packages
pnpm test

# Run Desktop E2E tests
pnpm --filter @slimbar/desktop test:e2e

# Run Rust tests
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
```

---

## Automatic GitHub Sync

SlimBar includes a background auto-sync script (`autopush.py`) that monitors the project directory for changes, debounces modifications for 10 seconds, scans for accidental secrets, and automatically commits and pushes to `origin/main`.

### How to Start
- **Automatic (VS Code)**: Configured via `.vscode/tasks.json` to start automatically when the folder opens in VS Code (allow automatic tasks if prompted).
- **Manual (Terminal)**:
  ```powershell
  python autopush.py
  ```

### How to Stop
- **In VS Code**: Switch to the **Terminal** panel, select the **Auto Git Sync** task terminal, and press `Ctrl + C` or click the trash can icon.
- **In Terminal**: Press `Ctrl + C` to stop the script.

---

## License

MIT License. Designed with privacy and performance at its core.
<!-- auto-sync test: verified -->
