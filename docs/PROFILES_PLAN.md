# SlimBar Profiles-as-Modes Implementation Plan

**Inspection Date:** 2026-12-10  
**Current Branch:** `main` (local branches present: `main`, `master`, `desktop-app`; tag: `extension-v0`)  
**Workspace Note:** Uncommitted changes from the prior background-stats fix (`SLIMBAR_GET_LEETCODE` / `SLIMBAR_GET_GITHUB`) are currently present in the working tree.  
**Shared UI Package (`packages/ui`):** **Exists** (`@slimbar/ui`), with ESLint `no-restricted-imports` and `no-restricted-globals` forbidding `chrome`, `browser`, `@tauri-apps/*`, and `wxt/*` inside `packages/ui`.

---

## 1. Current Architecture Inventory (Stage 0 Inspection)

### 1.1 Profile / Layout State, Types & Schemas
| Concern | Location | Details |
|---|---|---|
| Layout & Settings Types | `packages/shared/src/types/storage.ts` | `ProfileLayout` (`order`, `enabled`, `sizes`), `LayoutSync` (`version`, `profile`, `profiles`, `widgetSettings`), `SettingsSync`, `TaskItem`, `PomodoroState`, `CustomCounter`, `CountdownItem` |
| Shared Constants & Defaults | `packages/shared/src/constants.ts` | `STORAGE_KEYS`, `FREE_LIMITS` (`profiles: 2`, `calendars: 1`, `themes: 2`, `customCounters: 3`), `PRO_LIMITS`, `DEFAULT_SETTINGS`, `DEFAULT_LAYOUT` (v1: `study`, `work`, `chill`), `BUILT_IN_WIDGETS` |
| Canonical Layout & Sync Zod Schemas | `packages/shared/src/schemas.ts` | `ProfileSchema`, `LayoutSchema` (aliased as `LayoutSyncSchema`), `SettingsSchema`, `migrateSettings()`, `SyncPayloadSchema` |
| Legacy Duplicate Storage Schemas | `packages/shared/src/schemas/storage.ts`, `packages/shared/src/schemas/layout.ts` | Separate `ProfileLayoutSchema` and `LayoutSyncSchema` (`v1`); `ExportedLayoutSchema` imports from `./storage` instead of `../schemas` |
| Layout Engine & `migrate()` | `packages/ui/src/registry/layoutEngine.ts` | `CURRENT_LAYOUT_VERSION = 1`, `KNOWN_WIDGET_IDS`, `MAX_LAYOUT_JSON_BYTES = 100 KB`, `getActiveWidgets()`, `reorderWidgets()`, `toggleWidget()`, `setWidgetSize()`, `migrateLayout()`, `exportLayoutToJson()`, `importLayoutFromJson()` |
| Widget Registry & Frame | `packages/ui/src/registry/types.ts`, `packages/ui/src/registry/index.ts`, `packages/ui/src/registry/WidgetFrame.tsx`, `apps/extension/src/registry/index.ts` | 10 registered widgets (`clock`, `music`, `tasks`, `notes`, `pomodoro`, `dev-leetcode`, `dev-github`, `calendar`, `countdowns`, `counters`). `WidgetFrame` maintains local expand/compact state and does not persist collapse state per profile (Extension `bar.ts` does not pass `onSizeChange`). |

### 1.2 Storage Keys & Readers / Writers
All widget data is currently **global** (un-scoped across profiles):

| Data Domain | Current Keys (Extension / UI wrapper) | Desktop Keys (`apps/desktop`) | Readers & Writers |
|---|---|---|---|
| Layout & Active Profile | `sync:layout` (`slimbar:layout` constant unused) | `layout` | `apps/extension/src/lib/storage.ts`, `packages/ui/src/lib/storage.ts`, `apps/extension/src/content/bar.ts`, `apps/extension/src/entrypoints/options/main.tsx`, `apps/extension/src/entrypoints/onboarding/main.tsx`, `apps/extension/src/lib/sync.ts`, `apps/desktop/src/settings.tsx` |
| Global Settings (including Pomodoro durations, accent, timezones) | `sync:settings` | `settings` | `apps/extension/src/lib/storage.ts`, `packages/ui/src/lib/storage.ts`, `apps/extension/src/content/bar.ts`, `apps/extension/src/entrypoints/background.ts`, `apps/extension/src/entrypoints/options/main.tsx`, `apps/extension/src/entrypoints/onboarding/main.tsx`, `apps/extension/src/lib/sync.ts`, `packages/ui/src/widgets/PomodoroWidget.tsx`, `packages/ui/src/widgets/ClockWidget.tsx` |
| Tasks | `local:tasks` | `local:tasks` via `StoragePort` | `packages/ui/src/lib/storage.ts`, `apps/extension/src/lib/storage.ts`, `packages/ui/src/widgets/TasksWidget.tsx` |
| Notes | `local:notes` | `local:notes` via `StoragePort` | `packages/ui/src/lib/storage.ts`, `apps/extension/src/lib/storage.ts`, `packages/ui/src/widgets/NotesWidget.tsx` |
| Counters | `local:counters` | `local:counters` via `StoragePort` | `packages/ui/src/lib/storage.ts`, `apps/extension/src/lib/storage.ts`, `apps/extension/src/lib/sync.ts`, `packages/ui/src/widgets/CountersWidget.tsx` |
| Countdowns | `local:countdowns` | `local:countdowns` via `StoragePort` | `packages/ui/src/lib/storage.ts`, `apps/extension/src/lib/storage.ts`, `packages/ui/src/widgets/CountdownsWidget.tsx` |
| Pomodoro State | `local:pomodoro` | `local:pomodoro` via `StoragePort` | `packages/ui/src/lib/storage.ts`, `apps/extension/src/lib/storage.ts`, `packages/ui/src/widgets/PomodoroWidget.tsx`, `apps/extension/src/entrypoints/background.ts` (startup check, alarm completion, `pomodoro-toggle` shortcut) |
| Calendar Cache | `local:calendarCache` | `local:calendarCache` | `packages/ui/src/lib/storage.ts`, `apps/extension/src/lib/storage.ts`, `apps/extension/src/lib/calendar.ts`, `packages/ui/src/widgets/CalendarWidget.tsx` |

### 1.3 Every Place Reading Active Profile or Writing Per-Widget Data
- **Reads `layout.profile` / `profiles[profile]`:**
  1. `apps/extension/src/content/bar.ts` (`updateProfileButtons` lines 708–742, `renderDockWidgets` lines 768–796, `getLayout`/`watchLayout` lines 804–818)
  2. `apps/extension/src/entrypoints/options/main.tsx` (`selectedProfile`, `handleSwitchProfile`, `handleToggleWidget`, `handleSizeChange`, `handleMoveUp`/`Down`, `handleExportLayout`, `handleImportSubmit`)
  3. `apps/extension/src/entrypoints/onboarding/main.tsx` (lines 106–114 & 183–197 — writes only `profiles.study.enabled`)
  4. `packages/ui/src/registry/index.ts` (`getEnabledWidgets`)
  5. `packages/ui/src/registry/layoutEngine.ts` (`getActiveWidgets`, `reorderWidgets`, `toggleWidget`, `setWidgetSize`, `migrateLayout`, `exportLayoutToJson`)
  6. `apps/desktop/src/settings.tsx` (lines 431–450 — profile tabs; Note: `apps/desktop/src/App.tsx` currently renders a static list of 5 widgets directly without reading `layout`)
- **Why Study Pomodoro could open on `LONG BREAK 15:00`:**
  - `completeSession()` in `packages/ui/src/lib/pomodoro.ts` leaves `mode: 'shortBreak' | 'longBreak'` (`startedAt: null`) persisted in `local:pomodoro` after a work session completes (and `longBreak` after `longEvery` sessions). `checkDayReset()` resets `dayKey` and `completedToday: 0`, but does not reset an idle break back to `'work'`, nor does widget/bar mount normalize idle state to focus mode.
- **UI Surfaces Needing Mode Awareness:**
  - **Collapsed Strip (`apps/extension/src/content/bar.ts` lines 565–678, 870–916):** Currently static: indicator dot + `HH:MM` clock + `#music` + `#collapsed-play` + `#expand-btn` + `#gear`. Has no Pomodoro ring, next-event countdown, or strip-summary mode switching yet.
  - **Options / Settings (`apps/extension/src/entrypoints/options/main.tsx`):** Hardcoded `(['study', 'work', 'chill'] as const)` tabs, global `accent` / `disabledSites` / `timezones`, no UI for creating/renaming/duplicating/deleting profiles, no Pomodoro durations/notifications/goals/hero/stripSummary/quickActions/autoSwitch controls.
  - **ProGate / Free Limits:** `FREE_LIMITS.profiles = 2` exists in `packages/shared/src/constants.ts`, `PRO_FEATURES.unlimited_profiles` in `packages/shared/src/pro.ts`, and `checkFreeLimits()` in `packages/ui/src/lib/license.ts`, but profile count/creation is not enforced in `bar.ts` or `options/main.tsx`. (`apps/desktop/src/settings.tsx` line 452 uses `"unlimited-profiles"` with a hyphen instead of `"unlimited_profiles"`.)
  - **Pro Encrypted Sync (`apps/extension/src/lib/sync.ts`):** Syncs `{ version, updatedAt, layout, settings, counters }` via WebCrypto PBKDF2 + AES-GCM. Tasks, notes, and calendar remain strictly local.
  - **Existing Tests:** `packages/shared/test/schemas.test.ts`; `packages/ui/tests/{customization,dev-widgets,layoutEngine,license,metrics,platform-music,tasks,widget-registry}.test.ts`; `apps/extension/tests/{adapters,background-media,background-stats,bar,calendar,media-hub,media,pomodoro,storage,sync}.test.ts` + `e2e/extension.spec.ts`; `apps/api/test/*.test.ts`.

---

## 2. Proposed Data Model (Stage 1 Target)

Bump `CURRENT_LAYOUT_VERSION` to `2` in `packages/shared/src/schemas.ts` + `packages/ui/src/registry/layoutEngine.ts`:

- `StripSummarySchema`: `'timer' | 'nextEvent' | 'nowPlaying' | 'none'`
- `HeroKindSchema`: `'pomodoro' | 'nextEvent' | 'music' | 'none'`
- `QuickActionSchema`: `'startFocus' | 'logProblem' | 'addTask' | 'openCalendar' | 'playPause' | 'sleepTimer'` (max 3)
- `AutoRuleSchema`:
  - `{ kind: 'schedule', days: number[] (0-6), start: 'HH:MM', end: 'HH:MM', profileId: string }`
  - `{ kind: 'calendarKeyword', keywords: string[], profileId: string }`
- `ProfileV2Schema` (`Profile`):
  - `id` (`'study' | 'work' | 'chill'` or UUID for custom)
  - `name` (trimmed 1–24 chars)
  - `icon` (validated against fixed allowlist of safe emoji / icon keys)
  - `accent` (`^#[0-9A-Fa-f]{6}$`, checked/adjusted for WCAG AA contrast on active theme)
  - `builtIn` (`boolean`)
  - `heroWidget` (`HeroKind`)
  - `widgets`: `{ order, enabled, sizes, collapsed?: Record<string, boolean> }`
  - `widgetSettings`: `Record<string, Record<string, unknown>>`
  - `settings`: `{ pomodoro: { focusMin, shortMin, longMin, longEvery, autoCycle }, notifications: { timer, calendar, other }, sound, density: 'comfortable' | 'compact' }`
  - `stripSummary`: `StripSummary`
  - `quickActions`: array max 3
  - `goals`: `{ dailyPomodoros?, dailyProblems?, dailyTasks? }`
  - `autoSwitch`: `{ enabled?: boolean, rules: AutoRule[] }`
- `LayoutV2Schema` (`Layout`):
  - `{ version: 2, activeProfileId: string, profiles: Record<string, Profile>, manualOverride?: { profileId: string, until: number }, autoSwitchEnabled?: boolean, autoSwitchedByRule?: string | null, lockedProfileIds?: string[] }`
- **Scoped Data & Pomodoro Stats:**
  - Tasks & Notes stored under `local:tasks:{profileId}` and `local:notes:{profileId}`.
  - `CustomCounter` & `CountdownItem` gain optional `profileId?: string | null` (default `null` = shared across all profiles).
  - Global `PomodoroState` (`local:pomodoro`) keeps single active timer state + adds optional `activeProfileId?: string | null` (profile that started the session) and `completedByProfile?: Record<string, { dayKey: string; count: number }>` (plus global `completedToday` / `dayKey` for backward compatibility).
  - Sleep timer state stored under `local:sleepTimer` (`{ endsAt: number | null; durationMin: number }`) backed by `SchedulerPort` / alarm `sleep-timer-end`.

---

## 3. Staged Migration & Rollout Plan

1. **Stage 1 — Data Model, Built-in Mode Defaults, & `migrateLayout()` (`@slimbar/shared` + `@slimbar/ui`)**
   - Define v2 Zod schemas, inferred types, contrast-checking WCAG AA color helper, built-in mode defaults (`study`, `work`, `chill`), and profile presets (`exam-prep`, `deep-work`, `coding`, `meetings`, `chill`, `custom`).
   - Implement `migrateLayout(raw)` handling v1 -> v2, v2 idempotency, preserving each profile's existing widget `order`/`enabled`/`sizes` and active profile, and falling back safely to v2 defaults on corrupt/missing input.
   - Keep `layout_v_prev` (`local:layout_v_prev`) one-release backup before writing migrated v2 layout.
   - **Storage Quota Note:** Serialized v2 default layout with 3 full `Profile` objects + `widgetSettings` + custom profiles risks exceeding `chrome.storage.sync`'s `8,192`-byte (`QUOTA_BYTES_PER_ITEM`) limit. Plan is to store v2 `layout` in `local:layout` (while reading `sync:layout` as a migration source, leaving a backup, and keeping Pro Cloud Sync syncing `layout` inside its single encrypted blob).

2. **Stage 2 — Scoped Data (`tasks`, `notes`, `counters`, `countdowns`, per-profile Pomodoro stats)**
   - Add profile-scoped storage APIs (`getTasksForProfile(id)`, `setTasksForProfile(id, tasks)`, `watchTasksForProfile(id, cb)`, same for `notes`), filter helpers for `counters`/`countdowns` (`profileId ?? null`), and one-time storage migration moving `local:tasks` & `local:notes` into the profile that was active at migration time while preserving `local:tasks_v_prev` / `local:notes_v_prev`.
   - Track Pomodoro completions per profile when `completeSession()` runs while keeping one global running timer.

3. **Stage 3 — Hero Widgets, Compact Density & Quick Actions (`packages/ui` + `bar.ts`)**
   - Add `ProfileProvider` / `useActiveProfile()` context in `packages/ui` so all widgets receive the active `Profile` without `chrome.*` imports.
   - Implement `HeroSlot` with `PomodoroHero` (always opens on Focus mode when idle unless actively running/paused), `NextEventHero` (next event + countdown + top 3 open tasks for the active profile + inline `Connect Google Calendar` calling `AuthPort.signIn()`), and `MusicHero` (artwork, capabilities-aware controls, sleep timer 15/30/60 min via `SchedulerPort` + background alarm).
   - Add Quick Actions row (max 3 buttons), per-profile card collapse state + `'compact'` density mode, and per-profile widget defaults (e.g., Clock disabled by default in Chill).

4. **Stage 4 — Live Mode Switching, Strip Summary & Contrast/Notification Enforcement**
   - Apply active profile's `--accent` (WCAG AA checked/adjusted), `--accent-contrast`, density, hero, widget order, Pomodoro idle durations, and collapsed strip summary (`timer` SVG progress ring, `nextEvent` countdown, `nowPlaying` artwork/play state, `none` clock-only) across strip, dock, options, and background.
   - Respect `profile.settings.notifications` (`timer`, `calendar`) and `profile.settings.sound` in `apps/extension/src/entrypoints/background.ts`.
   - Profile switcher buttons display icon + accent dot; manual switch sets `manualOverride`.
   - Run full GATE + Playwright Extension E2E.

5. **Stage 5 — Settings UI, Presets, Export/Import, Sync & `FREE_LIMITS`**
   - Build platform-neutral `ProfilesSettings` / profile editor components in `packages/ui` and mount in `options/main.tsx` (and align `apps/desktop/src/settings.tsx` `"unlimited_profiles"`).
   - Support create (from presets: Exam prep, Deep work, Coding, Meetings, Chill, Custom), rename, duplicate, reorder, delete custom, reset built-ins, per-profile Pomodoro/notifications/density/stripSummary/quickActions/goals/widgets/widgetSettings.
   - Enforce chosen `FREE_LIMITS` rule with `ProGate` and read-only lock on downgrade (never delete profiles).
   - Update `exportLayoutToJson` / `importLayoutFromJson` (strict 100 KB limit, v1 import via `migrateLayout()`, strip tasks/notes/calendar) and `sync.ts` (`SyncPayloadSchema` backward compatible with v1/v2 clients).

6. **Stage 6 — Opt-in Auto-Switch Engine (`packages/ui` + `background.ts`)**
   - Pure `evaluateAutoSwitch(layout, calendarCache, now)` with schedule windows (including overnight windows & weekday filters) and on-device cached calendar keyword matching (first rule wins).
   - Scheduled via `SchedulerPort` / alarm boundaries (no 1-minute polling), calendar refresh, startup/resume.
   - Defer automatic switching while typing in a bar input (`document.activeElement` / shadow `activeElement`); show `'auto'` badge; clear/set `manualOverride` until next rule boundary or local midnight.

7. **Stage 7 — Empty States, Onboarding, Docs & Final Verification**
   - Actionable empty states in Calendar (`Connect Google Calendar`), Tasks (`Add your first task`), Music (`Open a music app`), LeetCode/Counters (`Set today's target`), Notes (`Start writing`).
   - Add starting-mode selector step in Onboarding (`Study` / `Work` / `Chill`) explaining profiles are modes.
   - Update `README.md`, `docs/`, `MIGRATION_MAP.md` / `DECISIONS.md` if applicable, and run full workspace GATE + Playwright E2E.

---

## 4. Planned File List

### Create
- `packages/ui/src/lib/profiles.ts` (v2 profile presets, contrast AA helper, migration orchestrator helpers, scoped storage keys)
- `packages/ui/src/lib/autoSwitch.ts` (pure rule evaluator + boundary scheduler calculation)
- `packages/ui/src/lib/contrast.ts` (WCAG AA luminance / contrast adjustment helpers)
- `packages/ui/src/lib/strings.ts` (centralized i18n-ready UI strings for new profile/hero/empty-state labels)
- `packages/ui/src/platform/ProfileContext.tsx` (reactive active profile context)
- `packages/ui/src/components/HeroSlot.tsx`
- `packages/ui/src/components/heroes/PomodoroHero.tsx`
- `packages/ui/src/components/heroes/NextEventHero.tsx`
- `packages/ui/src/components/heroes/MusicHero.tsx`
- `packages/ui/src/components/QuickActionsBar.tsx`
- `packages/ui/src/components/ProfileSwitcher.tsx`
- `packages/ui/src/components/ProfilesSettingsSection.tsx`
- `packages/ui/tests/profiles.test.ts`, `packages/ui/tests/autoSwitch.test.ts`, `packages/ui/tests/heroes.test.tsx`
- `docs/CLEANUP_CANDIDATES.md` (if any dead code is retired instead of deleted)

### Change
- `packages/shared/src/types/storage.ts`, `packages/shared/src/schemas.ts`, `packages/shared/src/schemas/layout.ts`, `packages/shared/src/schemas/storage.ts`, `packages/shared/src/constants.ts`, `packages/shared/src/index.ts`, `packages/shared/test/schemas.test.ts`
- `packages/ui/src/index.ts`, `packages/ui/src/lib/storage.ts`, `packages/ui/src/lib/pomodoro.ts`, `packages/ui/src/lib/counters.ts`, `packages/ui/src/lib/countdowns.ts`, `packages/ui/src/registry/layoutEngine.ts`, `packages/ui/src/registry/index.ts`, `packages/ui/src/registry/types.ts`, `packages/ui/src/registry/WidgetFrame.tsx`
- `packages/ui/src/widgets/{Tasks,Notes,Pomodoro,Counters,Countdowns,Calendar,Clock,Music,DevLeetCode,DevGitHub}Widget.tsx`
- `packages/ui/tests/{customization,layoutEngine,tasks}.test.ts`
- `apps/extension/src/lib/storage.ts`, `apps/extension/src/lib/sync.ts`, `apps/extension/src/lib/alarms.ts`
- `apps/extension/src/entrypoints/background.ts`, `apps/extension/src/content/bar.ts`, `apps/extension/src/entrypoints/options/main.tsx`, `apps/extension/src/entrypoints/onboarding/main.tsx`
- `apps/extension/tests/{storage,sync,pomodoro,bar}.test.ts`, `apps/extension/tests/e2e/extension.spec.ts`
- `apps/desktop/src/App.tsx`, `apps/desktop/src/settings.tsx` (keep typecheck green & `"unlimited_profiles"` key aligned)
- `README.md`, relevant `docs/*.md`

---

## 5. Risks & Mitigations
- **`chrome.storage.sync` 8 KB Item Quota:** Moving v2 `layout` to `local:layout` (while reading/backing up legacy `sync:layout` and keeping encrypted Pro cloud sync for cross-device transfer) avoids silent quota failures.
- **Bundle Size Budget (`content-scripts/content.js <= 60 KB` gzipped):** Currently at `57.80 KB / 60.00 KB`. Adding heroes + quick actions + strip logic risks exceeding 60 KB unless icons stay inline/lightweight SVG and Settings UI stays in `options` rather than bundled into `content.js`. We should verify `node scripts/check-bundle-size.js` after Stage 3/4.
- **Existing E2E / Unit Tests Assuming Legacy v1 Layout or Static Strip:** Updating `bar.test.ts` and `extension.spec.ts` carefully alongside v1-compatible `migrateLayout()` keeps regressions caught.
- **Clock Display / Duplicate Schemas:** `packages/shared/src/schemas.ts` vs `schemas/storage.ts` currently define overlapping `LayoutSyncSchema`; consolidating imports in Stage 1 prevents schema drift.
- **Running Pomodoro Isolation:** Never overwrite `startedAt`/`pausedRemainingMs`/`durationMs` during profile switch or auto-switch when timer is active (`startedAt !== null || pausedRemainingMs !== null`).

---

## 6. Open Questions (Waiting for Confirmation Before Editing)

1. **`FREE_LIMITS` for Profiles (Required Decision):** Currently `FREE_LIMITS.profiles` is `2` in `packages/shared/src/constants.ts`, though all 3 built-in profiles (`study`, `work`, `chill`) are currently selectable without gating. Which rule should we enforce?
   - **(a)** Three built-ins (`Study`, `Work`, `Chill`) free; creating custom profiles requires Pro (`unlimited_profiles`).
   - **(b)** Strictly 2 profiles free (`Study` + `Work` unlocked; `Chill` + custom profiles Pro-gated via `ProGate`).
   - **(c)** Other (please specify).
2. **Branch & Uncommitted Work:** Currently we are on `main` (with uncommitted stats-fix edits in the working tree), while `docs/BRANCHES.md` mentions `master` (`extension-v0`) and `desktop-app`. Should I commit the prior stats fix first before starting Stage 1 on `main` (or switch/create a branch)?
3. **Layout Sync Storage Placement:** Confirm moving `layout` primary storage from `sync:layout` (8 KB limit) to `local:layout` (keeping `sync:layout` read-only for migration/backup and Pro E2E cloud sync via `sync.ts`).
