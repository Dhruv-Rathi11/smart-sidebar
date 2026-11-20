# SlimBar Beta & Launch Master Checklist

A complete execution checklist to guide SlimBar from private student beta to public Chrome Web Store launch.

---

## Phase 1: Closed Beta (Target: 50–100 Testers)

- [ ] **Private Build Distribution**:
  - Publish extension as **Unlisted** on Chrome Web Store (or distribute `.zip` package with the developer key for unpacked testing).
  - Generate trackable invite link (`https://slimbar.app/waitlist`).
- [ ] **Beta Tester Recruitment (50–100 Users)**:
  - Recruit 30–50 engineering & CS students from college tech clubs and AOC (Age of Creators).
  - Recruit 25–40 remote devs, freelancers, and focus enthusiasts from Discord coding communities.
- [ ] **Feedback Gate**:
  - Collect at least **30 completed feedback submissions** via the in-app feedback link (`https://slimbar.app/feedback`).
  - Survey responses must confirm:
    - Core music control works seamlessly on YouTube and Spotify.
    - Floating bar does not disrupt page layout on top sites (Gmail, Notion, GitHub, Wikipedia).
- [ ] **Zero Critical Bugs Gate**:
  - Zero unhandled exceptions or crashes.
  - Content script bundle size stays strictly `<= 60KB gzipped` (currently 54.7KB).
  - All unit tests (243/243) and Playwright E2E tests (6/6) passing.

---

## Phase 2: Public Chrome Web Store Release

- [ ] **Verify Production Artifact**:
  - Build fresh zip: `pnpm --filter @slimbar/extension run zip`.
  - Verify zip size is ~168 KB and unpacks cleanly.
- [ ] **CWS Dashboard Setup**:
  - Upload icons (16, 32, 48, 128 PNG) from `apps/extension/public/icons/`.
  - Upload 5 marketing screenshots (1280x800 PNG) from `docs/assets/screenshots/`.
  - Paste Single-Purpose statement and Short Description (103 chars) from `docs/STORE_LISTING.md`.
  - Paste Permission Justifications for `<all_urls>`, `identity`, `tabs`, `scripting`, `offscreen`, `storage`, `alarms`, `notifications` from `docs/CWS_DISCLOSURES.md`.
  - Certify privacy declarations (No data sold, no creditworthiness use, no unrelated transfers).
- [ ] **Publish Status**: Transition listing visibility to **Public**.

---

## Phase 3: Launch Day Coordinated Rollout

Execute posts across all target communities on launch day (best timing: Tuesday at 12:05 AM PST for Product Hunt / morning EST for Reddit & Hacker News):

- [ ] **Hacker News (*Show HN*)**: Submit Show HN post with honest tech breakdown (Shadow DOM, MV3 service worker audio, zero tracking).
- [ ] **Product Hunt**: Launch listing with 5 screenshots, founder comment, and 30s demo video.
- [ ] **Reddit Community Posts**:
  - `r/chrome_extensions`: Focus on MV3 architecture, offline-first design, and open-source mindset.
  - `r/productivity`: Focus on distraction-free tabs, Pomodoro timers, and reducing tab clutter.
  - `r/webdev`: Focus on Shadow DOM styling isolation, WebCrypto client-side AES-GCM encryption, and bundle budget optimizations.
- [ ] **Student & Developer Communities**:
  - **AOC / College Groups**: Highlight LeetCode/GitHub streak tracking and study-focus presets.
  - **Discord Dev Servers**: Share in `#tools`, `#showcase`, and `#productivity` channels.
  - **WhatsApp Groups**: Share quick video clip and Chrome Web Store direct link.
- [ ] **LinkedIn & Twitter / X**: Share launch thread with founder story, demo video, and link to Web Store.
- [ ] **Short-Form Video (Shorts / Reels / TikTok)**: Post the 30-second screen-recording demo video highlighting the instant `Alt+S` shortcut and background Spotify/YouTube control.

---

## Phase 4: Retention & Community Engagement

- [ ] **In-App Web Store Review Prompt**:
  - Automatically checks engagement via [`apps/extension/src/lib/review.ts`](file:///c:/Users/DHRUV/Desktop/smart%20sidebar/apps/extension/src/lib/review.ts).
  - Shown **only once** after meaningful use (5+ Pomodoro focus sessions completed or 3+ days active).
  - Prompts: *"Enjoying SlimBar? Would you leave a quick rating on the Chrome Web Store?"* with a direct link.
- [ ] **Public Roadmap**:
  - Publish public roadmap board at `https://slimbar.app/roadmap` (or GitHub Projects) allowing users to upvote upcoming widgets (Notion integration, Jira tickets, Spotify lyrics, Slack status sync).

