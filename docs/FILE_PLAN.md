# SlimBar Architecture: File Plan & Monorepo Reorganization

> **Stage 1 Architectural Blueprint**  
> **Status:** PROPOSED — AWAITING USER APPROVAL  
> **Target Branch:** `desktop-app`  
> **Baseline Commit:** `5f2a92e` | **Extension Tag:** `extension-v0`

---

## 1. Executive Summary & Purpose

This document outlines the safe, phased extraction of platform-independent UI components and business logic from `apps/extension` into a new shared package `packages/ui`. The goal is to allow both the Chrome MV3 Extension (`apps/extension`) and the Tauri v2 Desktop App (`apps/desktop`) to share 100% of widget views, layout engines, and productivity logic with zero duplication.

### Key Tenets
1. **Extension is Frozen**: `apps/extension` functionality remains identical. It is adapted to consume `packages/ui` via platform port adapters.
2. **Desktop Prototype is Preserved**: All prototype files in `apps/desktop` remain marked as `STAY` under the **Prototype Exception**.
3. **No File Deletions**: Dead code candidates are documented in `docs/CLEANUP_CANDIDATES.md` and retained.
4. **Git History Preservation**: All moves must use `git mv` (with two-step renames on Windows if case changes).
5. **Quality Gates**: Every stage must pass `pnpm lint`, `pnpm -r typecheck`, `pnpm -r test`, and extension + web builds.

---

## 2. Naming & Folder Conventions

### Package Responsibilities
- **`packages/shared`**: Data models, Zod validation schemas, cross-platform port interfaces, constants, and shared types. Contains NO React/Preact code and NO platform APIs.
- **`packages/ui`**: Pure Preact components, widget implementations, layout engine, customization hooks, and platform-agnostic business logic. Consumes platform capabilities solely via Dependency Injection (Context / Ports).
- **`apps/extension`**: Chrome MV3 host. Implements Ports using Chrome APIs (`chrome.storage`, `chrome.identity`, `chrome.alarms`, `chrome.runtime`, DOM scraping adapters) and mounts `packages/ui` into a Shadow DOM.
- **`apps/desktop`**: Tauri v2 Windows host. Implements Ports using Tauri IPC / Win32 APIs (Windows Media Control, Win32 Hot-Edge, Tauri store/fs) and mounts `packages/ui` in a frameless, transparent, `WS_EX_NOACTIVATE` window.

### Folder Structure for `packages/ui`
```
packages/ui/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── index.ts                     # Public barrel export
│   ├── platform/                    # Port interfaces & Context
│   │   ├── PlatformContext.tsx      # Preact Context & Provider
│   │   ├── usePlatform.ts           # Hook for widgets/components
│   │   └── types.ts                 # Re-export or specialize ports
│   ├── fakes/                       # In-memory mock implementations for tests
│   │   ├── FakeStoragePort.ts
│   │   ├── FakeMediaPort.ts
│   │   └── FakeNotifyPort.ts
│   ├── widgets/                     # Extracted widget components
│   │   ├── ClockWidget.tsx
│   │   ├── NotesWidget.tsx
│   │   ├── TasksWidget.tsx
│   │   ├── CountersWidget.tsx
│   │   ├── CountdownsWidget.tsx
│   │   ├── PomodoroWidget.tsx
│   │   ├── CalendarWidget.tsx
│   │   ├── MusicWidget.tsx
│   │   ├── DevGitHubWidget.tsx
│   │   └── DevLeetCodeWidget.tsx
│   ├── registry/                    # Widget registry & layout
│   │   ├── index.ts
│   │   ├── registry.tsx
│   │   ├── layoutEngine.ts
│   │   ├── WidgetFrame.tsx
│   │   ├── ErrorBoundary.tsx
│   │   └── types.ts
│   ├── components/                  # Shared sub-components
│   │   ├── ProGate.tsx
│   │   └── SidebarRoot.tsx          # Generic bar container
│   ├── lib/                         # Platform-agnostic business logic
│   │   ├── tasks.ts
│   │   ├── pomodoro.ts
│   │   ├── countdowns.ts
│   │   ├── counters.ts
│   │   ├── calendar.ts              # Pure formatting / logic
│   │   ├── github.ts
│   │   ├── leetcode/
│   │   │   ├── index.ts
│   │   │   ├── manual.ts
│   │   │   ├── provider.ts
│   │   │   └── types.ts
│   │   ├── license.ts
│   │   ├── jwt.ts
│   │   ├── metrics.ts               # Core metrics counting logic
│   │   └── review.ts
│   └── styles/
│       └── theme.css                # CSS variables & typography
└── tests/                           # Unit tests for UI & extracted logic
    ├── layoutEngine.test.ts
    ├── widget-registry.test.ts
    ├── tasks.test.ts
    ├── pomodoro.test.ts
    ├── customization.test.ts
    ├── dev-widgets.test.ts
    ├── license.test.ts
    └── metrics.test.ts
```

---

## 3. Import-Graph Summary & Layer Hierarchy

```mermaid
flowchart TD
    subgraph Layer 0: Core Shared
        SHARED["packages/shared<br/>(Schemas, Types, Port Interfaces, Constants)"]
    end

    subgraph Layer 1: Universal UI & Logic
        UI["packages/ui<br/>(Preact Widgets, Registry, Layout, Pure Libs)"]
    end

    subgraph Layer 2: Platform Hosts
        EXT["apps/extension<br/>(Chrome MV3, WXT, DOM Adapters, Background)"]
        DESK["apps/desktop<br/>(Tauri v2, Rust GSMTC, Win32 Hot-Edge)"]
    end

    UI -->|imports| SHARED
    EXT -->|imports| SHARED
    EXT -->|imports| UI
    DESK -->|imports| SHARED
    DESK -->|imports| UI

    style SHARED fill:#e1f5fe,stroke:#0288d1,stroke-width:2px
    style UI fill:#e8f5e9,stroke:#388e3c,stroke-width:2px
    style EXT fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style DESK fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px
```

### Invariant Rules
1. **Strict Dependency Order**: Layer 0 (`shared`) ← Layer 1 (`ui`) ← Layer 2 (`extension`, `desktop`).
2. **No Back-References**: `packages/ui` and `packages/shared` MUST NEVER reference `apps/extension`, `apps/desktop`, or any Chrome / Tauri API directly.
3. **No Circular Imports**: Verified by `madge --circular`.
4. **Boundary Linting**: Enforced via ESLint `no-restricted-imports` rule.

---

## 4. Files Importing WXT Auto-Imports or `@/` Aliases

When files are moved from `apps/extension` to `packages/ui`, imports using WXT auto-imports or the `@/` path alias must be remapped.

### WXT-Specific Imports (Must STAY in `apps/extension`):
- `wxt/sandbox`: Used in `apps/extension/src/entrypoints/background.ts` and `apps/extension/src/entrypoints/content/index.ts`. **STAYS in extension.**
- `wxt/client`: Used in `apps/extension/src/entrypoints/content/index.ts` (`createShadowRootUi`). **STAYS in extension.**
- `wxt/storage`: Used in `apps/extension/src/lib/storage.ts`. **STAYS in extension.**

### `@/` Path Aliases Requiring Rewriting on Move:
The following files currently use `@/` which resolved to `apps/extension/src`. When moved to `packages/ui`, they are rewritten to relative imports or `@slimbar/shared`:

| File to Move | Current `@/` Import | New Import in `packages/ui` |
|---|---|---|
| `src/registry/registry.tsx` | `@/widgets/...` | `../widgets/...` |
| `src/registry/registry.tsx` | `@/components/ProGate` | `../components/ProGate` |
| `src/widgets/CalendarWidget.tsx` | `@/lib/calendar` | `../lib/calendar` |
| `src/widgets/ClockWidget.tsx` | `@/lib/storage` | Replaced by `usePlatform().storage` |
| `src/widgets/MusicWidget.tsx` | `@/content/media` | Replaced by `usePlatform().media` |
| `src/widgets/TasksWidget.tsx` | `@/lib/tasks`, `@/lib/storage` | `../lib/tasks`, `usePlatform().storage` |
| `src/widgets/PomodoroWidget.tsx` | `@/lib/pomodoro`, `@/lib/storage` | `../lib/pomodoro`, `usePlatform().storage` |
| `src/widgets/NotesWidget.tsx` | `@/lib/storage` | Replaced by `usePlatform().storage` |
| `src/widgets/CountersWidget.tsx` | `@/lib/counters`, `@/lib/storage` | `../lib/counters`, `usePlatform().storage` |
| `src/widgets/CountdownsWidget.tsx`| `@/lib/countdowns`, `@/lib/storage` | `../lib/countdowns`, `usePlatform().storage` |
| `src/widgets/DevGitHubWidget.tsx` | `@/lib/github`, `@/lib/storage` | `../lib/github`, `usePlatform().storage` |
| `src/widgets/DevLeetCodeWidget.tsx`| `@/lib/leetcode`, `@/lib/storage` | `../lib/leetcode`, `usePlatform().storage` |

---

## 5. Files Using `wxt/storage`, `wxt/utils` or `chrome.*` Types

| Extension File | API Used | Refactoring Strategy for Platform Portability |
|---|---|---|
| `src/lib/storage.ts` | `storage.defineItem` (`wxt/storage`) | **STAY in extension**. Extension implements `StoragePort` wrapping these items. |
| `src/lib/alarms.ts` | `chrome.alarms.*` | **STAY in extension**. Extension implements `SchedulerPort`. Desktop uses Tokio interval. |
| `src/lib/permissions.ts` | `chrome.permissions.*` | **STAY in extension**. Extension-only permission gates. |
| `src/lib/calendar.ts` | `chrome.identity.getAuthToken` | Logic split: pure event parsing moves to `packages/ui/src/lib/calendar.ts`. Auth fetching uses `AuthPort`. |
| `src/lib/metrics.ts` | `chrome.runtime.getManifest` | Version and platform identity injected via `PlatformInfo` port. |
| `src/content/media.ts` | `chrome.runtime.sendMessage` | **STAY in extension**. Extension media listener. Desktop uses Windows GSMTC in Rust. |
| `src/entrypoints/background.ts` | `chrome.runtime`, `chrome.tabs`, `chrome.windows` | **STAY in extension**. Chrome MV3 lifecycle coordinator. |
| `src/entrypoints/offscreen/*` | `Audio`, `chrome.runtime.onMessage` | **STAY in extension**. Desktop uses direct audio without offscreen document. |

---

## 6. Shared Constants & Environment Values

The following shared constants in `packages/shared/src/constants.ts` are verified as universal:
- `BUILT_IN_WIDGETS`: Standard list of 10 widgets with default sizes, min/max dimensions, and pro tags.
- `DEFAULT_LAYOUT`: Default active widget list (`['clock', 'music', 'pomodoro', 'tasks']`).
- `DEFAULT_SETTINGS`: Default position (`right`), theme (`auto`), hotkey (`Alt+S`), audio enabled (`true`), sync enabled (`false`).
- `API_ENDPOINTS`: Base URLs for Cloudflare Worker (`https://api.slimbar.app/v1`).
- `STORAGE_KEYS`: Centralized enum of storage key names for cross-platform parity.

---

## 7. Risks & Questions for User

### Identified Risks & Mitigations
1. **Monorepo Build Integration**:
   - *Risk*: `packages/ui` must be consumable by both Vite (in `apps/desktop`) and WXT Vite (in `apps/extension`) without double-bundling Preact runtime.
   - *Mitigation*: Configure `packages/ui` with Preact as a `peerDependency`, export TypeScript source or modern ES module build with source maps.
2. **Audio Chime Parity**:
   - *Risk*: Chrome extension requires an offscreen document to play sounds in MV3. Desktop does not.
   - *Mitigation*: `NotifyPort.playSound()` encapsulates audio playback. Extension delegates to offscreen document; Desktop plays directly via HTML5 Audio in WebView or native Rust command.
3. **Storage Port Reactivity**:
   - *Risk*: Widgets currently subscribe to storage changes via `wxt/storage` watch listeners.
   - *Mitigation*: `StoragePort` exposes an `onChange<T>(key, callback): () => void` method returning an unlisten cleanup function, matching both `chrome.storage.onChanged` and Tauri event listeners.
4. **Prototype Exception Clarity**:
   - *Risk*: Accidental overwriting of `apps/desktop` prototype code during refactoring.
   - *Mitigation*: All `apps/desktop` files are marked `STAY` and frozen during Stages 1–6. In Stage 7, desktop prototype is wired to consume `packages/ui`.

---

## 8. Complete File-by-File Audit Table

> **Action Definitions:**
> - **`STAY`**: Retained in current location with zero or minimal export changes.
> - **`MOVE`**: Relocated to `packages/ui` via `git mv` to preserve git commit history.
> - **`ADAPT`**: Remains in place but adapted to implement/consume platform ports or re-export from `packages/ui`.
> - **`NEW`**: Created from scratch to establish ports, providers, or package skeletons.
> - **`DELETE-LATER`**: Retained for now; documented in `docs/CLEANUP_CANDIDATES.md` for future evaluation.

| Current Path | Action | New Path (if moved/created) | Reason | Who Imports It | chrome.*/wxt APIs Used | Risk Level |
|---|---|---|---|---|---|---|
| **Packages / Shared** | | | | | | |
| `packages/shared/package.json` | STAY | - | Root shared package definition | Monorepo workspaces | None | None |
| `packages/shared/tsconfig.json` | STAY | - | TypeScript configuration | `packages/shared` | None | None |
| `packages/shared/src/index.ts` | ADAPT | - | Re-exports all shared types, schemas, and ports | All apps and packages | None | Low |
| `packages/shared/src/constants.ts` | STAY | - | Universal application constants & defaults | All apps and widgets | None | None |
| `packages/shared/src/messages.ts` | STAY | - | Message types for IPC & Media | Background, media, adapters | None | None |
| `packages/shared/src/pro.ts` | STAY | - | Pro plan definitions & feature gates | License & widgets | None | None |
| `packages/shared/src/ports.ts` | NEW | `packages/shared/src/ports.ts` | Cross-platform port interfaces (Storage, Media, Notify, Auth, etc.) | `packages/ui`, `apps/extension`, `apps/desktop` | None | Low |
| `packages/shared/src/schemas/index.ts` | STAY | - | Schemas barrel | `packages/shared/src/index.ts` | None | None |
| `packages/shared/src/schemas/layout.ts` | STAY | - | Zod schemas for layout & sizes | Storage, layoutEngine | None | None |
| `packages/shared/src/schemas/settings.ts` | STAY | - | Zod schemas for settings | Storage, options | None | None |
| `packages/shared/src/schemas/storage.ts` | STAY | - | Zod schemas for tasks, pomodoro, cache | Storage, widgets | None | None |
| `packages/shared/src/types/index.ts` | STAY | - | Types barrel | `packages/shared/src/index.ts` | None | None |
| `packages/shared/src/types/media.ts` | ADAPT | - | Media state types; add `sourceAppId` / `sourceAppName` | Media hub, widgets, tauri | None | Low |
| `packages/shared/src/types/storage.ts` | STAY | - | Storage TypeScript types | Storage, widgets | None | None |
| `packages/shared/src/types/widgets.ts` | STAY | - | Widget manifests and ID types | Registry, layoutEngine | None | None |
| `packages/shared/src/tests/shared.test.ts` | STAY | - | Unit tests for shared schemas | `pnpm test` | None | None |
| **New Package: packages/ui** | | | | | | |
| `packages/ui/package.json` | NEW | `packages/ui/package.json` | UI package manifest | Monorepo workspaces | None | Low |
| `packages/ui/tsconfig.json` | NEW | `packages/ui/tsconfig.json` | UI TS configuration | `packages/ui` | None | Low |
| `packages/ui/vite.config.ts` | NEW | `packages/ui/vite.config.ts` | UI build & test configuration | Vitest / build | None | Low |
| `packages/ui/src/index.ts` | NEW | `packages/ui/src/index.ts` | UI barrel export | `apps/extension`, `apps/desktop` | None | Low |
| `packages/ui/src/platform/PlatformContext.tsx` | NEW | `packages/ui/src/platform/PlatformContext.tsx` | Dependency Injection context provider | All widgets | None | Low |
| `packages/ui/src/platform/usePlatform.ts` | NEW | `packages/ui/src/platform/usePlatform.ts` | Hook to access platform ports | All widgets | None | Low |
| `packages/ui/src/fakes/FakeStoragePort.ts` | NEW | `packages/ui/src/fakes/FakeStoragePort.ts` | In-memory storage port for tests | Vitest unit tests | None | None |
| `packages/ui/src/fakes/FakeMediaPort.ts` | NEW | `packages/ui/src/fakes/FakeMediaPort.ts` | Mock media port for tests | Vitest unit tests | None | None |
| `packages/ui/src/fakes/FakeNotifyPort.ts` | NEW | `packages/ui/src/fakes/FakeNotifyPort.ts` | Mock notify port for tests | Vitest unit tests | None | None |
| **Extension Widgets -> packages/ui** | | | | | | |
| `apps/extension/src/widgets/ClockWidget.tsx` | MOVE | `packages/ui/src/widgets/ClockWidget.tsx` | Pure clock view; uses timezone setting | Registry | None | Low |
| `apps/extension/src/widgets/NotesWidget.tsx` | MOVE | `packages/ui/src/widgets/NotesWidget.tsx` | Pure notes editor; uses StoragePort | Registry | None | Low |
| `apps/extension/src/widgets/TasksWidget.tsx` | MOVE | `packages/ui/src/widgets/TasksWidget.tsx` | Pure tasks view; uses StoragePort & tasks.ts | Registry | None | Low |
| `apps/extension/src/widgets/CountersWidget.tsx` | MOVE | `packages/ui/src/widgets/CountersWidget.tsx` | Pure counters view; uses StoragePort | Registry | None | Low |
| `apps/extension/src/widgets/CountdownsWidget.tsx` | MOVE | `packages/ui/src/widgets/CountdownsWidget.tsx` | Pure countdowns view; uses StoragePort | Registry | None | Low |
| `apps/extension/src/widgets/PomodoroWidget.tsx` | MOVE | `packages/ui/src/widgets/PomodoroWidget.tsx` | Pure Pomodoro timer UI; uses StoragePort | Registry | None | Medium |
| `apps/extension/src/widgets/CalendarWidget.tsx` | MOVE | `packages/ui/src/widgets/CalendarWidget.tsx` | Pure agenda view; uses StoragePort & AuthPort | Registry | None | Medium |
| `apps/extension/src/widgets/MusicWidget.tsx` | MOVE | `packages/ui/src/widgets/MusicWidget.tsx` | Pure media player UI; uses MediaPort | Registry | None | Medium |
| `apps/extension/src/widgets/DevGitHubWidget.tsx` | MOVE | `packages/ui/src/widgets/DevGitHubWidget.tsx` | GitHub activity view; uses HttpPort | Registry | None | Low |
| `apps/extension/src/widgets/DevLeetCodeWidget.tsx`| MOVE | `packages/ui/src/widgets/DevLeetCodeWidget.tsx`| LeetCode streak view; uses HttpPort | Registry | None | Low |
| **Extension Registry & Components -> packages/ui** | | | | | | |
| `apps/extension/src/registry/index.ts` | MOVE | `packages/ui/src/registry/index.ts` | Registry barrel | SidebarRoot, Bar | None | Low |
| `apps/extension/src/registry/registry.tsx` | MOVE | `packages/ui/src/registry/registry.tsx` | Widget registration map | Registry index | None | Low |
| `apps/extension/src/registry/layoutEngine.ts` | MOVE | `packages/ui/src/registry/layoutEngine.ts` | Layout compaction & calculation logic | Registry, Bar | None | Low |
| `apps/extension/src/registry/WidgetFrame.tsx` | MOVE | `packages/ui/src/registry/WidgetFrame.tsx` | Drag frame & container for widgets | Registry index | None | Low |
| `apps/extension/src/registry/ErrorBoundary.tsx` | MOVE | `packages/ui/src/registry/ErrorBoundary.tsx` | Widget error boundary wrapper | Registry index | None | Low |
| `apps/extension/src/registry/types.ts` | MOVE | `packages/ui/src/registry/types.ts` | Widget registration interfaces | Registry, Widgets | None | Low |
| `apps/extension/src/components/ProGate.tsx` | MOVE | `packages/ui/src/components/ProGate.tsx` | Pro-only lock overlay | Widgets, Options | None | Low |
| `apps/extension/src/styles/theme.css` | MOVE | `packages/ui/src/styles/theme.css` | Core CSS tokens, dark/light theme | Content bar, options | None | Low |
| **Extension Business Logic -> packages/ui** | | | | | | |
| `apps/extension/src/lib/tasks.ts` | MOVE | `packages/ui/src/lib/tasks.ts` | Pure tasks CRUD & filter functions | TasksWidget | None | Low |
| `apps/extension/src/lib/pomodoro.ts` | MOVE | `packages/ui/src/lib/pomodoro.ts` | Pure Pomodoro calculation logic | PomodoroWidget | None | Low |
| `apps/extension/src/lib/countdowns.ts` | MOVE | `packages/ui/src/lib/countdowns.ts` | Pure countdown calculation logic | CountdownsWidget | None | Low |
| `apps/extension/src/lib/counters.ts` | MOVE | `packages/ui/src/lib/counters.ts` | Pure counters CRUD & steps | CountersWidget | None | Low |
| `apps/extension/src/lib/calendar.ts` | MOVE | `packages/ui/src/lib/calendar.ts` | Calendar event parsing & formatting | CalendarWidget | `chrome.identity` (adapted) | Medium |
| `apps/extension/src/lib/github.ts` | MOVE | `packages/ui/src/lib/github.ts` | GitHub API client (fetch) | DevGitHubWidget | None | Low |
| `apps/extension/src/lib/leetcode/index.ts` | MOVE | `packages/ui/src/lib/leetcode/index.ts` | LeetCode aggregator | DevLeetCodeWidget | None | Low |
| `apps/extension/src/lib/leetcode/manual.ts` | MOVE | `packages/ui/src/lib/leetcode/manual.ts` | Manual streak tracking | LeetCode index | None | Low |
| `apps/extension/src/lib/leetcode/provider.ts` | MOVE | `packages/ui/src/lib/leetcode/provider.ts` | GraphQL client for LeetCode | LeetCode index | None | Low |
| `apps/extension/src/lib/leetcode/types.ts` | MOVE | `packages/ui/src/lib/leetcode/types.ts` | LeetCode data types | LeetCode modules | None | Low |
| `apps/extension/src/lib/license.ts` | MOVE | `packages/ui/src/lib/license.ts` | License verification & JWT checking | ProGate, Options | Standard Web Crypto | Low |
| `apps/extension/src/lib/jwt.ts` | MOVE | `packages/ui/src/lib/jwt.ts` | Client-side JWT decode | License module | None | Low |
| `apps/extension/src/lib/metrics.ts` | MOVE | `packages/ui/src/lib/metrics.ts` | Anonymous daily metric counters | Bar, widgets | `chrome.runtime` (adapted) | Low |
| `apps/extension/src/lib/review.ts` | MOVE | `packages/ui/src/lib/review.ts` | Milestone prompt calculation | Metrics | None | Low |
| **Extension Tests -> packages/ui** | | | | | | |
| `apps/extension/tests/tasks.test.ts` | MOVE | `packages/ui/tests/tasks.test.ts` | Unit tests for tasks logic & UI | Vitest | None | Low |
| `apps/extension/tests/customization.test.ts` | MOVE | `packages/ui/tests/customization.test.ts` | Tests for counters & countdowns | Vitest | None | Low |
| `apps/extension/tests/layoutEngine.test.ts` | MOVE | `packages/ui/tests/layoutEngine.test.ts` | Tests for layout compaction | Vitest | None | Low |
| `apps/extension/tests/widget-registry.test.ts`| MOVE | `packages/ui/tests/widget-registry.test.ts`| Tests for widget registry | Vitest | None | Low |
| `apps/extension/tests/dev-widgets.test.ts` | MOVE | `packages/ui/tests/dev-widgets.test.ts` | Tests for GitHub & LeetCode logic | Vitest | None | Low |
| `apps/extension/tests/license.test.ts` | MOVE | `packages/ui/tests/license.test.ts` | Tests for license validation | Vitest | None | Low |
| `apps/extension/tests/metrics.test.ts` | MOVE | `packages/ui/tests/metrics.test.ts` | Tests for aggregate metrics | Vitest | None | Low |
| `apps/extension/tests/pomodoro.test.ts` | ADAPT | `packages/ui/tests/pomodoro.test.ts` | Pure tests move; background test stays in ext | Vitest | None | Medium |
| `apps/extension/tests/calendar.test.ts` | ADAPT | `packages/ui/tests/calendar.test.ts` | Pure tests move; background test stays in ext | Vitest | None | Medium |
| **Extension Platform Adapters & Host (ALL STAY)** | | | | | | |
| `apps/extension/package.json` | ADAPT | - | Add dependency on `@slimbar/ui` | Monorepo | None | Low |
| `apps/extension/wxt.config.ts` | ADAPT | - | Alias `@slimbar/ui` to `packages/ui/src` | Build | None | Low |
| `apps/extension/src/platform/index.ts` | NEW | `apps/extension/src/platform/index.ts` | Exports Chrome platform adapter bundle | `bar.ts`, `options/main.tsx` | None | Low |
| `apps/extension/src/platform/ChromeStoragePort.ts`| NEW | `apps/extension/src/platform/ChromeStoragePort.ts`| Implements `StoragePort` via `storage.ts` | Platform index | `chrome.storage` | Low |
| `apps/extension/src/platform/ChromeMediaPort.ts` | NEW | `apps/extension/src/platform/ChromeMediaPort.ts` | Implements `MediaPort` via runtime messaging | Platform index | `chrome.runtime` | Low |
| `apps/extension/src/platform/ChromeNotifyPort.ts`| NEW | `apps/extension/src/platform/ChromeNotifyPort.ts`| Implements `NotifyPort` via offscreen sound | Platform index | `chrome.runtime` | Low |
| `apps/extension/src/platform/ChromeAuthPort.ts` | NEW | `apps/extension/src/platform/ChromeAuthPort.ts` | Implements `AuthPort` via `chrome.identity` | Platform index | `chrome.identity` | Low |
| `apps/extension/src/content/bar.ts` | ADAPT | - | Mounts `packages/ui` inside Shadow DOM | Content script | DOM / Shadow DOM | Medium |
| `apps/extension/src/content/media.ts` | STAY | - | Tab media listeners & bridge communication | Content script | DOM / `chrome.runtime` | Low |
| `apps/extension/src/adapters/index.ts` | STAY | - | DOM music scraper factory | `content/media.ts` | None | None |
| `apps/extension/src/adapters/spotify.ts` | STAY | - | Spotify DOM adapter | Adapters index | None | None |
| `apps/extension/src/adapters/youtube.ts` | STAY | - | YouTube DOM adapter | Adapters index | None | None |
| `apps/extension/src/adapters/ytmusic.ts` | STAY | - | YT Music DOM adapter | Adapters index | None | None |
| `apps/extension/src/adapters/clickFirst.ts` | STAY | - | DOM click helper | Adapters | None | None |
| `apps/extension/src/adapters/types.ts` | STAY | - | Adapter interfaces | Adapters | None | None |
| `apps/extension/src/entrypoints/background.ts` | STAY | - | Chrome MV3 background service worker | Extension lifecycle | All chrome.* | Medium |
| `apps/extension/src/entrypoints/content/index.ts`| STAY | - | Content script entrypoint | Web pages | `wxt/sandbox` | Low |
| `apps/extension/src/entrypoints/bridge.content.ts`| STAY | - | Page bridge script for isolated world | Main world | DOM `window.postMessage` | Low |
| `apps/extension/src/entrypoints/main-world.ts` | STAY | - | Main world script for Spotify/YT hooks | Bridge | DOM | Low |
| `apps/extension/src/entrypoints/offscreen/main.ts`| STAY | - | Audio element offscreen player | Background | DOM Audio, `chrome.runtime` | Low |
| `apps/extension/src/entrypoints/offscreen/index.html`| STAY | - | Offscreen document HTML | Background | None | None |
| `apps/extension/src/entrypoints/onboarding/main.tsx`| STAY | - | First-run onboarding wizard | Extension install | `chrome.tabs` | Low |
| `apps/extension/src/entrypoints/onboarding/index.html`| STAY | - | Onboarding HTML | Extension | None | None |
| `apps/extension/src/entrypoints/options/main.tsx`| STAY | - | Full extension settings page | User settings | `chrome.storage`, `identity` | Low |
| `apps/extension/src/entrypoints/options/index.html`| STAY | - | Options HTML | Extension | None | None |
| `apps/extension/src/lib/storage.ts` | STAY | - | WXT storage definition items | Extension platform adapters | `wxt/storage` | Low |
| `apps/extension/src/lib/alarms.ts` | STAY | - | Chrome alarms scheduler | Background | `chrome.alarms` | Low |
| `apps/extension/src/lib/sync.ts` | STAY | - | Cloudflare D1 encrypted sync | Background | Web Crypto, fetch | Low |
| `apps/extension/src/lib/permissions.ts` | STAY | - | Chrome optional permissions helper | Options, widgets | `chrome.permissions` | Low |
| `apps/extension/src/lib/media-hub.ts` | STAY | - | Multi-tab media arbitration | Background | None | None |
| `apps/extension/src/lib/messaging.ts` | STAY | - | Typed message senders | Content, options | `chrome.runtime`, `chrome.tabs`| Low |
| `apps/extension/tests/adapters.test.ts` | STAY | - | Tests for DOM media scraping | Vitest | None | None |
| `apps/extension/tests/bar.test.ts` | STAY | - | Tests for DOM bar injection & hover | Vitest | None | None |
| `apps/extension/tests/media.test.ts` | STAY | - | Tests for content media bridge | Vitest | None | None |
| `apps/extension/tests/media-hub.test.ts` | STAY | - | Tests for tab media arbitration | Vitest | None | None |
| `apps/extension/tests/background-media.test.ts`| STAY | - | Tests for background tab media storage | Vitest | `chrome.storage` | None |
| `apps/extension/tests/storage.test.ts` | STAY | - | Tests for extension storage items | Vitest | None | None |
| `apps/extension/tests/sync.test.ts` | STAY | - | Tests for encrypted sync | Vitest | None | None |
| `apps/extension/tests/setup.ts` | STAY | - | Global test setup & Chrome mock | Vitest | None | None |
| `apps/extension/tests/e2e/extension.spec.ts` | STAY | - | Playwright Chrome extension E2E | Playwright | Chrome MV3 | Medium |
| **Desktop Prototype Files (ALL STAY - PROTOTYPE EXCEPTION)** | | | | | | |
| `apps/desktop/package.json` | STAY | - | Desktop frontend package manifest | Monorepo | None | None |
| `apps/desktop/tsconfig.json` | STAY | - | Desktop TypeScript config | `apps/desktop` | None | None |
| `apps/desktop/vite.config.ts` | STAY | - | Desktop Vite bundler config | Vite | None | None |
| `apps/desktop/index.html` | STAY | - | Tauri main bar webview HTML | Tauri | None | None |
| `apps/desktop/src/main.tsx` | STAY | - | Desktop frontend entrypoint | Main webview | None | None |
| `apps/desktop/src/App.tsx` | STAY | - | Desktop prototype bar layout | Frontend | Tauri IPC | Low |
| `apps/desktop/src/App.css` | STAY | - | Desktop prototype styles | `App.tsx` | None | None |
| `apps/desktop/src/components/ClockWidget.tsx` | STAY | - | Prototype clock widget (replaces with UI in Stg 7) | `App.tsx` | None | None |
| `apps/desktop/src/components/MusicWidget.tsx` | STAY | - | Prototype music widget (replaces with UI in Stg 7) | `App.tsx` | None | None |
| `apps/desktop/src/lib/tauri.ts` | STAY | - | Tauri IPC wrappers (`invoke`, `listen`) | Prototype components | `@tauri-apps/api` | None |
| `apps/desktop/src-tauri/Cargo.toml` | STAY | - | Rust crate dependencies (tauri, windows) | Cargo | Windows API | None |
| `apps/desktop/src-tauri/tauri.conf.json` | STAY | - | Tauri v2 window & plugin configuration | Tauri CLI | None | None |
| `apps/desktop/src-tauri/build.rs` | STAY | - | Tauri build script | Cargo | None | None |
| `apps/desktop/src-tauri/capabilities/default.json`| STAY | - | Tauri v2 security capabilities | Tauri runtime | None | None |
| `apps/desktop/src-tauri/src/main.rs` | STAY | - | Tauri v2 main entrypoint & IPC commands | Native app | Windows API | Low |
| `apps/desktop/src-tauri/src/bar.rs` | STAY | - | Win32 styles (`WS_EX_NOACTIVATE`, click-through) | `main.rs` | Win32 API | Low |
| `apps/desktop/src-tauri/src/edge.rs` | STAY | - | Win32 cursor polling for hot-edge trigger | `main.rs` | Win32 API | Low |
| `apps/desktop/src-tauri/src/fullscreen.rs` | STAY | - | Win32 fullscreen app detection | `edge.rs` | Win32 API | Low |
| `apps/desktop/src-tauri/src/media.rs` | STAY | - | Windows GSMTC native media controller | `main.rs` | WinRT GSMTC | Low |
| `apps/desktop/src-tauri/src/config.rs` | STAY | - | Hot-edge timing & dimension thresholds | `edge.rs` | None | None |
| **New Desktop Files (Planned for Stage 7)** | | | | | | |
| `apps/desktop/settings.html` | NEW | `apps/desktop/settings.html` | Desktop settings webview HTML | Tauri | None | Low |
| `apps/desktop/src/settings.tsx` | NEW | `apps/desktop/src/settings.tsx` | Desktop settings entrypoint | `settings.html` | None | Low |
| `apps/desktop/src/platform/index.ts` | NEW | `apps/desktop/src/platform/index.ts` | Desktop platform adapter bundle | Desktop Bar & Settings | None | Low |
| `apps/desktop/src/platform/TauriStoragePort.ts` | NEW | `apps/desktop/src/platform/TauriStoragePort.ts` | Implements `StoragePort` via Tauri Store / FS | Platform index | Tauri IPC | Low |
| `apps/desktop/src/platform/TauriMediaPort.ts` | NEW | `apps/desktop/src/platform/TauriMediaPort.ts` | Implements `MediaPort` via Tauri GSMTC IPC | Platform index | Tauri IPC | Low |
| `apps/desktop/src/platform/TauriNotifyPort.ts` | NEW | `apps/desktop/src/platform/TauriNotifyPort.ts` | Implements `NotifyPort` via Web Audio / Tauri | Platform index | None | Low |
| `apps/desktop/src/platform/TauriAuthPort.ts` | NEW | `apps/desktop/src/platform/TauriAuthPort.ts` | Implements `AuthPort` via loopback OAuth | Platform index | System browser | Medium |
| **Suspected Dead Code (Clean-Up Candidates)** | | | | | | |
| `apps/extension/src/components/SidebarRoot.tsx` | DELETE-LATER | - | Unused legacy Preact root (replaced by bar.ts) | None | None | Low |

---

## 9. Verification & Gate Strategy

Every stage transition strictly enforces the zero-regression **GATE**:
```bash
pnpm install --frozen-lockfile   # Ensure lockfile stability
pnpm lint                       # 0 warnings, 0 errors
pnpm -r typecheck               # All packages pass TypeScript compile
pnpm -r test                    # 100% Vitest unit tests pass
pnpm --filter @slimbar/extension build  # WXT builds .output/chrome-mv3
pnpm --filter @slimbar/api test         # Cloudflare Worker tests pass
pnpm --filter @slimbar/web build        # Astro static site builds
```

---
*End of File Plan. Pending user approval before Stage 2.*
