import { h, render } from 'preact';
import { MediaCmd, MediaState, Msg, Settings, LayoutSync, DEFAULT_LAYOUT, WidgetSize, sanitizeArtworkUrl, sanitizeMediaText } from '@slimbar/shared';
import { getSettings, isSiteDisabled, watchSettings, getLayout, setLayout, watchLayout } from '../lib/storage';
import { getEnabledWidgets, WidgetFrame, PlatformProvider, recordBarExpand } from '@slimbar/ui';
import { createChromePlatformPorts, ChromeMediaPort } from '../platform';

// Vanilla TS Bar & Dock implementation for SlimBar
let barElement: HTMLElement | null = null;
let dockElement: HTMLElement | null = null;
let isVisible = true;
let isDockOpen = false;
let activeMedia: MediaState | null = null;

let expandTimeout: ReturnType<typeof setTimeout> | null = null;
let collapseTimeout: ReturnType<typeof setTimeout> | null = null;
let dockRenderCallback: (() => void) | null = null;

export function toggleBar(): void {
  if (!barElement) return;
  isVisible = !isVisible;
  if (isVisible) {
    barElement.classList.remove('hidden');
  } else {
    barElement.classList.add('hidden');
    if (dockElement) {
      dockElement.classList.add('collapsed');
      if (isDockOpen) {
        isDockOpen = false;
        dockRenderCallback?.();
      }
    }
  }
}

export function toggleDock(force?: boolean): void {
  if (!dockElement) return;
  const nextOpen = force !== undefined ? force : !isDockOpen;
  isDockOpen = nextOpen;
  if (isDockOpen) {
    dockElement.classList.remove('collapsed');
    recordBarExpand().catch(() => {});
  } else {
    dockElement.classList.add('collapsed');
  }
  dockRenderCallback?.();
}

export function getActiveMedia(): MediaState | null {
  return activeMedia;
}

export function setActiveMedia(media: MediaState | null): void {
  activeMedia = media;
}

export function getIsDockOpen(): boolean {
  return isDockOpen;
}

function sendMediaCommand(cmd: MediaCmd, value?: number): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
  try {
    const tabId = activeMedia?.sourceAppId ? Number(activeMedia.sourceAppId) : 0;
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

export function mountBar(
  container: HTMLElement,
  shadow: ShadowRoot,
  host: HTMLElement
): void {
  // 0. Dev-only timing of mount to first paint (target < 100ms)
  const isDev = Boolean(
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.DEV) ||
    (typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production')
  );
  const mountStart = performance.now();

  // 1. Inject isolated styles
  const style = document.createElement('style');
  style.textContent = `
    :host {
      all: initial;
      display: block;
      position: fixed;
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
      --dock-width: 340px;
    }

    /* Light Theme via data-theme */
    :host([data-theme="light"]) {
      --bg: rgba(255, 255, 255, 0.96);
      --surface: #f1f5f9;
      --surface-subtle: #e2e8f0;
      --fg: #0f172a;
      --fg-muted: #64748b;
      --border: rgba(226, 232, 240, 0.9);
    }

    /* Dark Theme via data-theme */
    :host([data-theme="dark"]), :host(:not([data-theme="light"])) {
      --bg: rgba(18, 22, 32, 0.96);
      --surface: #1e293b;
      --surface-subtle: #172033;
      --fg: #f8fafc;
      --fg-muted: #94a3b8;
      --border: rgba(51, 65, 85, 0.7);
    }

    @media (prefers-color-scheme: light) {
      :host(:not([data-theme="dark"])) {
        --bg: rgba(255, 255, 255, 0.96);
        --surface: #f1f5f9;
        --surface-subtle: #e2e8f0;
        --fg: #0f172a;
        --fg-muted: #64748b;
        --border: rgba(226, 232, 240, 0.9);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after, :host, .slimbar-strip, .slimbar-dock {
        transition: none !important;
        animation: none !important;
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

    /* BASE STRIP */
    .slimbar-strip {
      pointer-events: auto;
      position: absolute;
      background: var(--bg);
      color: var(--fg);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      display: flex;
      transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease;
      user-select: none;
      z-index: 10;
    }

    /* BASE DOCK */
    .slimbar-dock {
      pointer-events: auto;
      position: absolute;
      background: var(--bg);
      color: var(--fg);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      display: flex;
      flex-direction: column;
      padding: 16px;
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.25);
      transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease;
      user-select: none;
      z-index: 5;
    }

    /* POSITION: RIGHT (Default) */
    :host, :host.pos-right {
      top: 0;
      right: 0;
      width: 44px;
      height: 100vh;
    }

    :host.pos-right .slimbar-strip, :host(:not(.pos-left):not(.pos-top)) .slimbar-strip {
      top: 0;
      right: 0;
      left: auto;
      bottom: auto;
      width: 44px;
      height: 100vh;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 16px 0;
      border-left: 1px solid var(--border);
      border-right: none;
      border-top: none;
      border-bottom: none;
      box-shadow: -2px 0 16px rgba(0, 0, 0, 0.15);
    }

    :host.pos-right .slimbar-strip.hidden, :host(:not(.pos-left):not(.pos-top)) .slimbar-strip.hidden {
      transform: translateX(44px);
      opacity: 0;
      pointer-events: none;
    }

    :host.pos-right .slimbar-dock, :host(:not(.pos-left):not(.pos-top)) .slimbar-dock {
      top: 0;
      right: 44px;
      left: auto;
      width: var(--dock-width, 340px);
      height: 100vh;
      border-left: 1px solid var(--border);
      border-right: none;
      box-shadow: -6px 0 24px rgba(0, 0, 0, 0.25);
    }

    :host.pos-right .slimbar-dock.collapsed, :host(:not(.pos-left):not(.pos-top)) .slimbar-dock.collapsed {
      transform: translateX(calc(var(--dock-width, 340px) + 50px));
      opacity: 0;
      pointer-events: none;
    }

    /* POSITION: LEFT */
    :host.pos-left {
      top: 0;
      left: 0;
      right: auto;
      width: 44px;
      height: 100vh;
    }

    :host.pos-left .slimbar-strip {
      top: 0;
      left: 0;
      right: auto;
      bottom: auto;
      width: 44px;
      height: 100vh;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 16px 0;
      border-right: 1px solid var(--border);
      border-left: none;
      border-top: none;
      border-bottom: none;
      box-shadow: 2px 0 16px rgba(0, 0, 0, 0.15);
    }

    :host.pos-left .slimbar-strip.hidden {
      transform: translateX(-44px);
      opacity: 0;
      pointer-events: none;
    }

    :host.pos-left .slimbar-dock {
      top: 0;
      left: 44px;
      right: auto;
      width: var(--dock-width, 340px);
      height: 100vh;
      border-right: 1px solid var(--border);
      border-left: none;
      box-shadow: 6px 0 24px rgba(0, 0, 0, 0.25);
    }

    :host.pos-left .slimbar-dock.collapsed {
      transform: translateX(calc(-1 * (var(--dock-width, 340px) + 50px)));
      opacity: 0;
      pointer-events: none;
    }

    /* POSITION: TOP */
    :host.pos-top {
      top: 0;
      left: 0;
      right: auto;
      width: 100vw;
      height: 44px;
    }

    :host.pos-top .slimbar-strip {
      top: 0;
      left: 0;
      right: auto;
      bottom: auto;
      width: 100vw;
      height: 44px;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      padding: 0 16px;
      border-bottom: 1px solid var(--border);
      border-left: none;
      border-right: none;
      border-top: none;
      box-shadow: 0 2px 16px rgba(0, 0, 0, 0.15);
    }

    :host.pos-top .slimbar-strip.hidden {
      transform: translateY(-44px);
      opacity: 0;
      pointer-events: none;
    }

    :host.pos-top .slimbar-top {
      flex-direction: row;
      gap: 12px;
      align-items: center;
    }

    :host.pos-top .slimbar-clock {
      writing-mode: horizontal-tb;
      text-orientation: initial;
    }

    :host.pos-top .slimbar-mid {
      flex-direction: row;
      gap: 10px;
      align-items: center;
    }

    :host.pos-top .slimbar-btn-mini {
      margin-top: 0;
    }

    :host.pos-top .slimbar-bottom {
      flex-direction: row;
      gap: 12px;
      align-items: center;
    }

    :host.pos-top .slimbar-dock {
      top: 44px;
      right: 16px;
      left: auto;
      width: var(--dock-width, 340px);
      height: auto;
      max-height: calc(100vh - 60px);
      overflow-y: auto;
      border: 1px solid var(--border);
      border-radius: 0 0 var(--radius) var(--radius);
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
    }

    :host.pos-top .slimbar-dock.collapsed {
      transform: translateY(-20px);
      opacity: 0;
      pointer-events: none;
    }

    /* Common Components */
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

    .slimbar-btn-mini {
      width: 26px;
      height: 26px;
      font-size: 11px;
      border-radius: 50%;
      background: var(--surface);
      color: var(--fg);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-top: 2px;
    }

    .slimbar-btn-mini:hover {
      background: var(--accent);
      color: var(--accent-contrast);
    }

    .slimbar-bottom {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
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

    /* Tasks Widget */
    .sb-tasks-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 10px;
    }

    .sb-task-item {
      transition: background 120ms ease;
    }

    .sb-task-item:hover, .sb-task-item:focus-within {
      background: var(--surface-subtle) !important;
    }

    .sb-task-item:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }

    .sb-task-delete-btn {
      opacity: 0;
      transition: opacity 120ms ease, background 120ms ease;
    }

    .sb-task-item:hover .sb-task-delete-btn,
    .sb-task-delete-btn:focus,
    .sb-task-delete-btn:focus-visible {
      opacity: 1 !important;
    }

    .sb-task-delete-btn:hover {
      background: rgba(239, 68, 68, 0.15) !important;
      color: #ef4444 !important;
    }

    /* Notes Widget */
    .sb-notes-textarea {
      box-sizing: border-box;
      transition: border-color 150ms ease;
    }

    .sb-notes-textarea:focus-visible {
      border-color: var(--accent) !important;
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }

    /* Pomodoro Widget */
    .sb-progress-ring-circle {
      transition: stroke-dashoffset 200ms linear, stroke 200ms ease;
    }

    .sb-pomodoro-timer-digits {
      font-variant-numeric: tabular-nums;
    }

    /* Calendar Widget */
    .sb-calendar-event-item {
      transition: background 120ms ease;
    }

    .sb-calendar-event-item:hover, .sb-calendar-event-item:focus-visible {
      background: var(--surface) !important;
      outline: 2px solid var(--accent);
      outline-offset: 1px;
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

  // #music button (artwork thumb or note icon, click toggles dock)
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
      toggleDock();
    } catch (err) {
      console.error('[SlimBar] Music click error:', err);
    }
  });

  // Collapsed play/pause button
  const collapsedPlayBtn = document.createElement('button');
  collapsedPlayBtn.id = 'collapsed-play';
  collapsedPlayBtn.className = 'slimbar-btn slimbar-btn-mini';
  collapsedPlayBtn.setAttribute('title', 'Play');
  collapsedPlayBtn.setAttribute('aria-label', 'Play');
  collapsedPlayBtn.textContent = '▶';

  collapsedPlayBtn.addEventListener('click', () => {
    try {
      if (activeMedia) {
        sendMediaCommand('toggle');
      } else {
        toggleDock();
      }
    } catch (err) {
      console.error('[SlimBar] Collapsed play error:', err);
    }
  });

  midSec.appendChild(musicBtn);
  midSec.appendChild(collapsedPlayBtn);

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

  // 3. Build EXPANDED DOCK PANEL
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
  const dockBolt = document.createElement('span');
  dockBolt.textContent = '⚡';
  dockTitle.appendChild(dockBolt);
  dockTitle.appendChild(document.createTextNode(' SlimBar'));

  // Profile Switcher (Study, Work, Chill)
  const profileSwitcher = document.createElement('div');
  profileSwitcher.className = 'sb-profile-switcher';
  profileSwitcher.style.cssText = 'display: flex; gap: 4px; background: var(--surface); padding: 2px 4px; border-radius: 6px;';

  const PROFILES = [
    { id: 'study', label: 'Study' },
    { id: 'work', label: 'Work' },
    { id: 'chill', label: 'Chill' },
  ];

  function updateProfileButtons() {
    profileSwitcher.replaceChildren();
    const activeProf = currentLayout.profile || 'study';

    PROFILES.forEach((p) => {
      const btn = document.createElement('button');
      btn.className = `sb-profile-btn ${activeProf === p.id ? 'active' : ''}`;
      btn.textContent = p.label;
      btn.setAttribute('aria-label', `Switch to ${p.label} profile`);
      const isActive = activeProf === p.id;
      btn.style.cssText = `
        border: none;
        background: ${isActive ? 'var(--accent)' : 'transparent'};
        color: ${isActive ? 'var(--accent-contrast)' : 'var(--fg-muted)'};
        padding: 3px 8px;
        font-size: 11px;
        font-weight: 600;
        border-radius: 4px;
        cursor: pointer;
        transition: all 120ms ease;
      `;
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (currentLayout.profile === p.id) return;
        currentLayout = {
          ...currentLayout,
          profile: p.id,
        };
        updateProfileButtons();
        renderDockWidgets();
        await setLayout(currentLayout);
      });
      profileSwitcher.appendChild(btn);
    });
  }

  const dockCloseBtn = document.createElement('button');
  dockCloseBtn.className = 'sb-close-btn';
  dockCloseBtn.setAttribute('aria-label', 'Close Dock');
  dockCloseBtn.textContent = '✕';
  dockCloseBtn.addEventListener('click', () => toggleDock(false));

  dockHeader.appendChild(dockTitle);
  dockHeader.appendChild(profileSwitcher);
  dockHeader.appendChild(dockCloseBtn);
  dock.appendChild(dockHeader);

  // Preact Widgets Mount Root
  const widgetsRoot = document.createElement('div');
  widgetsRoot.id = 'dock-widgets-root';
  widgetsRoot.className = 'sb-dock-widgets-root';
  widgetsRoot.style.cssText = 'display: flex; flex-direction: column; gap: 10px; overflow-y: auto; flex: 1;';
  dock.appendChild(widgetsRoot);

  container.appendChild(dock);

  // Layout state and Preact rendering
  let currentLayout: LayoutSync = DEFAULT_LAYOUT;
  const chromePlatform = createChromePlatformPorts(activeMedia);

  function renderDockWidgets() {
    const enabledWidgets = getEnabledWidgets(currentLayout, currentLayout.profile);
    const profileKey = currentLayout.profile || 'study';
    const profile = currentLayout.profiles?.[profileKey] || currentLayout.profiles?.study;
    const sizes = profile?.sizes || {};

    render(
      h(
        PlatformProvider,
        { platform: { ...chromePlatform, isDockExpanded: isDockOpen } },
        h(
          'div',
          {
            class: 'sb-dock-widgets-list',
            style: { display: 'flex', flexDirection: 'column', gap: '8px' },
          },
          enabledWidgets.map((widget) => {
            const size: WidgetSize = (sizes[widget.id] as WidgetSize) || 'compact';
            return h(WidgetFrame, {
              key: widget.id,
              widget,
              size,
              ...(widget.id === 'music' ? { media: activeMedia } : {}),
            });
          })
        )
      ),
      widgetsRoot
    );
  }

  // Initial render of widgets from registry
  dockRenderCallback = renderDockWidgets;
  updateProfileButtons();
  renderDockWidgets();

  getLayout().then((l) => {
    if (l) {
      currentLayout = l;
      updateProfileButtons();
      renderDockWidgets();
    }
  });

  watchLayout((newL) => {
    if (newL) {
      currentLayout = newL;
      updateProfileButtons();
      renderDockWidgets();
    }
  });

  // 4. Hover Debounce (Expand on mouseenter after 120ms, collapse on mouseleave after 400ms)
  const handleMouseEnter = () => {
    if (collapseTimeout) {
      clearTimeout(collapseTimeout);
      collapseTimeout = null;
    }
    if (!isDockOpen) {
      expandTimeout = setTimeout(() => {
        toggleDock(true);
      }, 120);
    }
  };

  const handleMouseLeave = () => {
    if (expandTimeout) {
      clearTimeout(expandTimeout);
      expandTimeout = null;
    }
    if (isDockOpen) {
      collapseTimeout = setTimeout(() => {
        toggleDock(false);
      }, 400);
    }
  };

  strip.addEventListener('mouseenter', handleMouseEnter);
  strip.addEventListener('mouseleave', handleMouseLeave);
  dock.addEventListener('mouseenter', handleMouseEnter);
  dock.addEventListener('mouseleave', handleMouseLeave);

  // Click outside to collapse dock
  const handleDocClick = (e: MouseEvent) => {
    if (!isDockOpen) return;
    const path = e.composedPath ? e.composedPath() : [];
    if (!path.includes(host) && !path.includes(container) && !path.includes(strip) && !path.includes(dock)) {
      toggleDock(false);
    }
  };
  document.addEventListener('pointerdown', handleDocClick, true);

  // Keyboard accessibility: Escape key collapses the dock when open
  const handleDocKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isDockOpen) {
      e.stopPropagation();
      toggleDock(false);
    }
  };
  document.addEventListener('keydown', handleDocKeyDown, true);

  // 5. Update collapsed strip media controls
  function updateCollapsedMediaUI() {
    try {
      musicBtn.replaceChildren();
      if (activeMedia) {
        const safeArtwork = sanitizeArtworkUrl(activeMedia.artwork);
        const safeTitle = sanitizeMediaText(activeMedia.title) || 'Track';
        const safeArtist = sanitizeMediaText(activeMedia.artist) || 'Unknown';

        if (safeArtwork) {
          const thumb = document.createElement('img');
          thumb.src = safeArtwork;
          thumb.alt = '';
          thumb.className = 'slimbar-thumb-img';
          musicBtn.appendChild(thumb);
        } else {
          const noteSpan = document.createElement('span');
          noteSpan.textContent = '🎵';
          musicBtn.appendChild(noteSpan);
        }

        musicBtn.setAttribute(
          'aria-label',
          `Music: ${safeTitle} - Toggle dock`
        );
        musicBtn.setAttribute('title', `${sanitizeMediaText(activeMedia.title) || 'Playing'} - ${safeArtist}`);

        collapsedPlayBtn.textContent = activeMedia.playing ? '⏸' : '▶';
        collapsedPlayBtn.setAttribute('aria-label', activeMedia.playing ? 'Pause' : 'Play');
        collapsedPlayBtn.setAttribute('title', activeMedia.playing ? 'Pause' : 'Play');
      } else {
        const noteSpan = document.createElement('span');
        noteSpan.textContent = '🎵';
        musicBtn.appendChild(noteSpan);
        musicBtn.setAttribute('aria-label', 'Media Control - Nothing playing');
        musicBtn.setAttribute('title', 'Nothing playing');

        collapsedPlayBtn.textContent = '▶';
        collapsedPlayBtn.setAttribute('aria-label', 'Play');
        collapsedPlayBtn.setAttribute('title', 'Nothing playing');
      }
    } catch (err) {
      console.error('[SlimBar] Failed to update collapsed music UI:', err);
    }
  }

  updateCollapsedMediaUI();

  // 6. Settings application (Theme, Position, Width, Accent, Disabled)
  const applySettings = (settings: Settings) => {
    if (!host) return;

    // Theme: set data-theme attribute on host ('system' follows prefers-color-scheme)
    const resolveTheme = (theme: 'system' | 'dark' | 'light') => {
      if (theme === 'system') {
        if (typeof window !== 'undefined' && window.matchMedia) {
          return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
        }
        return 'dark';
      }
      return theme;
    };

    const resolvedTheme = resolveTheme(settings.theme || 'system');
    host.setAttribute('data-theme', resolvedTheme);

    // Position class (pos-right, pos-left, pos-top)
    host.classList.remove('pos-right', 'pos-left', 'pos-top');
    const pos = settings.position || 'right';
    host.classList.add(`pos-${pos}`);

    // Update dock expand button icon direction based on position
    if (pos === 'left') {
      expandBtn.textContent = '▶';
    } else if (pos === 'top') {
      expandBtn.textContent = '▼';
    } else {
      expandBtn.textContent = '◀';
    }

    // Width
    const dockWidth = settings.width || 340;
    host.style.setProperty('--dock-width', `${dockWidth}px`);

    // Accent color
    if (settings.accent) {
      host.style.setProperty('--accent', settings.accent);
    }

    // Check disabled sites
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
    const currentHref = typeof window !== 'undefined' ? window.location.href : '';
    if (
      isSiteDisabled(currentHost, settings.disabledSites) ||
      isSiteDisabled(currentHref, settings.disabledSites)
    ) {
      host.style.display = 'none';
    } else {
      host.style.display = '';
    }
  };

  // Initial settings load & live watch
  getSettings().then(applySettings);
  watchSettings((newSettings) => {
    if (newSettings) applySettings(newSettings);
  });

  // System theme dynamic listener
  if (typeof window !== 'undefined' && window.matchMedia) {
    const mql = window.matchMedia('(prefers-color-scheme: light)');
    const handleThemeChange = () => {
      getSettings().then((s) => {
        if (s.theme === 'system') {
          applySettings(s);
        }
      });
    };
    if (mql.addEventListener) {
      mql.addEventListener('change', handleThemeChange);
    } else if ((mql as any).addListener) {
      (mql as any).addListener(handleThemeChange);
    }
  }

  // 7. Initial fetch of active media from background
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      chrome.runtime.sendMessage({ type: 'GET_ACTIVE_MEDIA' }, (res) => {
        if (res) {
          activeMedia = res;
          updateCollapsedMediaUI();
          renderDockWidgets();
        }
      });
    } catch {
      // Extension context invalidated
    }
  }

  // 8. Listen for ACTIVE_MEDIA_CHANGED and TOGGLE_BAR messages
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      try {
        if (message?.type === 'ACTIVE_MEDIA_CHANGED') {
          activeMedia = message.state || null;
          (chromePlatform.media as ChromeMediaPort).setActiveState?.(activeMedia);
          updateCollapsedMediaUI();
          renderDockWidgets();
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

  // 9. Direct Alt+S keyboard shortcut fallback
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      toggleBar();
    }
  });

  // 10. Dev-only timing log (target < 100ms)
  if (isDev) {
    requestAnimationFrame(() => {
      const elapsed = Math.round(performance.now() - mountStart);
      console.log(`[SlimBar] Mount to first paint: ${elapsed}ms (target < 100ms)`);
    });
  }
}
