# Launch-Day Copy & Multi-Channel Marketing Toolkit

Tailored, ready-to-publish launch copy for each channel alongside a frame-by-frame 30-second demo video storyboard.

---

## 1. Hacker News (Show HN)

**Title:**
```text
Show HN: SlimBar – A privacy-first, floating browser rail for music, focus, and calendar
```

**Post Body:**
```text
Hey HN,

I built SlimBar (https://slimbar.app) because I was tired of breaking my focus to hunt through 40 open tabs just to pause Spotify, skip a YouTube track, or check how much time was left on my Pomodoro timer.

SlimBar docks as a discreet, lightweight rail on the edge of your browser window. Pressing Alt+S expands it into an unobtrusive control deck with:
1. Universal Media Hub: Controls HTML5 audio/video and background streaming tabs (YouTube, Spotify Web, YouTube Music, SoundCloud) without tab-switching.
2. Pomodoro Focus Timer: Accurate countdowns synced across tabs via background alarms, with gentle audio chimes via MV3 offscreen documents.
3. Offline Tasks & Notes: A markdown scratchpad and checklist stored 100% locally.
4. Read-Only Google Calendar: Shows today's meetings directly on the page via client-side OAuth.
5. Dev Widgets: GitHub contribution streak and LeetCode problem trackers.

Engineering & Privacy Notes:
• True Shadow DOM Isolation: Injected with `all: initial` and high z-index. Host website styles never bleed in, and extension styles never break host page scrolling.
• Strict Bundle Budget: Built with WXT + Preact; the entire content script is 54KB gzipped.
• Zero Tracking / Zero Telemetry: No Google Analytics or third-party SDKs. Anonymous aggregate metrics are strictly opt-in and off by default.
• Zero-Knowledge Cloud Sync (Pro): When cross-device sync is enabled, data is encrypted client-side using PBKDF2 (310k iterations) + AES-GCM-256 before transmission to our Cloudflare Worker API.

Chrome Web Store: https://chromewebstore.google.com/detail/slimbar/...
Website & Source Overview: https://slimbar.app

I'd love your feedback on the UX, performance, and memory footprint!
```

---

## 2. Product Hunt

**Tagline:**
```text
Control music, track Pomodoro, and manage tasks across any tab without context switching.
```

**Maker Comment:**
```markdown
Hey Product Hunt! 👋

How many times a day do you switch tabs just to pause a podcast, skip a YouTube track, or see what meeting is coming up next?

Each tab switch shatters your working flow. That's why we created **SlimBar**: an ultra-slim, distraction-free productivity rail that docks to the edge of every webpage.

Press **Alt + S** (or Option + S on macOS) anytime to:
🎵 Control music playing in background tabs (Spotify, YouTube, SoundCloud)
⏱️ Run Pomodoro focus blocks with gentle completion chimes
✅ Check off local tasks and capture quick scratchpad notes
📅 View today's Google Calendar meetings at a glance
💻 Track your GitHub and LeetCode streaks

🔒 **Our Privacy Guarantee:**
SlimBar operates on a strict privacy-first architecture. It never reads or collects page content, browsing history, or keystrokes. The core extension runs 100% offline with zero tracking.

We're offering an **Early Bird Lifetime Deal for $29** for the first 500 Product Hunt supporters!

Try it on Chrome today and let us know what widgets you'd like to see next! 🚀
```

---

## 3. Reddit Posts

### A. `r/chrome_extensions`
**Title:** `I built SlimBar: A 54KB floating sidebar for background music control, Pomodoro, and calendar (MV3, Shadow DOM, Zero Tracking)`
```text
Hey everyone,

I wanted to share SlimBar, a Manifest V3 extension I built to replace tab-switching for everyday essentials.

Key technical decisions:
1. Shadow DOM Isolation: Complete CSS reset (`all: initial`) ensures it never clashes with complex web apps (tested on Notion, YouTube, Gmail, GitHub).
2. Media Session Interception: Automatically detects background tabs playing media and lets you play/pause/skip and scrub volume from whatever tab you're on.
3. Lightweight: The entire content script bundle is 54KB gzipped (built with WXT + Preact).
4. Privacy: Zero telemetry by default. No external analytics scripts loaded.

Check it out: https://slimbar.app
Would love thoughts from fellow extension developers!
```

### B. `r/productivity`
**Title:** `Stop tab-hunting: I created a minimal floating rail to control music and run Pomodoro without leaving your active page`
```text
If you often find yourself with 30+ tabs open and losing focus hunting for your music player or timer, you might find this useful.

SlimBar is an invisible edge rail that stays out of your way until you press Alt+S. It brings:
- Instant playback controls for background Spotify/YouTube
- Clean 25/5 Pomodoro focus intervals with audio alerts
- Fast scratchpad notes and local task checklists
- Upcoming meetings preview

It's completely free to use and has zero tracking/ads.
Direct link: https://slimbar.app
```

### C. `r/webdev`
**Title:** `Solving CSS bleeding and cross-tab media control in Chrome MV3: Lessons building SlimBar`
```text
Building a universal floating UI in Chrome MV3 comes with tricky challenges:
- Isolating styles on arbitrary websites with hostile CSS resets
- Background audio chimes when service workers can't access AudioContext directly (solved using offscreen documents)
- Client-side end-to-end encryption for settings sync using WebCrypto PBKDF2 + AES-GCM-256
- Keeping the entire injected footprint under 60KB gzipped

I wrote about the architecture and released SlimBar here: https://slimbar.app
Happy to answer any questions about WXT, Preact Shadow DOM integration, or MV3 state management!
```

---

## 4. LinkedIn & Twitter / X

### LinkedIn
```text
Context switching is the biggest hidden productivity killer for developers and knowledge workers.

Research shows it takes over 20 minutes to regain deep focus after an interruption—even a brief tab switch to skip a song or check a timer.

To solve this for myself, I built SlimBar.

It's a minimalist floating rail that docks to the edge of your browser. One shortcut (Alt+S) gives you instant control over:
• Audio playing in background tabs (Spotify, YouTube, etc.)
• Pomodoro focus blocks
• Today's calendar events
• Local task checklists and notes

100% private, zero analytics tracking, and under 55KB.

Check it out on the Chrome Web Store: https://slimbar.app
#productivity #webdevelopment #chromeextension #softwareengineering #focus
```

### Twitter / X Thread
```text
1/7 🚀 Excited to launch SlimBar: The distraction-free floating browser rail for music, focus, and calendar.

Never tab-switch just to pause Spotify or check your timer again.

Press Alt+S. Get things done. 🧵👇

2/7 🎵 Universal Media Hub
Control background music across YouTube, Spotify Web, and SoundCloud from whatever tab you're reading or coding on.

3/7 ⏱️ Pomodoro Focus Timer
Customizable 25/5 intervals with cross-tab background continuity and gentle completion chimes.

4/7 📅 Calendar At A Glance
See your daily schedule in seconds without keeping Google Calendar permanently open.

5/7 🔒 Privacy-First by Design
Zero analytics. Zero tracking. Page contents are NEVER inspected or sent anywhere. Free core operates 100% offline.

6/7 ⚡ Built with WXT + Preact in an isolated Shadow DOM. Injected footprint is just 54KB gzipped.

7/7 Try SlimBar on Chrome today:
👉 https://slimbar.app

RTs appreciated! ❤️
```

---

## 5. AOC (Age of Creators), Discord & WhatsApp Communities

```text
Hey guys! 👋 I just launched **SlimBar**, a Chrome extension made specifically for students and developers.

It sits as an unobtrusive slim bar on the edge of your screen and lets you:
• Control YouTube / Spotify background music without switching tabs
• Track Pomodoro focus blocks while studying
• Keep track of daily LeetCode & GitHub streaks
• Jot down quick scratchpad notes

It's 100% free, private, and super fast (Alt+S to open/close).
Check it out here: https://slimbar.app

Let me know what you think or if you encounter any bugs! 🚀
```

---

## 6. 30-Second Demo Video Storyboard

**Format:** 1920x1080 (16:9) or 1080x1920 (9:16 for Shorts/Reels/TikTok)  
**Pacing:** Fast, rhythmic, satisfying sound effects (clicks, chimes, smooth slides)  
**Total Runtime:** 30 seconds

| Frame | Timestamp | Visual Scene | On-Screen Text Overlay | Audio & SFX |
| :---: | :---: | :--- | :--- | :--- |
| **01** | `0:00 - 0:04` | Screen recording of a developer with 40 tabs open. A tab is playing music, cluttering the screen. Frustrated cursor clicking through tabs. | **Tired of tab hunting?** | Low ambient drone; frantic mouse clicks. |
| **02** | `0:04 - 0:08` | Cursor hovers on Notion doc. Hands press keyboard shortcut `Alt + S`. SlimBar slides out smoothly from the right edge with glowing blue accent. | **Press Alt + S.** | *Whoosh* slide SFX; upbeat lo-fi beat drops. |
| **03** | `0:08 - 0:14` | Zoom in on Media Widget: Shows track artwork, title "M83 - Midnight City", play/pause button. User clicks pause (music stops), then skips track. | **Universal Music Hub**<br>Spotify • YouTube • SoundCloud | Clean satisfying *click* SFX; track pauses and skips. |
| **04** | `0:14 - 0:19` | Cursor clicks Pomodoro "Start" (25:00). Timer counts down smoothly. User checks off a todo item ("Finish API docs") with a green checkmark animation. | **Pomodoro & Local Tasks** | Subtle clock tick; crisp *ding* SFX. |
| **05** | `0:19 - 0:24` | Quick cut showing Calendar widget: "Sprint Review in 15m" and GitHub streak counter (24-day streak). User presses `Alt + S` and the bar vanishes into an invisible 4px edge rail. | **Calendar • GitHub Streak • Collapses on Demand** | Smooth slide-back sound. |
| **06** | `0:24 - 0:30` | Clean minimalist end card: SlimBar glowing logo, Chrome Web Store badge, "100% Private • Free Core". | **SlimBar**<br>Available now on Chrome<br>**slimbar.app** | Upbeat musical resolve. Voiceover: *"Install SlimBar today at slimbar.app."* |

