import { MediaCmd, MediaSite, MediaState, Msg, sanitizeArtworkUrl, sanitizeMediaText } from '@slimbar/shared';
import { getAdapter } from '../adapters';

const BRIDGE_NAMESPACE = 'slimbar:media-bridge:v1';
const BRIDGE_MSG_TYPE = 'MEDIA_SESSION_UPDATE';

interface BridgePayload {
  namespace: string;
  type: string;
  title: string | null;
  artist: string | null;
  artwork: string | null;
}

function isStringOrNullish(val: unknown): val is string | null | undefined {
  return val === null || val === undefined || typeof val === 'string';
}

let currentTabId: number | null = null;
let bridgeMetadata: BridgePayload | null = null;

export function getCurrentTabId(): number | null {
  return currentTabId;
}

export function setCurrentTabId(id: number | null): void {
  currentTabId = id;
}

export function fetchTabId(): Promise<number | null> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'WHO_AM_I' }, (res) => {
          if (typeof res === 'number') {
            currentTabId = res;
            resolve(res);
          } else if (res && typeof res.tabId === 'number') {
            currentTabId = res.tabId;
            resolve(res.tabId);
          } else {
            resolve(null);
          }
        });
      } catch {
        resolve(null);
      }
    });
  }
  return Promise.resolve(null);
}
let lastSentComparison: {
  title: string | null;
  artist: string | null;
  playing: boolean;
  volume: number;
} | null = null;
let lastSentAt = 0;
let lastPlayedAt = 0;
let mediaGoneSent = false;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let observer: MutationObserver | null = null;
let isDestroyed = false;

/**
 * Determine the MediaSite based on hostname
 */
export function getSiteName(hostname: string = window.location.hostname): MediaSite {
  const host = hostname.toLowerCase();
  if (host === 'music.youtube.com') return 'ytmusic';
  if (host === 'www.youtube.com' || host === 'youtube.com' || host.endsWith('.youtube.com')) {
    return 'youtube';
  }
  if (host === 'open.spotify.com' || host === 'spotify.com' || host.endsWith('.spotify.com')) {
    return 'spotify';
  }
  return 'generic';
}

/**
 * Pick primary media element: the playing one, else the one with longest duration
 */
export function getPrimaryMediaElement(): HTMLMediaElement | null {
  const elements = Array.from(document.querySelectorAll<HTMLMediaElement>('video, audio'));
  if (elements.length === 0) return null;

  // 1. Check for playing element
  const playingEl = elements.find((el) => !el.paused && !el.ended && el.readyState > 0);
  if (playingEl) return playingEl;

  // 2. Otherwise pick longest duration
  let longestEl = elements[0]!;
  let maxDuration = Number.isFinite(longestEl.duration) ? longestEl.duration : 0;

  for (let i = 1; i < elements.length; i++) {
    const el = elements[i]!;
    const dur = Number.isFinite(el.duration) ? el.duration : 0;
    if (dur > maxDuration) {
      maxDuration = dur;
      longestEl = el;
    }
  }

  return longestEl;
}

/**
 * Safe message dispatcher to background service worker
 */
function sendToBackground(msg: Msg): void {
  if (isDestroyed) return;
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
    stopMediaDetection();
    return;
  }

  try {
    chrome.runtime.sendMessage(msg).catch((err) => {
      if (err?.message?.includes?.('Extension context invalidated')) {
        stopMediaDetection();
      }
    });
  } catch (err: any) {
    if (err?.message?.includes?.('Extension context invalidated')) {
      stopMediaDetection();
    }
  }
}

/**
 * Evaluate current media state and dispatch MEDIA_UPDATE or MEDIA_GONE
 */
export function updateMediaState(forceImmediate = false): void {
  if (isDestroyed) return;

  const el = getPrimaryMediaElement();

  if (!el) {
    if (!mediaGoneSent) {
      mediaGoneSent = true;
      lastSentComparison = null;
      sendToBackground({ type: 'MEDIA_GONE' });
    }
    return;
  }

  mediaGoneSent = false;

  const isPlaying = !el.paused && !el.ended;
  const now = Date.now();
  if (isPlaying) {
    lastPlayedAt = now;
  }

  // Fallback title to document.title (sanitized)
  const cleanDocTitle = document.title ? document.title.replace(/ - YouTube$/, '').trim() : null;
  const title = sanitizeMediaText(bridgeMetadata?.title ?? cleanDocTitle);
  const artist = sanitizeMediaText(bridgeMetadata?.artist);
  const artwork = sanitizeArtworkUrl(bridgeMetadata?.artwork);
  const volume = typeof el.volume === 'number' ? el.volume : 1;
  const currentTime = Number.isFinite(el.currentTime) ? el.currentTime : 0;
  const duration = Number.isFinite(el.duration) ? el.duration : 0;

  const currentComparison = {
    title,
    artist,
    playing: isPlaying,
    volume,
  };

  const isMeaningfulChange =
    !lastSentComparison ||
    lastSentComparison.title !== currentComparison.title ||
    lastSentComparison.artist !== currentComparison.artist ||
    lastSentComparison.playing !== currentComparison.playing ||
    Math.abs(lastSentComparison.volume - currentComparison.volume) > 0.01;

  const isHeartbeatDue = now - lastSentAt >= 5000;

  if (forceImmediate || isMeaningfulChange || isHeartbeatDue) {
    const state: MediaState = {
      sourceAppId: currentTabId != null ? String(currentTabId) : null,
      sourceAppName: getSiteName(),
      title,
      artist,
      artwork,
      playing: isPlaying,
      volume,
      currentTime,
      duration,
      updatedAt: now,
      lastPlayedAt,
    };

    lastSentComparison = currentComparison;
    lastSentAt = now;
    sendToBackground({ type: 'MEDIA_UPDATE', state });
  }
}

/**
 * Attach media event listeners to an element
 */
function attachElementListeners(el: HTMLMediaElement): void {
  if ((el as any).__slimbar_media_tracked__) return;
  (el as any).__slimbar_media_tracked__ = true;

  const events = ['play', 'pause', 'volumechange', 'ended'];
  for (const ev of events) {
    el.addEventListener(ev, () => updateMediaState(true), { passive: true });
  }
}

/**
 * Handle execution of playback commands
 */
export function executeCommand(cmd: MediaCmd, value?: number): void {
  const el = getPrimaryMediaElement();
  const adapter = getAdapter(window.location.href);

  switch (cmd) {
    case 'play':
      if (adapter?.id === 'spotify' && adapter.toggle) {
        adapter.toggle();
      } else {
        el?.play().catch(() => {});
      }
      break;
    case 'pause':
      if (adapter?.id === 'spotify' && adapter.toggle) {
        adapter.toggle();
      } else {
        el?.pause();
      }
      break;
    case 'toggle':
      // Wire into executeCommand (adapter.toggle first when present)
      if (adapter && typeof adapter.toggle === 'function') {
        const handled = adapter.toggle();
        if (handled) break;
      }
      if (el) {
        if (el.paused || el.ended) {
          el.play().catch(() => {});
        } else {
          el.pause();
        }
      }
      break;
    case 'seek':
      if (el && typeof value === 'number') {
        el.currentTime = Math.max(0, Math.min(el.duration || 0, value));
      }
      break;
    case 'volume':
      if (el && typeof value === 'number') {
        el.volume = Math.max(0, Math.min(1, value));
      }
      break;
    case 'next': {
      if (adapter) {
        adapter.next();
      }
      break;
    }
    case 'prev': {
      if (adapter) {
        adapter.prev();
      }
      break;
    }
  }

  // Immediately notify background of playback change
  updateMediaState(true);
}

/**
 * Handle incoming postMessage from bridge in MAIN world.
 * Validates sender window, origin, unique namespace/type, field types, and sanitizes values.
 * Malformed or untrusted messages are ignored silently.
 */
function handleWindowMessage(e: MessageEvent): void {
  if (e.source !== window) return;

  const pageOrigin = window.location.origin;
  if (pageOrigin && pageOrigin !== 'null' && e.origin !== pageOrigin) {
    return;
  }

  const data = e.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return;
  }

  if (data.namespace !== BRIDGE_NAMESPACE || data.type !== BRIDGE_MSG_TYPE) {
    return;
  }

  if (!isStringOrNullish(data.title) || !isStringOrNullish(data.artist) || !isStringOrNullish(data.artwork)) {
    return;
  }

  bridgeMetadata = {
    namespace: BRIDGE_NAMESPACE,
    type: BRIDGE_MSG_TYPE,
    title: sanitizeMediaText(data.title),
    artist: sanitizeMediaText(data.artist),
    artwork: sanitizeArtworkUrl(data.artwork),
  };

  updateMediaState(false);
}

/**
 * Start observing media elements and bridge messages
 */
export function initMediaDetection(): void {
  isDestroyed = false;

  // 1. Accept bridge messages from MAIN world
  window.addEventListener('message', handleWindowMessage);

  // 2. Attach listeners to existing elements
  document.querySelectorAll<HTMLMediaElement>('video, audio').forEach(attachElementListeners);

  // 3. Observe dynamic elements (SPA navigation, playlist updates)
  observer = new MutationObserver(() => {
    document.querySelectorAll<HTMLMediaElement>('video, audio').forEach(attachElementListeners);
    updateMediaState(false);
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      observer?.observe(document.body, { childList: true, subtree: true });
    });
  }

  // 4. Query current tab id from background via WHO_AM_I
  fetchTabId();

  // 5. Listen for runtime commands from background worker
  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'MEDIA_COMMAND') {
        const runIfMatch = (tabId: number | null) => {
          if (tabId !== null && message.tabId === tabId) {
            executeCommand(message.cmd, message.value);
            sendResponse?.({ success: true });
          } else {
            sendResponse?.({ success: false, reason: 'Tab ID mismatch' });
          }
        };

        if (currentTabId !== null) {
          runIfMatch(currentTabId);
        } else {
          fetchTabId().then((id) => {
            runIfMatch(id);
          });
          return true; // asynchronous sendResponse
        }
      }
    });
  }

  // 5. 5-second heartbeat timer
  heartbeatTimer = setInterval(() => {
    updateMediaState(false);
  }, 5000);

  // Initial check
  updateMediaState(true);
}

/**
 * Teardown timers and listeners on unload or extension invalidation
 */
export function stopMediaDetection(): void {
  isDestroyed = true;
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  window.removeEventListener('message', handleWindowMessage);
}

