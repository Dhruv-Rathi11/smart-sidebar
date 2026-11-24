# Architecture Decision Records (ADR)

This document logs significant architectural and engineering decisions made during the evolution of **SlimBar**.

---

## ADR-001: Standalone Desktop Application (Tauri v2 + Rust) as Primary Platform

### Context
SlimBar originated as a Google Chrome Manifest V3 extension. While the extension achieved high performance in browser tabs, it faced fundamental operating system limitations inherent to browser sandboxes:
1. **Service Worker Lifetime Limits**: MV3 terminates extension background service workers after 30 seconds of inactivity, necessitating complex alarm timers and state rehydration.
2. **Tab-Scoped UI**: An extension cannot float over desktop applications (VS Code, terminal, Slack, games).
3. **Restricted Media Control**: Browser extensions cannot observe or control desktop media players like Spotify Desktop or VLC.
4. **Chrome Web Store Review Bottlenecks**: Release cycles are subject to multi-day review queues.

### Decision
Evolve SlimBar into a **native Windows 11 desktop application** built with **Tauri v2 (Rust + Win32 + Preact + TypeScript)**:
- Extract all platform-agnostic UI widgets, themes, and reducers into `packages/ui`.
- Define clean TypeScript port interfaces (`StoragePort`, `SecretsPort`, `MediaPort`, etc.) in `packages/shared`.
- Retain the Chrome extension frozen at `extension-v0` as a reference implementation, sharing identical UI and logic.

### Consequences
- **Positive**:
  - Global, system-wide hot-edge bar accessible across all desktop apps.
  - Native Windows GSMTC integration controls Spotify Desktop, browser tabs, and local media.
  - Sub-millisecond OS event handling and <0.1% CPU idle overhead.
  - Zero-privilege local installation via NSIS per-user installer with self-hosted auto-updates.
- **Negative**:
  - Requires maintaining Rust codebase alongside TypeScript packages.
  - Windows SmartScreen reputation must be accumulated for new installer builds.

---

## ADR-002: Rust Single-Writer Atomic JSON Storage over SQLite

### Context
SlimBar stores persistent user state across 7 entities: `settings.json`, `layout.json`, `tasks.json`, `notes.json`, `pomodoro.json`, `counters.json`, and `calendar-cache.json`. Total file size per profile is <100 KB. We evaluated SQLite vs. an atomic file-backed JSON store.

### Decision
Implement a **Rust-managed single-writer JSON storage engine** (`storage.rs`):
- All write operations pass through Rust via Tauri commands.
- Writes are performed atomically (write to `.tmp` file, then `std::fs::rename`).
- Automatic backup creation (`.bak`) and corruption recovery (`.corrupt.bak`).
- Cross-window event broadcasting (`storage://changed`) synchronizes the bar and settings windows instantly.

### Consequences
- **Positive**:
  - Zero external C library dependencies (no SQLite compilation or DLL bundling).
  - Human-readable, transparent data files that users can inspect and back up directly.
  - Built-in schema version migrations using pure TypeScript and Zod.
- **Negative**:
  - Not suitable for relational querying of millions of rows (which SlimBar does not require).

---

## ADR-003: Windows GSMTC for Universal Media Session Control

### Context
Users listen to audio across varied sources: Spotify Desktop, YouTube in Chrome/Edge/Firefox, Apple Music, and VLC. Integrating individual REST APIs requires OAuth tokens, developer keys, and continuous internet connectivity.

### Decision
Interface directly with the Windows WinRT **Global System Media Transport Controls (GSMTC)** API via the `windows` crate:
- `GlobalSystemMediaTransportControlsSessionManager` queries active playback sessions.
- Pure `pick_active` heuristic prioritizes sessions currently `Playing`, followed by most recently active.
- Native playback controls: Play, Pause, Next, Previous.

### Consequences
- **Positive**:
  - Zero third-party API keys or accounts needed.
  - Works out of the box with any media player supporting standard Windows media controls.
  - 100% offline and zero telemetry (song titles are never recorded or transmitted).
- **Negative**:
  - Limited to capabilities exposed by the target player's GSMTC implementation (some players do not report duration or seek progress).

---

## ADR-004: Windows Credential Locker (DPAPI) for Secrets Storage

### Context
OAuth refresh tokens (Google Calendar) and API keys (GitHub personal access tokens) require persistent storage. Storing tokens in plaintext JSON files on disk presents a security risk.

### Decision
Store all sensitive credentials in the **Windows Credential Manager** via the Rust `keyring` crate under service name `com.slimbar.app`:
- Protected at rest by Windows DPAPI (Data Protection API) tied to the logged-in user account.
- File system backups and JSON exports never expose credentials.

### Consequences
- **Positive**:
  - Enterprise-grade credential encryption adhering to Windows security best practices.
  - Passes security audits with zero plaintext token exposure.
- **Negative**:
  - Credentials do not automatically roam if user syncs files across different machines (must be authenticated per machine).
