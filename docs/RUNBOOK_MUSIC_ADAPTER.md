# Runbook: Music Adapter Breakage & Hotfix Protocol

## 1. Incident Overview

Streaming websites (YouTube, YouTube Music, Spotify Web Player, Soundcloud) frequently roll out A/B tests or overhaul their web player DOM class names, buttons, and accessibility attributes. When this happens, SlimBar's site-specific adapter may fail to read track metadata or dispatch play/pause/skip actions.

---

## 2. Target Adapter Files

| Platform | Primary Adapter File | Fallback Mechanism |
| :--- | :--- | :--- |
| **YouTube** (`youtube.com`) | [`apps/extension/src/adapters/youtube.ts`](file:///c:/Users/DHRUV/Desktop/smart%20sidebar/apps/extension/src/adapters/youtube.ts) | HTML5 `<video>` element inspection + `navigator.mediaSession` |
| **Spotify** (`open.spotify.com`) | [`apps/extension/src/adapters/spotify.ts`](file:///c:/Users/DHRUV/Desktop/smart%20sidebar/apps/extension/src/adapters/spotify.ts) | HTML5 `<audio>` element inspection |
| **YouTube Music** (`music.youtube.com`) | [`apps/extension/src/adapters/ytmusic.ts`](file:///c:/Users/DHRUV/Desktop/smart%20sidebar/apps/extension/src/adapters/ytmusic.ts) | YouTube base adapter |
| **Selector Click Helper** | [`apps/extension/src/adapters/clickFirst.ts`](file:///c:/Users/DHRUV/Desktop/smart%20sidebar/apps/extension/src/adapters/clickFirst.ts) | Direct `element.click()` dispatch |
| **Adapter Registry** | [`apps/extension/src/adapters/index.ts`](file:///c:/Users/DHRUV/Desktop/smart%20sidebar/apps/extension/src/adapters/index.ts) | Generic HTML5 `<audio>/<video>` adapter |

---

## 3. Triage & Reproduction Steps

1. **Open the Affected Streaming Site**:
   - Navigate to the platform in Chrome (e.g. `https://open.spotify.com`).
   - Start playback of any track.
2. **Inspect the Console**:
   - Press `F12` to open Chrome DevTools.
   - Look for `[SlimBar]` logs in the Console tab.
3. **Inspect the DOM Controls**:
   - Inspect the Play/Pause, Next Track, and Previous Track buttons on the page.
   - Check if selectors or ARIA labels changed:
     - Example Spotify play button: `button[data-testid="control-button-playpause"]`
     - Example YouTube play button: `.ytp-play-button`
     - Example Track title selector: `[data-testid="context-item-info-title"]`
4. **Update the Selectors**:
   - Open the corresponding adapter file in `apps/extension/src/adapters/`.
   - Update `clickFirst(...)` selector arrays to include the new DOM selectors while preserving legacy selectors for backward compatibility.

---

## 4. Verification & Testing

1. **Run Unit Tests**:
   ```powershell
   pnpm --filter @slimbar/extension test tests/adapters.test.ts
   ```
2. **Run All Extension Tests**:
   ```powershell
   pnpm test
   ```
3. **Verify Bundle Budget**:
   ```powershell
   node scripts/check-bundle-size.js
   ```
   *Content script must remain <= 60KB gzipped.*

4. **Live Verification in Chrome**:
   - Run `pnpm dev:ext`.
   - Test Play, Pause, Next, and Volume scrub on the live streaming site.

---

## 5. Emergency Hotfix Release Protocol

1. **Bump Extension Patch Version**:
   - In `apps/extension/package.json`, increment version:
     `"version": "1.0.1"`
   - In `apps/extension/wxt.config.ts`, verify `version: "1.0.1"`.
2. **Build and Zip the Package**:
   ```powershell
   pnpm --filter @slimbar/extension run zip
   ```
   *Artifact generated at `apps/extension/.output/slimbarextension-1.0.1-chrome.zip`.*
3. **Submit to Chrome Web Store Dashboard**:
   - Navigate to [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
   - Select **SlimBar** > **Package** > **Upload new package**.
   - Select the new `.zip` package.
   - In "Justification for expedited review / change notes":
     `"Emergency hotfix: updated DOM selectors for media playback control compatibility on streaming sites."`
   - Submit for review (expedited hotfix reviews typically approve within 12–24 hours).

