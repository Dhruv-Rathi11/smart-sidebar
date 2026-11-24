# Contributing to SlimBar

Welcome to **SlimBar**! We are building a lightweight, privacy-first desktop productivity dock for Windows 11 & 10.

---

## 1. Monorepo Organization

This repository is managed with `pnpm` workspaces:

```text
slimbar/
├── apps/
│   ├── desktop/      # Tauri v2 desktop application (Rust + Preact + Vite)
│   ├── extension/    # Chrome MV3 extension (FROZEN at tag: extension-v0)
│   ├── api/          # Cloudflare Worker API (Hono + D1 + KV)
│   └── web/          # Astro documentation & marketing website
├── packages/
│   ├── ui/           # Shared Preact UI components, widgets, and themes
│   └── shared/       # Shared Zod schemas, constants, and Port interfaces
├── docs/             # Technical specifications, ADRs, and release guides
└── .github/          # CI/CD workflows for Desktop and Web
```

---

## 2. Absolute Safety & Git Rules

To maintain absolute repository integrity and order:
1. **No Destructive Commands**: Never run `git reset --hard`, `git clean -fd`, `git checkout -- .`, force pushes, or delete branches/tags. Use `git revert` if you need to undo a change.
2. **Move with History**: Use `git mv` when renaming or relocating files so git commit history is preserved.
3. **Frozen Packages**: `apps/extension` is **frozen**. Only authorized updates are import adjustments wiring it to `packages/ui` and `packages/shared`.
4. **Least Privilege**: Capabilities and file permissions must follow least-privilege principles. Never log titles, URLs, tokens, or PII.

---

## 3. Development Setup

### Prerequisites
- **Node.js**: >= 20.x
- **pnpm**: >= 9.x (`corepack enable pnpm`)
- **Rust**: >= 1.78 with MSVC toolchain (`rustup default stable-x86_64-pc-windows-msvc`)
- **Visual Studio C++ Build Tools**: Required for Rust compilation on Windows.
- **WebView2 Runtime**: Pre-installed on Windows 10 & 11.

### Installation

```powershell
# Clone repository
git clone https://github.com/DHRUV/slimbar.git
cd slimbar

# Install dependencies across all packages
pnpm install
```

### Running Applications

```powershell
# Run Desktop Application in Dev Mode
pnpm --filter @slimbar/desktop tauri dev

# Run Astro Marketing & Docs Website
pnpm --filter @slimbar/web dev

# Run Cloudflare Worker API (Miniflare local D1)
pnpm --filter @slimbar/api dev
```

---

## 4. Quality Gates & Testing Standards

All pull requests must pass the complete quality gate suite before merging:

```powershell
# 1. Typecheck all packages
pnpm -r typecheck

# 2. Lint entire codebase
pnpm lint

# 3. Run unit tests across packages
pnpm test

# 4. Run Desktop E2E tests
pnpm --filter @slimbar/desktop test:e2e

# 5. Run Rust tests (Hot-edge, pick_active, scheduler, PKCE)
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
```

---

## 5. Security & Privacy Guarantees

When contributing code:
- **Never log PII**: Song titles, artist names, URLs, calendar event summaries, and token strings must NEVER be printed to `console.log` or file logs.
- **Credential Storage**: Authentication tokens must be persisted exclusively via `SecretsPort` (Windows Credential Locker), never in JSON files.
- **Zero Screen Capture**: Do not introduce APIs that take screenshots or inspect windows outside SlimBar.
