# SlimBar

> A free-core, privacy-first smart sidebar Chrome (Manifest V3) extension designed for students and developers.

SlimBar lives as an unobtrusive, always-accessible 44px slim bar injected into every webpage within an isolated Shadow DOM. On hover or via `Alt+S`, it expands into a sleek 320–360px control dock allowing users to control media across any tab, track calendar events, manage quick tasks, run a Pomodoro timer, and monitor LeetCode & GitHub streaks without context switching.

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

## License
MIT (Core Extension & Shared Packages)

