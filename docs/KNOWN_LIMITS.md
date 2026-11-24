# SlimBar Desktop: Known Limitations & System Behaviors

This document lists known operating-system constraints and architectural boundaries of SlimBar on Windows 10 and 11.

---

### 1. Audio & Media Controls (Windows GSMTC)
- **System Volume vs Per-App Volume**: On Windows, media volume commands adjust the system master volume or the active audio endpoint. Windows does not expose an unprivileged API for per-application audio sliders without invasive process hook injection.
- **Single Active Session per Browser**: Web browsers (Google Chrome, Microsoft Edge, Mozilla Firefox) report only one media session at a time to Windows Global System Media Transport Controls (GSMTC). If you have multiple media tabs open simultaneously, the browser arbitrates which tab holds the OS media session.

---

### 2. Fullscreen & Games Suppression
- **Exclusive Fullscreen Direct3D Games**: Certain exclusive-fullscreen games take complete ownership of the graphics swapchain. SlimBar respects `SHQueryUserNotificationState` (`QUNS_RUNNING_D3D_FULL_SCREEN`) and suppresses all hot-edge activation to guarantee zero frame rate interruption or focus stealing.
- **PowerPoint & Presentation Mode**: Presentation mode (`QUNS_PRESENTATION_MODE`) and screen-sharing sessions automatically pause the hot edge to prevent accidental reveals during meetings.

---

### 3. Display Geometry & Multi-Monitor
- **Dynamic Monitor Tracking**: In multi-monitor configurations, SlimBar detects which monitor contains the cursor using `MonitorFromPoint` and calculates docking coordinates based on that specific monitor's work area and DPI scale factor.
- **Top-Mounted Windows Taskbar**: If the Windows Taskbar is positioned at the top of the screen (on Windows 10), SlimBar docks immediately below or respects the monitor work area.

---

### 4. Background Timers & Sleep States
- **PC Sleep & Hibernate**: Windows pauses all CPU execution and threads during system sleep. SlimBar persists scheduled alarm timestamps to disk (`scheduler.json`). Upon wake, it evaluates elapsed time and triggers overdue Pomodoro completions immediately with audio and toast notifications.
