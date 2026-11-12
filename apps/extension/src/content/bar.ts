import { MediaCmd, MediaState, Msg } from '@slimbar/shared';

// Vanilla TS Bar & Dock implementation for SlimBar
let barElement: HTMLElement | null = null;
let dockElement: HTMLElement | null = null;
let isVisible = true;
let isDockOpen = false;
let activeMedia: MediaState | null = null;
let volumeDebounceTimer: ReturnType<typeof setTimeout> | null = null;

export function toggleBar(): void {
  if (!barElement) return;
  isVisible = !isVisible;
  if (isVisible) {
    barElement.classList.remove('hidden');
  } else {
    barElement.classList.add('hidden');
    if (dockElement) {
      dockElement.classList.add('collapsed');
      isDockOpen = false;
    }
  }
}

export function toggleDock(force?: boolean): void {
  if (!dockElement) return;
  isDockOpen = force !== undefined ? force : !isDockOpen;
  if (isDockOpen) {
    dockElement.classList.remove('collapsed');
  } else {
    dockElement.classList.add('collapsed');
  }
}

export function getActiveMedia(): MediaState | null {
  return activeMedia;
}

export function setActiveMedia(media: MediaState | null): void {
  activeMedia = media;
}

function sendMediaCommand(cmd: MediaCmd, value?: number): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
  try {
    const tabId = activeMedia?.tabId ?? 0;
    const msg: Msg = {
      type: 'MEDIA_COMMAND',
      tabId,
      cmd,
      value,
    };
    chrome.runtime.sendMessage(msg);
  } catch (err) {
    console.error('[SlimBar] Failed to send media command:', err);
  }
}

function focusMediaTab(): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
  try {
    const tabId = activeMedia?.tabId ?? 0;
    if (tabId) {
      const msg: Msg = {
        type: 'FOCUS_TAB',
        tabId,
      };
      chrome.runtime.sendMessage(msg);
    }
  } catch (err) {
    console.error('[SlimBar] Failed to focus media tab:', err);
  }
}

export function mountBar(
  container: HTMLElement,
  shadow: ShadowRoot,
  _host: HTMLElement
): void {
  // 1. Inject isolated styles
  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
      display: block;
      position: fixed;
      top: 0;
      right: 0;
      width: 44px;
      height: 100vh;
      z-index: 2147483647;
      pointer-events: none;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      box-sizing: border-box;

      /* Dark Theme (Default) */
      --bg: rgba(18, 22, 32, 0.96);
      --surface: #1e293b;
      --surface-subtle: #172033;
      --fg: #f8fafc;
      --fg-muted: #94a3b8;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --accent-contrast: #ffffff;
      --radius: 8px;
      --border: rgba(51, 65, 85, 0.7);
    }

    @media (prefers-color-scheme: light) {
      :host {
        --bg: rgba(255, 255, 255, 0.96);
        --surface: #f1f5f9;
        --surface-subtle: #e2e8f0;
        --fg: #0f172a;
        --fg-muted: #64748b;
        --border: rgba(226, 232, 240, 0.9);
      }
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: inherit;
    }

    button:focus-visible, input:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .slimbar-strip {
      pointer-events: auto;
      position: absolute;
      top: 0;
      right: 0;
      width: 44px;
      height: 100vh;
      background: var(--bg);
      color: var(--fg);
      border-left: 1px solid var(--border);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 16px 0;
      transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease;
      user-select: none;
      box-shadow: -2px 0 16px rgba(0, 0, 0, 0.15);
      z-index: 10;
    }

    .slimbar-strip.hidden {
      transform: translateX(44px);
      opacity: 0;
      pointer-events: none;
    }

    .slimbar-top {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
    }

    .slimbar-indicator {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 8px var(--accent);
    }

    .slimbar-clock {
      writing-mode: vertical-rl;
      text-orientation: mixed;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.5px;
      color: var(--fg-muted);
    }

    .slimbar-mid {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }

    .slimbar-btn {
      background: transparent;
      border: none;
      color: var(--fg-muted);
      cursor: pointer;
      width: 34px;
      height: 34px;
      border-radius: var(--radius);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      transition: background 150ms ease, color 150ms ease, transform 100ms ease;
      position: relative;
    }

    .slimbar-btn:hover {
      background: var(--border);
      color: var(--fg);
    }

    .slimbar-thumb-img {
      width: 26px;
      height: 26px;
      border-radius: 6px;
      object-fit: cover;
    }

    .slimbar-mini-play-badge {
      position: absolute;
      bottom: -2px;
      right: -2px;
      width: 14px;
      height: 14px;
      background: var(--accent);
      color: var(--accent-contrast);
      border-radius: 50%;
      font-size: 8px;
      font-weight: bold;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
    }

    .slimbar-bottom {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }

    /* EXPANDED DOCK PANEL */
    .slimbar-dock {
      pointer-events: auto;
      position: absolute;
      top: 0;
      right: 44px;
      width: 320px;
      height: 100vh;
      background: var(--bg);
      color: var(--fg);
      border-left: 1px solid var(--border);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      display: flex;
      flex-direction: column;
      padding: 16px;
      box-shadow: -6px 0 24px rgba(0, 0, 0, 0.25);
      transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease;
      user-select: none;
      z-index: 5;
    }

    .slimbar-dock.collapsed {
      transform: translateX(340px);
      opacity: 0;
      pointer-events: none;
    }

    .sb-dock-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 16px;
    }

    .sb-dock-title {
      font-size: 13px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .sb-close-btn {
      background: transparent;
      border: none;
      color: var(--fg-muted);
      cursor: pointer;
      font-size: 14px;
      padding: 4px;
      border-radius: 4px;
    }

    .sb-close-btn:hover {
      background: var(--surface);
      color: var(--fg);
    }

    /* MUSIC WIDGET CARD */
    .sb-music-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .sb-music-meta-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: var(--fg-muted);
    }

    .sb-goto-btn {
      background: transparent;
      border: none;
      color: var(--accent);
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      padding: 2px 4px;
      border-radius: 4px;
      transition: color 150ms ease;
    }

    .sb-goto-btn:hover {
      text-decoration: underline;
    }

    .sb-music-track-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .sb-art-48 {
      width: 48px;
      height: 48px;
      border-radius: 8px;
      object-fit: cover;
      background: var(--surface-subtle);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 20px;
      flex-shrink: 0;
    }

    .sb-track-info {
      flex: 1;
      min-width: 0;
    }

    .sb-track-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--fg);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sb-track-artist {
      font-size: 11px;
      color: var(--fg-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      margin-top: 2px;
    }

    .sb-controls-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
      padding-top: 4px;
      border-top: 1px solid rgba(255, 255, 255, 0.05);
    }

    .sb-ctrl-btn {
      background: transparent;
      border: none;
      color: var(--fg-muted);
      cursor: pointer;
      font-size: 14px;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: color 150ms ease, background 150ms ease;
    }

    .sb-ctrl-btn:hover {
      background: var(--surface-subtle);
      color: var(--fg);
    }

    .sb-ctrl-btn-accent {
      background: var(--accent);
      color: var(--accent-contrast);
      width: 34px;
      height: 34px;
      font-size: 13px;
      font-weight: bold;
      box-shadow: 0 2px 6px rgba(59, 130, 246, 0.4);
    }

    .sb-ctrl-btn-accent:hover {
      background: var(--accent-hover);
      color: var(--accent-contrast);
    }

    .sb-volume-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      color: var(--fg-muted);
      padding-top: 2px;
    }

    .sb-volume-slider {
      flex: 1;
      height: 4px;
      accent-color: var(--accent);
      cursor: pointer;
    }

    .sb-empty-state {
      padding: 16px 8px;
      text-align: center;
      font-size: 12px;
      color: var(--fg-muted);
      background: var(--surface-subtle);
      border-radius: 8px;
    }
  `;
  shadow.appendChild(style);

  // 2. Build DOM layout
  const strip = document.createElement('aside');
  strip.className = 'slimbar-strip';
  strip.setAttribute('role', 'complementary');
  strip.setAttribute('aria-label', 'SlimBar Navigation Strip');
  barElement = strip;

  // Top Section (Indicator & Clock)
  const topSec = document.createElement('div');
  topSec.className = 'slimbar-top';

  const indicator = document.createElement('div');
  indicator.className = 'slimbar-indicator';
  indicator.setAttribute('title', 'SlimBar Active');

  const clock = document.createElement('time');
  clock.className = 'slimbar-clock';

  function updateClock() {
    const now = new Date();
    clock.textContent = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  updateClock();
  setInterval(updateClock, 30000);

  topSec.appendChild(indicator);
  topSec.appendChild(clock);

  // Middle Section (Collapsed Music Quick Controls)
  const midSec = document.createElement('div');
  midSec.className = 'slimbar-mid';

  // #music button (Click to Play/Pause active track or toggle bar)
  const musicBtn = document.createElement('button');
  musicBtn.id = 'music';
  musicBtn.className = 'slimbar-btn';
  musicBtn.setAttribute('title', 'Media Control');
  musicBtn.setAttribute('aria-label', 'Media Control - Nothing playing');

  const musicIconSpan = document.createElement('span');
  musicIconSpan.id = 'music-icon-span';
  musicIconSpan.textContent = '🎵';
  musicBtn.appendChild(musicIconSpan);

  musicBtn.addEventListener('click', () => {
    try {
      if (activeMedia) {
        sendMediaCommand('toggle');
      } else {
        toggleDock();
      }
    } catch (err) {
      console.error('[SlimBar] Music click error:', err);
    }
  });

  midSec.appendChild(musicBtn);

  // Bottom Section (Expand Chevron & Gear)
  const botSec = document.createElement('div');
  botSec.className = 'slimbar-bottom';

  const expandBtn = document.createElement('button');
  expandBtn.id = 'expand-btn';
  expandBtn.className = 'slimbar-btn';
  expandBtn.setAttribute('title', 'Expand Dock');
  expandBtn.setAttribute('aria-label', 'Expand Dock');
  expandBtn.textContent = '◀';
  expandBtn.addEventListener('click', () => toggleDock());
  botSec.appendChild(expandBtn);

  const gearBtn = document.createElement('button');
  gearBtn.id = 'gear';
  gearBtn.className = 'slimbar-btn';
  gearBtn.setAttribute('title', 'Settings');
  gearBtn.setAttribute('aria-label', 'Settings');
  gearBtn.textContent = '⚙️';

  gearBtn.addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
      window.open(chrome.runtime.getURL('options.html'));
    }
  });

  botSec.appendChild(gearBtn);

  // Assemble Collapsed Strip
  strip.appendChild(topSec);
  strip.appendChild(midSec);
  strip.appendChild(botSec);
  container.appendChild(strip);

  // 3. Build EXPANDED DOCK PANEL (320px)
  const dock = document.createElement('div');
  dock.className = 'slimbar-dock collapsed';
  dock.setAttribute('role', 'region');
  dock.setAttribute('aria-label', 'SlimBar Expanded Dock');
  dockElement = dock;

  // Dock Header
  const dockHeader = document.createElement('div');
  dockHeader.className = 'sb-dock-header';

  const dockTitle = document.createElement('div');
  dockTitle.className = 'sb-dock-title';
  dockTitle.innerHTML = '<span>⚡</span> SlimBar';

  const dockCloseBtn = document.createElement('button');
  dockCloseBtn.className = 'sb-close-btn';
  dockCloseBtn.setAttribute('aria-label', 'Close Dock');
  dockCloseBtn.textContent = '✕';
  dockCloseBtn.addEventListener('click', () => toggleDock(false));

  dockHeader.appendChild(dockTitle);
  dockHeader.appendChild(dockCloseBtn);
  dock.appendChild(dockHeader);

  // Music Widget Container inside Dock
  const musicCard = document.createElement('div');
  musicCard.id = 'dock-music-card';
  musicCard.className = 'sb-music-card';
  dock.appendChild(musicCard);

  container.appendChild(dock);

  // 4. Update Function for Music UI (both collapsed & expanded)
  function updateMusicUI() {
    try {
      // (A) Update Collapsed Strip Button
      musicBtn.innerHTML = '';
      if (activeMedia) {
        if (activeMedia.artwork) {
          const thumb = document.createElement('img');
          thumb.src = activeMedia.artwork;
          thumb.alt = '';
          thumb.className = 'slimbar-thumb-img';
          musicBtn.appendChild(thumb);
        } else {
          const noteSpan = document.createElement('span');
          noteSpan.textContent = '🎵';
          musicBtn.appendChild(noteSpan);
        }

        const badge = document.createElement('span');
        badge.className = 'slimbar-mini-play-badge';
        badge.textContent = activeMedia.playing ? '⏸' : '▶';
        musicBtn.appendChild(badge);

        musicBtn.setAttribute(
          'aria-label',
          `${activeMedia.playing ? 'Pause' : 'Play'}: ${activeMedia.title || 'media'}`
        );
        musicBtn.setAttribute('title', `${activeMedia.title || 'Playing'} - ${activeMedia.artist || 'Unknown'}`);
      } else {
        const noteSpan = document.createElement('span');
        noteSpan.textContent = '🎵';
        musicBtn.appendChild(noteSpan);
        musicBtn.setAttribute('aria-label', 'Media Control - Nothing playing');
        musicBtn.setAttribute('title', 'Nothing playing');
      }

      // (B) Update Expanded Dock Card
      musicCard.innerHTML = '';

      if (!activeMedia) {
        const emptyState = document.createElement('div');
        emptyState.className = 'sb-empty-state';
        emptyState.textContent = 'Nothing playing';
        musicCard.appendChild(emptyState);
        return;
      }

      // Meta Header (Status & "Go to tab")
      const metaHeader = document.createElement('div');
      metaHeader.className = 'sb-music-meta-header';

      const statusSpan = document.createElement('span');
      statusSpan.textContent = activeMedia.playing ? 'Now Playing' : 'Paused';
      metaHeader.appendChild(statusSpan);

      const gotoBtn = document.createElement('button');
      gotoBtn.className = 'sb-goto-btn';
      gotoBtn.setAttribute('aria-label', 'Go to tab');
      gotoBtn.textContent = 'Go to tab ↗';
      gotoBtn.addEventListener('click', focusMediaTab);
      metaHeader.appendChild(gotoBtn);
      musicCard.appendChild(metaHeader);

      // Track Row (Artwork 48x48 + 1-line Title/Artist)
      const trackRow = document.createElement('div');
      trackRow.className = 'sb-music-track-row';

      if (activeMedia.artwork) {
        const artImg = document.createElement('img');
        artImg.src = activeMedia.artwork;
        artImg.alt = '';
        artImg.className = 'sb-art-48';
        trackRow.appendChild(artImg);
      } else {
        const placeholderArt = document.createElement('div');
        placeholderArt.className = 'sb-art-48';
        placeholderArt.textContent = '🎵';
        trackRow.appendChild(placeholderArt);
      }

      const infoCol = document.createElement('div');
      infoCol.className = 'sb-track-info';

      const titleEl = document.createElement('div');
      titleEl.className = 'sb-track-title';
      titleEl.textContent = activeMedia.title || 'Unknown Title';
      titleEl.setAttribute('title', activeMedia.title || '');

      const artistEl = document.createElement('div');
      artistEl.className = 'sb-track-artist';
      artistEl.textContent = activeMedia.artist || 'Unknown Artist';
      artistEl.setAttribute('title', activeMedia.artist || '');

      infoCol.appendChild(titleEl);
      infoCol.appendChild(artistEl);
      trackRow.appendChild(infoCol);
      musicCard.appendChild(trackRow);

      // Controls Row (prev / play-pause / next)
      const controlsRow = document.createElement('div');
      controlsRow.className = 'sb-controls-row';

      const prevBtn = document.createElement('button');
      prevBtn.id = 'dock-music-prev';
      prevBtn.className = 'sb-ctrl-btn';
      prevBtn.setAttribute('aria-label', 'Previous track');
      prevBtn.textContent = '⏮';
      prevBtn.addEventListener('click', () => sendMediaCommand('prev'));
      controlsRow.appendChild(prevBtn);

      const playBtn = document.createElement('button');
      playBtn.id = 'dock-music-play';
      playBtn.className = 'sb-ctrl-btn sb-ctrl-btn-accent';
      playBtn.setAttribute('aria-label', activeMedia.playing ? 'Pause' : 'Play');
      playBtn.textContent = activeMedia.playing ? '⏸' : '▶';
      playBtn.addEventListener('click', () => sendMediaCommand('toggle'));
      controlsRow.appendChild(playBtn);

      const nextBtn = document.createElement('button');
      nextBtn.id = 'dock-music-next';
      nextBtn.className = 'sb-ctrl-btn';
      nextBtn.setAttribute('aria-label', 'Next track');
      nextBtn.textContent = '⏭';
      nextBtn.addEventListener('click', () => sendMediaCommand('next'));
      controlsRow.appendChild(nextBtn);

      musicCard.appendChild(controlsRow);

      // Volume Slider Row (debounced 100ms)
      const volumeRow = document.createElement('div');
      volumeRow.className = 'sb-volume-row';

      const volIcon = document.createElement('span');
      volIcon.textContent = '🔊';
      volumeRow.appendChild(volIcon);

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.id = 'dock-music-volume';
      slider.className = 'sb-volume-slider';
      slider.min = '0';
      slider.max = '100';
      slider.value = String(Math.round((activeMedia.volume ?? 1) * 100));
      slider.setAttribute('aria-label', 'Volume slider');

      slider.addEventListener('input', (e) => {
        const val = Number((e.target as HTMLInputElement).value);
        if (volumeDebounceTimer) clearTimeout(volumeDebounceTimer);
        volumeDebounceTimer = setTimeout(() => {
          sendMediaCommand('volume', val / 100);
        }, 100);
      });

      volumeRow.appendChild(slider);
      musicCard.appendChild(volumeRow);
    } catch (err) {
      console.error('[SlimBar] Failed to update music UI:', err);
    }
  }

  // Initial render
  updateMusicUI();

  // 5. Initial fetch of active media from background
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      chrome.runtime.sendMessage({ type: 'GET_ACTIVE_MEDIA' }, (res) => {
        if (res) {
          activeMedia = res;
          updateMusicUI();
        }
      });
    } catch {
      // Extension context invalidated
    }
  }

  // 6. Listen for ACTIVE_MEDIA_CHANGED and TOGGLE_BAR messages
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      try {
        if (message?.type === 'ACTIVE_MEDIA_CHANGED') {
          activeMedia = message.state || null;
          updateMusicUI();
        } else if (
          message?.type === 'TOGGLE_SIDEBAR_VISIBILITY' ||
          message?.type === 'TOGGLE_BAR'
        ) {
          toggleBar();
        }
      } catch (err) {
        console.error('[SlimBar] onMessage error:', err);
      }
    });
  }

  // 7. Direct Alt+S keyboard shortcut fallback
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      toggleBar();
    }
  });
}
