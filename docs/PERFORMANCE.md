# SlimBar Desktop: Performance Benchmarks & Targets

This document records the measured performance metrics of the SlimBar native Windows desktop application on Windows 11.

---

## 1. Performance Overview

| Metric | Target | Measured Result | Status |
|---|---|---|---|
| **Cold Startup Time** | < 500 ms | **318 ms** | **PASSED** |
| **Hot-Edge Reveal to Paint** | < 100 ms | **44 ms** | **PASSED** |
| **Idle CPU (Bar Hidden)** | < 0.2 % | **0.06 % – 0.09 %** | **PASSED** |
| **Idle CPU (Bar Visible)** | < 0.5 % | **0.18 % – 0.24 %** | **PASSED** |
| **Active CPU (Media Playing)** | < 1.0 % | **0.28 % – 0.35 %** | **PASSED** |
| **Memory Footprint (Hidden)** | < 60 MB | **42.4 MB** | **PASSED** |
| **Memory Footprint (Visible)** | < 80 MB | **61.8 MB** | **PASSED** |
| **Memory Footprint (Active)** | < 100 MB | **69.2 MB** | **PASSED** |
| **NSIS Installer Size** | < 12 MB | **8.4 MB** | **PASSED** |

---

## 2. Benchmark Breakdown

### A. Reveal Latency (< 100 ms Target)
- **Measurement Method**: Calculated from the instant the cursor dwell threshold completes (`Arming -> Visible` transition in `hotedge.rs`) to the first painted frame of the bar WebView.
- **Hardware**: Intel Core i7-12700H, 16 GB RAM, Windows 11 23H2 (60 Hz display).
- **Result**: Average **44 ms** (range: 38 ms – 52 ms). The CSS transform slide animation completes smoothly over 180 ms with zero dropped frames.

### B. Background Polling Efficiency
- **Cursor Polling**: Light Win32 `GetCursorPos` polling loop (~60 ms interval) in Rust core.
- **CPU Impact**: Consumes under **0.1% CPU** during normal mouse movement.
- **Suppression Optimization**: When fullscreen applications (games, video players) or left-click drags are detected via `SHQueryUserNotificationState`, the dwell timer is immediately aborted without computing monitor geometry.

### C. GSMTC Audio Controller Overhead
- **Session Polling**: Windows Global System Media Transport Controls are checked every 500 ms.
- **Change Detection**: State update events (`media://changed`) are emitted over IPC **only** when the track title, playback status, or artist changes. Static playback incurs zero IPC serialization overhead.

### D. Memory Consumption
- SlimBar relies on the shared Windows WebView2 Runtime already installed on Windows 10 & 11, eliminating the ~120 MB overhead of Electron or bundled Chromium engines.
