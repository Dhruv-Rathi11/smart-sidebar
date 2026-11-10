# SlimBar: Master Project Specification (v2.0)

**Project**: SlimBar (working name)  
**Type**: Browser Extension (Chrome MV3 first, then Edge/Firefox)  
**Owner**: Dhruv  
**Community**: Attack on Code (AOC)  
**Version**: 2.0 (Master Spec) — November 2026  
**Status**: Planning & Architecture Complete -> Prototyping

---

## 1. Executive Summary

SlimBar is an unobtrusive, always-accessible browser bar appearing on any webpage as an overlay. It consolidates music control, calendar, clock, tasks, Pomodoro, and developer widgets (LeetCode / GitHub streak). 

### Key Principles
- **Speed First**: Bar opens in < 100 ms without degrading webpage performance.
- **Minimal Core**: 5 polished core widgets out of the box.
- **Privacy-First**: Zero telemetry/user data tracking; storage kept local.
- **Keyboard-Friendly**: Shortcuts for all major actions (e.g. `Alt+S` toggle).
- **Page Non-Destructive**: Shadow DOM isolation so webpage styles and extension styles never clash.

---

## 2. Core Architecture & UX

### 2.1 UI Surfaces
- **Primary**: Content script overlay mounted in an isolated **Shadow DOM** (`z-index: 2147483647`).
  - **Collapsed State**: 40–48px slim strip displaying time and active status icons.
  - **Expanded State**: 320–360px side card stacking active widgets vertically.
  - **Trigger**: Mouse hover edge trigger or global shortcut (`Alt+S`).
- **Fallback**: Chrome Side Panel API (`chrome.sidePanel`) for restricted pages (`chrome://`, Chrome Web Store).

### 2.2 Core MVP Widgets (v1)
1. **Clock & Timezones**: Local time in bar; 2–3 configured world cities in expanded view.
2. **Google Calendar (Read-only)**: Current day's agenda, countdown to next event, one-click open in GCal.
3. **Cross-Tab Music Control**:
   - Detect active `<audio>` / `<video>` tags across tabs.
   - Read `navigator.mediaSession.metadata` via injected MAIN-world helper.
   - Site adapters for YouTube, YouTube Music, and Spotify Web.
   - Background service worker tracks global active player state.
4. **Tasks & Notes**: Quick one-line checklist (add, mark done, delete) + auto-saving scratchpad.
5. **Pomodoro Timer**: 25/5 defaults, custom intervals, persistent state via `chrome.alarms` + timestamps, sound playback via Offscreen Document API.

### 2.3 Customization & Dev Widgets
- **Widget Registry**: Pluggable architecture where each widget defines metadata, schema, render sizes (`icon`, `compact`, `expanded`), and refresh logic.
- **Profiles**: Switchable layouts (e.g., *Study*, *Work*, *Chill*).
- **Developer Widgets (Opt-in / v1.5)**:
  - LeetCode streak & problem counters (public API / GraphQL fallback / manual).
  - GitHub contribution streaks.
  - Hackathon & exam countdown timers.

---

## 3. Tech Stack

| Layer | Selection | Reason |
|---|---|---|
| **Language** | TypeScript | Strong typing, Chrome MV3 API types |
| **UI Framework** | Preact / React | Lightweight bundle footprint for content script injection |
| **Styling** | Tailwind CSS / CSS Modules | Scoped directly into the Shadow Root |
| **Build System** | Vite + WXT or CRXJS | Fast HMR, optimized MV3 manifest compilation |
| **State Management** | Zustand + `chrome.storage` | Reactive state synced across tabs & background worker |
| **Background / Alarms** | Manifest V3 Service Worker + Offscreen API | Non-persistent lifecycle compliance |
| **Testing** | Vitest (unit), Playwright (E2E extension tests) | Automated UI & extension testing |

---

## 4. Storage Data Model (`chrome.storage`)

```typescript
// chrome.storage.sync (Global settings, <= 100KB)
interface SettingsSync {
  theme: 'dark' | 'light' | 'system';
  position: 'right' | 'left' | 'top';
  shortcuts: Record<string, string>;
  timezones: string[];
}

interface LayoutSync {
  activeProfile: string;
  profiles: Record<string, {
    order: string[];
    sizes: Record<string, 'icon' | 'compact' | 'expanded'>;
  }>;
}

// chrome.storage.local (Rich data & caches)
interface LocalStorageData {
  tasks: Array<{ id: string; text: string; done: boolean; createdAt: number }>;
  notes: string;
  pomodoro: {
    mode: 'work' | 'shortBreak' | 'longBreak';
    startedAt: number | null;
    durationMs: number;
    isRunning: boolean;
    completedToday: number;
  };
  calendarCache: {
    fetchedAt: number;
    events: Array<{ id: string; title: string; start: string; end: string; link?: string }>;
  };
  devStats: {
    leetcodeUsername?: string;
    githubUsername?: string;
    lastFetched?: number;
    stats?: Record<string, any>;
  };
}
```

---

## 5. Development Roadmap (12 Weeks)

- **Week 1 (Design & Setup)**: Repo setup, manifest, Shadow DOM host shell, wireframes.
- **Week 2 (Prototype Spike)**: Music control prototype (YouTube / Spotify Web media detection + background coordinator).
- **Weeks 3–4 (Core Shell)**: Expand/collapse animation, settings page, theme engine, storage bindings.
- **Weeks 5–6 (Core Widgets)**: Tasks, notes, Pomodoro (`chrome.alarms` + Offscreen sound).
- **Week 7 (Calendar)**: OAuth2 via `chrome.identity`, calendar agenda rendering & offline caching.
- **Week 8 (Customization Engine)**: Widget gallery, toggle/reorder, per-widget settings.
- **Week 9 (Dev Widgets & AOC Beta)**: LeetCode & GitHub widgets, private beta deployment (50–100 users).
- **Weeks 10–12 (Polish & Launch)**: Bug fixes, Chrome Web Store listing, public release.

