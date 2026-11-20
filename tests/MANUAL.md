# SlimBar Manual QA Testing Matrix & Verification Protocol

This document outlines manual quality assurance verification steps for **SlimBar** across browsers, core target websites, layout variations, and critical edge cases.

---

## 1. Browser & Platform Matrix

| Environment | Supported Versions | Notes |
| :--- | :--- | :--- |
| **Google Chrome** | Latest 2 versions (MV3) | Primary target. Test with clean profile + with extensions. |
| **Microsoft Edge** | Latest 2 versions (Chromium MV3) | Verify shadow DOM injection, hotkeys (`Alt+S`), and media integration. |
| **Display Modes** | Light Mode, Dark Mode, High Contrast | Ensure CSS variables adapt seamlessly without transparent text. |
| **Screen Resolutions** | 1366x768, 1920x1080, 2560x1440, Ultrawide | Verify sidebar vertical pinning and max-height scrolling. |

---

## 2. Target Site Compatibility Matrix

Test the sidebar across the top 6 representative websites:

| Site | Test Focus | Expected Behavior |
| :--- | :--- | :--- |
| **YouTube** (`youtube.com`) | Media playback, full screen video, right-side chat | In theater/normal mode, bar floats cleanly. In fullscreen video mode (`F`), bar automatically stays hidden or respects `z-index`. Media player widget tracks YouTube title/channel and pause/play works. |
| **Gmail** (`mail.google.com`) | Complex fixed positioning, modal compose window | SlimBar does not obstruct "Compose" window or scrollable inbox lists. Hotkeys trigger cleanly. |
| **Notion** (`notion.so`) | Heavy client-side React app, rich text editing, side panels | SlimBar Shadow DOM styling remains completely isolated; Notion custom keyboard shortcuts do not conflict with `Alt+S`. |
| **GitHub** (`github.com`) | Markdown, dark/light themes, PR reviews | SlimBar automatically matches system or user-selected theme. GitHub streak widget connects smoothly upon opt-in. |
| **Wikipedia** (`wikipedia.org`) | Plain static HTML/CSS, sticky headers, reading experience | No horizontal scrollbars introduced; page body content remains interactive. |
| **News Site** (e.g. *The Verge* or *CNN*) | Sticky video players, banner ads, high DOM mutation rate | SlimBar remains stable; DOM mutation observers do not degrade CPU or cause lag. |

---

## 3. UI/UX Verification Checklist

- [ ] **Mount Performance**: First paint within 100ms (checked via console perf logger: `Mount to first paint: <100ms`).
- [ ] **Expand / Collapse**: Clicking the chevron toggle or pressing `Alt+S` smoothly expands from compact rail to full view.
- [ ] **Edge Docking & Dragging**: Can drag pill or dock to right/left edge based on settings.
- [ ] **Per-Site Disable**: Clicking "Disable on this site" unmounts the sidebar instantly; re-enabling in extension popup restores it without reload.
- [ ] **Local Data Persistence**: Notes and Tasks persist across tab reloads and browser restarts without data loss.

---

## 4. Edge Cases & Resiliency

### 4.1 Multi-Tab Music Playback
1. Open Spotify Web Player in Tab A and start playing music.
2. Open YouTube in Tab B and start a video.
3. **Expected Result**: SlimBar media hub reflects the active tab producing sound; pausing from SlimBar controls the active session without phantom controls.

### 4.2 Tab Suspend & Memory Saver
1. Leave SlimBar open on an inactive tab until Chrome discards/suspends the tab.
2. Switch back to the suspended tab.
3. **Expected Result**: SlimBar recovers state from `chrome.storage.local` without throwing errors or unmounting.

### 4.3 Pomodoro Timer Across Tab Closes & Restarts
1. Start a 25-minute Pomodoro timer in Tab A.
2. Close Tab A and open a completely new Tab B on a different domain.
3. **Expected Result**: Timer continues counting down accurately via the background service worker alarm; notifications fire when complete.

### 4.4 Offline Mode
1. Disconnect network or enable Chrome DevTools "Offline" throttling.
2. Test Notes, Tasks, Pomodoro, and LeetCode widget.
3. **Expected Result**:
   - Notes, Tasks, and Pomodoro function with 0 network dependencies.
   - LeetCode manual mode functions smoothly without errors.
   - GitHub widget displays the cached 1h streak data with offline indication.

### 4.5 Expired Calendar OAuth Token
1. Revoke the Google OAuth token in Google Account security settings.
2. Open SlimBar Calendar widget.
3. **Expected Result**: Calendar widget shows "Sign in required" button instead of crashing; clicking button initiates a fresh token request via `chrome.identity`.

### 4.6 Widget Crash Isolation (Error Boundaries)
1. Simulate a corrupted widget payload or runtime error inside an individual widget.
2. **Expected Result**: The affected widget renders a graceful "Widget temporarily unavailable" fallback card; the rest of SlimBar and neighboring widgets continue running unaffected.

