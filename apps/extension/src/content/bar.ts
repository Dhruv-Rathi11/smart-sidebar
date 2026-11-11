// Vanilla TS Bar implementation for SlimBar
let barElement: HTMLElement | null = null;
let isVisible = true;

export function toggleBar(): void {
  if (!barElement) return;
  isVisible = !isVisible;
  if (isVisible) {
    barElement.classList.remove('hidden');
  } else {
    barElement.classList.add('hidden');
  }
}

export function mountBar(
  container: HTMLElement,
  shadow: ShadowRoot,
  host: HTMLElement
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
      --bg: rgba(18, 22, 32, 0.95);
      --fg: #f8fafc;
      --fg-muted: #94a3b8;
      --accent: #3b82f6;
      --radius: 8px;
      --border: rgba(51, 65, 85, 0.7);
    }

    @media (prefers-color-scheme: light) {
      :host {
        --bg: rgba(255, 255, 255, 0.95);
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

    .slimbar-btn {
      background: transparent;
      border: none;
      color: var(--fg-muted);
      cursor: pointer;
      width: 32px;
      height: 32px;
      border-radius: var(--radius);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      transition: background 150ms ease, color 150ms ease;
    }

    .slimbar-btn:hover {
      background: var(--border);
      color: var(--fg);
    }

    .slimbar-bottom {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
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
  setInterval(updateClock, 30000); // Updates every 30s as requested

  topSec.appendChild(indicator);
  topSec.appendChild(clock);

  // Middle Section (Music button)
  const midSec = document.createElement('div');
  midSec.className = 'slimbar-mid';

  const musicBtn = document.createElement('button');
  musicBtn.id = 'music';
  musicBtn.className = 'slimbar-btn';
  musicBtn.setAttribute('title', 'Media Control');
  musicBtn.setAttribute('aria-label', 'Media Control');
  musicBtn.textContent = '🎵';

  musicBtn.addEventListener('click', () => {
    // Send play/pause toggle to background
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({
        type: 'EXECUTE_MEDIA_COMMAND',
        payload: { type: 'TOGGLE_PLAY' },
      });
    }
  });

  midSec.appendChild(musicBtn);

  // Bottom Section (Gear button)
  const botSec = document.createElement('div');
  botSec.className = 'slimbar-bottom';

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

  // Assemble
  strip.appendChild(topSec);
  strip.appendChild(midSec);
  strip.appendChild(botSec);
  container.appendChild(strip);

  // 3. Listen for Toggle shortcut message from background worker
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.type === 'TOGGLE_SIDEBAR_VISIBILITY' || message?.type === 'TOGGLE_BAR') {
        toggleBar();
      }
    });
  }

  // Listen for direct Alt+S keyboard shortcut fallback
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      toggleBar();
    }
  });
}

