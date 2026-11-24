# SlimBar Desktop Release & Code Signing Guide

This guide details the end-to-end procedure for packaging, verifying, signing, and distributing official production releases of **SlimBar Desktop** for Windows 10 & 11.

---

## 1. Release Architecture & Artifacts

SlimBar desktop builds are packaged via Tauri v2 into:
- **NSIS Per-User Installer**: `SlimBar_<version>_x64-setup.exe` (~8.4 MB)
  - Target directory: `%LOCALAPPDATA%\Programs\SlimBar`
  - Requires **zero admin rights / UAC elevation**.
  - Automatically manages autostart registry entries under `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`.
  - Self-registers an uninstaller in Windows "Installed apps" that cleanly wipes binaries and autostart entries.
- **Ed25519 Signature**: `SlimBar_<version>_x64-setup.exe.sig`
- **Updater Feed**: `latest.json` hosted on GitHub Releases.
- **Checksum Verification**: `SHA256SUMS.txt`

---

## 2. Pre-Release Verification Protocol

Execute the complete quality gate suite prior to cutting a release tag:

```powershell
# 1. Typecheck all workspace packages (ui, shared, desktop, extension, web, api)
pnpm -r typecheck

# 2. Workspace linting
pnpm lint

# 3. Complete unit test suite (158+ tests)
pnpm test

# 4. Desktop E2E flows
pnpm --filter @slimbar/desktop test:e2e

# 5. Rust unit tests (Hot-edge, pick_active, scheduler, PKCE)
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml

# 6. Security dependency audit
pnpm audit --prod --audit-level=high
cargo audit --manifest-path apps/desktop/src-tauri/Cargo.toml
```

---

## 3. Version Bump Procedure

When cutting a new release (e.g., from `0.1.0` to `0.2.0`):

1. **Update package manifests**:
   - `apps/desktop/package.json`: `"version": "0.2.0"`
   - `apps/desktop/src-tauri/tauri.conf.json`: `"version": "0.2.0"`
   - `apps/desktop/src-tauri/Cargo.toml`: `version = "0.2.0"`
2. **Update `CHANGELOG.md`**:
   - Document new widgets, performance optimizations, and bugfixes under `[0.2.0] - YYYY-MM-DD`.
3. **Commit changes**:
   ```powershell
   git add apps/desktop/package.json apps/desktop/src-tauri/tauri.conf.json apps/desktop/src-tauri/Cargo.toml CHANGELOG.md
   git commit -m "chore(release): bump version to 0.2.0"
   ```

---

## 4. Tagging & Automated GitHub Release

SlimBar utilizes GitHub Actions (`.github/workflows/desktop.yml`) to automatically compile, sign, checksum, and publish production binaries when a release tag is pushed.

```powershell
# 1. Create annotated git tag
git tag -a v0.2.0 -m "Release v0.2.0"

# 2. Push tag to origin
git push origin v0.2.0
```

The CI runner will:
1. Spin up a clean `windows-latest` VM with MSVC toolchain and Node 22.
2. Compile optimized production release with `pnpm --filter @slimbar/desktop tauri build`.
3. Sign the executable with the Ed25519 private key from repository secret `TAURI_SIGNING_PRIVATE_KEY`.
4. Generate `SHA256SUMS.txt`.
5. Upload the installer, `.sig`, `latest.json`, and checksums to the GitHub Release.

---

## 5. Code Signing & Windows SmartScreen

### 5.1 Why Unsigned Apps Trigger SmartScreen
When a Windows user downloads an unsigned `.exe` from the web, Microsoft Defender SmartScreen displays:
> **"Windows protected your PC: Microsoft Defender SmartScreen prevented an unrecognized app from starting."**

This is an automated heuristic for unknown executables without established reputation.

### 5.2 User Guidance for Unsigned Community Builds
Provide clear, transparent instructions in docs and the download page:
1. Click **"More info"** on the SmartScreen dialog.
2. Click **"Run anyway"**.
3. SlimBar is open source—users can inspect the source code, build locally with `pnpm --filter @slimbar/desktop tauri build`, and verify the SHA-256 hash.

### 5.3 Establishing Production Code Signing

| Option | Cost | Hardware Token? | SmartScreen Reputation | Setup Complexity |
|---|---|---|---|---|
| **Azure Trusted Signing** *(Recommended)* | ~$9.99/mo base + $1.49/cert | **No** (Cloud HSM via Microsoft Entra) | **Instant / Fast** (Directly integrated into Windows trust root) | Moderate (Requires business identity verification in Azure) |
| **Traditional EV Code Signing** | $400 - $650 / year | **Yes** (FIPS physical USB token e.g. YubiKey) | **Instant** | High (Requires physical dongle plugged into CI runner or remote key agent) |
| **Traditional OV Code Signing** | $200 - $350 / year | **Yes** | Built gradually over hundreds of downloads | High |

#### Setting Up Azure Trusted Signing:
1. Register an organization account in **Microsoft Entra ID**.
2. Create an **Azure Trusted Signing** resource in the Azure Portal.
3. Complete Identity Validation (Dun & Bradstreet DUNS or government registration).
4. Integrate into CI using the `azure/trusted-signing-action` GitHub action to sign `SlimBar_<version>_x64-setup.exe` before publishing.

---

## 6. Tauri Updater & `latest.json` Feed

The in-app updater automatically polls the release endpoint defined in `tauri.conf.json`:
`https://github.com/DHRUV/slimbar/releases/latest/download/latest.json`

### Structure of `latest.json`:
```json
{
  "version": "0.2.0",
  "notes": "Added multi-monitor support, Google Calendar integration, and memory optimizations.",
  "pub_date": "2026-11-24T20:00:00Z",
  "platforms": {
    "windows-x86_64": {
      "signature": "<base64-ed25519-signature-from-.sig>",
      "url": "https://github.com/DHRUV/slimbar/releases/download/v0.2.0/SlimBar_0.2.0_x64-setup.exe"
    }
  }
}
```

The app verifies the payload signature against the embedded `pubkey` in `tauri.conf.json` before prompting the user to install the update.

---

## 7. Clean VM Verification Checklist

Before announcing a release publicly, verify the generated NSIS installer on a fresh machine (or Windows Sandbox):

1. **Launch Windows Sandbox**: Run `WindowsSandbox.exe`.
2. **Transfer Installer**: Copy `SlimBar_<version>_x64-setup.exe` into the sandbox.
3. **Run Installer**:
   - Verify setup runs without requesting Administrator privileges.
   - Verify progress dialog completes in < 5 seconds.
4. **App Launch & Verification**:
   - App launches minimized / hidden by default.
   - Move cursor to top screen edge (within 400px center trigger band): bar reveals smoothly within 180 ms.
   - Test Spotify / browser media playback: track metadata displays accurately.
   - Add a test task and note in the bar.
   - Right-click system tray icon > click **"Settings"**: 15-section preferences window opens.
5. **Autostart & Uninstall Test**:
   - Check registry: `Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -Name "SlimBar"`.
   - Open Windows **Settings > Apps > Installed apps**, select **SlimBar**, click **Uninstall**.
   - Verify executable and `%LOCALAPPDATA%\Programs\SlimBar` folder are deleted.

---

## 8. Rollback Procedure

If a critical zero-day regression is identified post-release:
1. **GitHub Release**: Edit the release in GitHub, uncheck "Latest Release", and mark as "Draft" or delete the asset to stop new downloads.
2. **Updater Block**: Update `latest.json` on the release server to point back to the previous stable version (`0.1.0`), or increment the patch number immediately (`0.2.1`) containing the revert commit.
3. **Notification**: Post an advisory to beta testers on Discord/GitHub Discussions with instructions.
