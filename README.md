# SlimBar

> A free-core, privacy-first smart sidebar Chrome (Manifest V3) extension designed for students and developers.

[![API Status](https://img.shields.io/badge/API_Health-Operational-emerald?style=flat-square)](https://api.slimbar.app/health)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Bundle Size](https://img.shields.io/badge/Content_Script-54.7KB_gzipped-blueviolet?style=flat-square)](scripts/check-bundle-size.js)

SlimBar lives as an unobtrusive, always-accessible 44px slim bar injected into every webpage within an isolated Shadow DOM. On hover or via `Alt+S`, it expands into a sleek 320–360px control dock allowing users to control media across any tab, track calendar events, manage quick tasks, run a Pomodoro timer, and monitor LeetCode & GitHub streaks without context switching.

---

## Operational Status & Monitoring

- **API Health Check**: `https://api.slimbar.app/health` returns `{"ok":true}`.
- **Live Worker Logs**: Monitor real-time API logs using `pnpm --filter @slimbar/api exec wrangler tail` or via the Cloudflare Dashboard under **Workers & Pages > slimbar-api > Logs**.
- **Alerting**: Cloudflare notification alerts trigger when the 5xx HTTP error rate exceeds 1% over a 5-minute rolling window.
- **Runbooks**: See [Music Adapter Breakage Runbook](docs/RUNBOOK_MUSIC_ADAPTER.md) for emergency triaging when streaming platforms (YouTube/Spotify) change DOM structures.

---

## Key Principles & Hard Architectural Constraints

1. **Manifest V3 Non-Persistent Service Worker**: All background state is synchronized through `chrome.storage` and `chrome.alarms` + saved timestamps. Never relies on long-running in-memory timers.
2. **True Shadow DOM Isolation**: Injected with `all: initial` and `z-index: 2147483647`. Host webpage styles never leak in, and extension styles never disrupt host page layout.
3. **Cross-Tab Media Control**: Intercepts active `<audio>` / `<video>` tags and the `navigator.mediaSession` metadata bridge. Controls YouTube, Spotify Web, YouTube Music, and generic HTML5 media.
4. **Privacy-First**: Zero tracking. Page contents are never read or transmitted. The free tier operates 100% offline. Pro cloud sync stores only client-side AES-GCM encrypted blobs that the backend cannot read.
5. **Fail-Safe Widgets**: Each widget is isolated in a Preact Error Boundary so one widget failure never crashes the bar.

---

## Monorepo Architecture

```
slimbar/
├── packages/
│   └── shared/          # @slimbar/shared: Types, Zod schemas, constants
├── apps/
│   ├── extension/       # Chrome Extension (WXT + Preact + Shadow DOM)
│   ├── api/             # Cloudflare Worker API (Hono + D1 + KV + Resend)
│   └── web/             # Astro static landing & documentation site
├── docs/                # Architecture specifications & competitor research
├── .github/workflows/   # CI/CD pipelines
└── pnpm-workspace.yaml  # Workspace configuration
```

---

## Quickstart

### Prerequisites
- Node.js >= 20
- pnpm >= 9 (`corepack enable pnpm`)

### Installation & Development

```bash
# Install all dependencies across workspace
pnpm install

# Run Extension in developer mode (with HMR)
pnpm dev:extension

# Run Cloudflare Worker API locally with Miniflare & local D1
pnpm dev:api

# Run Astro static web documentation / landing site
pnpm dev:web
```

### Loading Extension in Chrome
1. Navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in upper right).
3. Click **Load unpacked** and select `apps/extension/.output/chrome-mv3`.
4. Open any webpage and press `Alt+S` or hover near the screen edge.

---

## Verification & Testing

```bash
# Run type checks across all workspaces
pnpm typecheck

# Run unit tests across all packages
pnpm test

# Build production artifacts
pnpm build
```

---

## Waitlist Approval Workflow CLI

Manage waitlist approvals, exports, and email invitations with the `waitlist.ts` CLI (backed by Cloudflare D1 and Resend).

### Commands (Local by default, pass `--remote` for production)

```bash
# List all or filtered waitlist entries in a formatted table
pnpm wl:list
pnpm wl:list pending
pnpm wl:list approved

# Approve one or more specific emails
pnpm wl:approve student@college.edu developer@work.com

# Approve the first N pending waitlist signups
pnpm wl:approve --first 10

# Reject an entry
pnpm wl:reject spammer@example.com

# Export all approved emails to waitlist.csv (for Google Cloud Test Users)
pnpm wl:export

# Send beta invite emails with download link and instructions (via Resend)
pnpm wl:invite
```

> **Safety Notice:** Passing `--remote` operates against the live production database and requires typing `YES` interactively before applying any mutations.

---

## License
MIT (Core Extension & Shared Packages)

