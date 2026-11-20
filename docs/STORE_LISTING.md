# Chrome Web Store Listing Package

---

## 1. Single-Purpose Statement

> **Single Purpose:**  
> SlimBar provides an ultra-slim, floating sidebar injected on web pages to enable universal background media control across tabs, Pomodoro focus timing, and distraction-free local task management without tab switching.

---

## 2. Short Description (Max 132 characters)

```text
A slim floating sidebar for universal music control across tabs, Pomodoro focus, and tasks on any page.
```
*(Length: 103 characters — well within the 132 character limit)*

---

## 3. Detailed Store Description

```markdown
Meet SlimBar: your minimalist, distraction-free productivity companion for Chrome.

Tired of hunting through dozens of open tabs just to pause Spotify, skip a YouTube track, or check how much time is left on your focus timer? SlimBar docks quietly to the edge of every webpage, giving you instant access to your daily essentials without breaking your flow.

Press Alt+S (or Option+S on Mac) anytime to expand or collapse.

KEY FEATURES:

🎵 Universal Media Hub
• Control audio and video playing in background tabs (YouTube, Spotify, SoundCloud, Netflix, and more).
• Play, pause, skip, scrub, and adjust volume without switching tabs.
• See album art and track titles at a glance.
• One-click jump to the tab producing audio.

⏱️ Pomodoro Focus Timer
• Customizable 25/5 focus intervals with gentle audio chimes.
• Automatic break cycling and desktop notifications.
• Cross-tab timer continuity—continues counting down seamlessly if tabs close.

✅ Local Tasks & Quick Notes
• 100% private, client-side todo list and scratchpad.
• Markdown-friendly scratchpad that saves automatically.
• Zero remote databases—your tasks stay strictly on your machine.

📅 Google Calendar At A Glance (Optional)
• View today's upcoming meetings and schedule right on your active page.
• Read-only, zero cloud storage, direct client-to-Google OAuth.

💻 Developer Widgets (Optional)
• Track your daily GitHub contributions streak.
• Monitor your daily LeetCode problem solved counts.

🔒 PRIVACY-FIRST BY DESIGN:
• Zero tracking, zero telemetry, and zero third-party analytics.
• No page content or keystrokes are ever read, inspected, or transmitted.
• Optional cloud layout sync is end-to-end encrypted with your secret passphrase (PBKDF2 + AES-GCM-256).

Press Alt+S to take control of your workspace today!
```

---

## 4. Permission Justifications (CWS Submission Form)

| Permission | One-Sentence Justification |
| :--- | :--- |
| `<all_urls>` | Required to inject the lightweight floating sidebar overlay into web pages and detect active HTML5 audio/video elements across media streaming sites. |
| `identity` | Required to securely authenticate with Google via OAuth2 to fetch the user's daily Google Calendar schedule strictly on-device without third-party servers. |
| `tabs` | Required to query background tabs playing media, forward play/pause/skip commands to the active media tab, and switch focus to that tab when clicked. |
| `scripting` | Required to register dynamic content scripts for users who choose the "Run only on these sites" privacy mode instead of global injection. |
| `offscreen` | Required under Manifest V3 service worker lifecycle to play an audible audio chime when a Pomodoro focus session finishes. |
| `storage` | Required to save user preferences, custom widget order, offline tasks, and notes locally within Chrome's sandboxed storage. |
| `alarms` | Required to run periodic background timers for Pomodoro completion alerts, calendar refreshes, and license validation. |
| `notifications` | Required to display system notifications when a Pomodoro focus interval or break has ended. |

---

## 5. 30-Second Demo Video Script

**Title:** *SlimBar in 30 Seconds: Never Tab-Switch for Music or Focus Again*  
**Resolution:** 1920x1080 (60 fps)  
**Audio Track:** Lo-fi upbeat ambient beats (gentle, modern, professional)

| Time | Visual Scene | On-Screen Text | Voiceover / Audio Cue |
| :---: | :--- | :--- | :--- |
| **0:00 - 0:05** | User is reading a Notion doc with 30 tabs open. A YouTube music tab is playing somewhere in the background. | *Stop tab hunting.* | "We all have dozens of open tabs. Hunting down that one tab playing music breaks your focus." |
| **0:05 - 0:11** | User presses `Alt + S`. SlimBar slides out smoothly from the right edge. Shows current track with artwork and volume bar. User clicks Pause and Volume. | **Alt + S: Instant Universal Media Hub** | "With SlimBar, press Alt+S anywhere to control music across any tab instantly." *(Click chime)* |
| **0:11 - 0:18** | User hovers over the Pomodoro widget. Clicks Start (25:00). Shows task checklist with "Ship v1" checked off with a clean green check. | **Pomodoro Timer & Local Tasks** | "Stay locked in with a built-in Pomodoro timer, scratchpad notes, and offline tasks." |
| **0:18 - 0:24** | Quick glance at the Calendar widget showing "Design Review in 15m", then GitHub commit streak counter. User presses `Alt + S` again; SlimBar collapses into a tiny 4px rail. | **Calendar & Dev Widgets • Collapsible Rail** | "Check your daily meetings at a glance. When you're done, it collapses into an invisible edge rail." |
| **0:24 - 0:30** | Sleek final branding card showing SlimBar logo, Chrome Web Store badge, and "100% Private • Free Core". | **SlimBar • Add to Chrome • slimbar.app** | "Fast. Minimal. 100% private. Install SlimBar for Chrome today." |

