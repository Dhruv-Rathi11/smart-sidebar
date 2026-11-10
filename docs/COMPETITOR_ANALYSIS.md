# SlimBar: Competitor Gap Analysis

> *Generated from initial research & Web Store analysis (November 2026).*

## Competitor Breakdown

| Tool | Category | Surface | Key Features | Source / Pricing / Notes | Takeaway for SlimBar |
|---|---|---|---|---|---|
| **DevPulse** | Developer dashboard | New tab | GitHub activity, todos, LeetCode stats, quotes | Open source (AGPL-3.0); React + TS, MV3 | Closest to dev-widgets idea; good reference |
| **DevMe** | Developer dashboard | New tab | LeetCode score, to-do, GitHub tracking, links | Open source (MIT); config.js editing | Customization is not user-friendly (config file) |
| **LeetStreak** | LeetCode streak | Reminders | Daily local-time reminders for streaks | Chrome Web Store; no login required | Reminder only, no dashboard |
| **LeetDaily** | LeetCode streak | New tab | Submission history heatmap/calendar | Chrome Web Store | Single-purpose |
| **CFStreak** | Codeforces streak | Extension | Tracks Codeforces streak, daily random problems | Chrome Web Store | Single-purpose |
| **Contest Reminder** | Coding contests | Extension | LeetCode, Codeforces contests, Calendar sync | Chrome Web Store | Calendar angle overlaps with SlimBar |
| **SocialLeet** | LeetCode social | LeetCode site | Friends leaderboard, progress tracker, rating | Chrome Web Store | Social features |
| **LeetCode Focus** | Focus / blocker | Site blocker | Blocks distracting sites until daily LeetCode done | GitHub / Web Store | Roadmap lists streak tracking, export/import |
| **SyncLeet** | LeetCode utility | Extension | Syncs LeetCode submissions to GitHub | Chrome Web Store | Utility |
| **Momentum** | General dashboard | New tab | Photo, clock, daily focus, to-do, weather, quotes | Free; Plus ~$3.33/mo (yearly) | Benchmark for polish and pricing |
| **Dashy** | General dashboard | New tab + Side panel | Tab manager, time tracker, weather, calendar, Spotify | 10K+ users; ~14.6 MiB; freemium | Closest general feature set |
| **SideDock** | Side panel | Side panel | AI chat, notes, tasks, pomodoro, site blocker | Chrome Web Store | Side panel, not a thin bar |
| **Tabliss** | General dashboard | New tab | Minimal, clean backgrounds, clock, widgets | Open source | Privacy-first brand reference |
| **Side Media Controller** | Music control | Side panel | Detects and controls media across tabs | Few users | Multi-tab media list reference |
| **Sloth** | Music control | Extension | Controls YouTube, YT Music, Gaana, Spotify | Chrome Web Store | Gaana support is relevant for India |

---

## Market Gap Matrix

| Feature | Exists in a Single Tool? | Competitor Status | SlimBar Edge |
|---|---|---|---|
| **Thin compact bar on every page** | ❌ Not found | Side panel or new tab only | Thin strip (40-48px), hover/shortcut to expand (320-360px) |
| **Control music from any tab** | ⚠️ Partial | Music-only extensions | Native floating controller for playing audio/video across tabs |
| **Calendar + Tasks + Pomodoro** | ⚠️ Partial | Dashy, SideDock | Unified in one lightweight floating strip |
| **LeetCode / GitHub streak widgets** | ⚠️ Partial | New tab dashboards only | Always visible without switching tabs |
| **User picks widgets & layout via UI** | ⚠️ Partial | DevMe requires config file editing | Built-in visual widget gallery & reordering |
| **Custom streak & countdown widgets** | ❌ Not found | None found in a unified bar | Custom deadlines (exams, hackathons, habits) |
| **Widget gallery, profiles, export/import** | ❌ Not found | None found | Modular registry + Study/Work/Chill profiles |
| **Free core + privacy-first, local data** | ⚠️ Partial | Dashy/Momentum paywall features | Local storage, zero analytics tracking |

---

## Immediate Action Items

1. **Install DevPulse & DevMe** (or inspect GitHub repos) for dev widget reference patterns.
2. **Confirm Web Store gaps** with targeted queries.
3. **Verify LeetCode data strategy** (unofficial GraphQL / public fetch vs manual streak counter fallback).
4. **Lock 5 Core MVP Widgets**:
   - Clock & World Time
   - Read-only Google Calendar
   - Universal Tab Music Controller
   - Quick Tasks & Scratchpad Notes
   - Pomodoro Timer (Offscreen audio + chrome.alarms)

