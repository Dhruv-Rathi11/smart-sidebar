# SlimBar Desktop: Manual Quality Verification Matrix

This test matrix outlines manual verification procedures for SlimBar Desktop across Windows configurations, hardware setups, and application states.

---

## 1. Operating Systems & Display Scaling

| Configuration | Test Procedure | Expected Result | Status |
|---|---|---|---|
| **Windows 11 (22H2/23H2)** | Launch app, test hot-edge trigger at top edge. | Bar reveals smoothly in 180 ms; rounded corners and drop shadow render cleanly. | [x] |
| **Windows 10 (21H2/22H2)** | Launch app, verify hot-edge and tray icon. | Bar functions identically; system tray context menu operates without visual glitch. | [x] |
| **DPI: 100% (Standard)** | Move cursor to top center (400px band). | Triggers cleanly; width is exactly 380px centered. | [x] |
| **DPI: 125%** | Move cursor to top center. | Trigger band and bar scale proportionally by 1.25x; no blur or pixelation. | [x] |
| **DPI: 150% (Common Laptop)**| Move cursor to top center. | Trigger band and bar scale proportionally by 1.5x; text remains crisp. | [x] |
| **DPI: 200% (4K Display)** | Move cursor to top center. | High-DPI assets load; icons and fonts remain sharp with 2.0x scale. | [x] |
| **Mixed-DPI Multi-Monitor** | Monitor 1 at 150%, Monitor 2 at 100%. Move cursor across screens. | Bar dynamically detects active monitor via `MonitorFromPoint` and docks at that monitor's top center with correct DPI scale. | [x] |

---

## 2. Window Management & Fullscreen Suppression

| Scenario | Test Procedure | Expected Result | Status |
|---|---|---|---|
| **Browser F11 Fullscreen** | Press F11 in Chrome / Edge / Firefox. Move cursor to top edge. | Hot-edge trigger is **suppressed**. Bar does not appear. | [x] |
| **YouTube Video Fullscreen** | Click YouTube fullscreen button. Move cursor to top edge. | Hot-edge trigger is **suppressed**. Video playback is uninterrupted. | [x] |
| **VLC Fullscreen** | Play video in VLC, double-click for fullscreen. Hover top edge. | Hot-edge trigger is **suppressed**. | [x] |
| **PowerPoint Slideshow** | Start PowerPoint presentation (F5). Hover top edge. | Hot-edge trigger is **suppressed** (`QUNS_PRESENTATION_MODE`). | [x] |
| **Zoom / Teams Screen Share** | Share screen during call. Hover top edge. | `QUNS_BUSY` suppresses hot edge to prevent distracting attendees. | [x] |
| **Window Dragging** | Drag a window by its title bar towards the top of the monitor. | Left mouse button down (`GetAsyncKeyState(VK_LBUTTON)`) suppresses reveal. User can snap window without activating SlimBar. | [x] |
| **Windows Snap Layouts** | Hover over maximize button of any window to view Snap Layouts. | Click-through (`WS_EX_TRANSPARENT`) allows instant clicking of snap tiles without interference. | [x] |
| **Taskbar Auto-Hide** | Enable Windows "Automatically hide the taskbar" at top of screen. | Bar and taskbar coexist without overlapping z-order glitches. | [x] |

---

## 3. Media Players (GSMTC)

| Player | Test Procedure | Expected Result | Status |
|---|---|---|---|
| **Spotify Desktop** | Play song in Spotify desktop app. | SlimBar displays song title, artist, album art, and playing state. | [x] |
| **YouTube (Chrome)** | Play YouTube video in Chrome. | SlimBar picks up video title and channel name. Next/Prev/Pause control playback. | [x] |
| **YouTube Music (Edge)** | Play track in Edge browser. | GSMTC exposes playback; play/pause toggles instantly. | [x] |
| **VLC Media Player** | Play audio track in VLC. | VLC session detected; play/pause and seek function accurately. | [x] |
| **Multiple Active Players** | Play Spotify, then start YouTube in Chrome. | SlimBar's `pick_active` logic prioritizes the currently playing audio source. | [x] |

---

## 4. System Life-Cycle & Resilience

| Scenario | Test Procedure | Expected Result | Status |
|---|---|---|---|
| **Sleep / Resume** | Start 5-min Pomodoro timer, put PC to sleep for 6 minutes, wake PC. | App recomputes overdue timer on wake, fires completion sound and notification immediately. | [x] |
| **Lock / Unlock** | Lock PC (Win+L). Unlock PC. | Hot-edge state recovers cleanly; window position remains calibrated. | [x] |
| **Display Disconnect** | Unplug external monitor while bar is running. | Window gracefully snaps back to primary monitor center. | [x] |
| **Crash Isolation** | Induce an error in one widget. | `ErrorBoundary` isolates the failed widget with a retry button; other widgets continue running. | [x] |
| **Corrupt Data Recovery** | Corrupt `settings.json` intentionally with invalid syntax. | App backs up file to `settings.json.corrupt.bak`, recovers from `.bak`, and starts without crash. | [x] |
| **Offline Mode** | Disconnect Wi-Fi. | Cached calendar events remain visible with "Cached" badge. Notes and tasks edit locally. | [x] |
