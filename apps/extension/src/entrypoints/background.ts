import { defineBackground } from 'wxt/sandbox';
import { MediaState, PomodoroMode } from '@slimbar/shared';
import { ALARM_NAMES, clearPomodoroAlarm, schedulePomodoroAlarm, setupPeriodicAlarms } from '../lib/alarms';
import { getPomodoro, setPomodoro, getSettings } from '../lib/storage';
import { pickActive } from '../lib/media-hub';
import {
  completeSession,
  pauseTimer,
  startTimer,
  refreshLicense,
  flushMetrics,
  recordPomodoroCompleted,
} from '@slimbar/ui';
import { disconnectCalendar, fetchTodayEvents, getToken } from '../lib/calendar';
import { getManifestOAuthClientId, isGoogleClientIdConfigured } from '../config/oauth';
import { syncLayout } from '../lib/sync';

const ALLOWED_BG_FETCH_HOSTS = new Set([
  'api.github.com',
  'leetcode.com',
  'www.leetcode.com',
  'leetcode-stats-api.herokuapp.com',
]);

export async function handleBackgroundHttpFetch(message: {
  url?: unknown;
  method?: unknown;
  headers?: unknown;
  body?: unknown;
}): Promise<{
  ok: boolean;
  status?: number;
  statusText?: string;
  headers?: Record<string, string>;
  body?: string;
  networkError?: boolean;
  message?: string;
}> {
  if (typeof message.url !== 'string') {
    return { ok: false, networkError: true, message: 'Invalid URL' };
  }

  let parsed: URL;
  try {
    parsed = new URL(message.url);
  } catch {
    return { ok: false, networkError: true, message: 'Malformed URL' };
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_BG_FETCH_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      ok: false,
      networkError: true,
      message: `Blocked outbound request to disallowed host: ${parsed.hostname}`,
    };
  }

  const method = message.method === 'POST' ? 'POST' : 'GET';
  const safeHeaders: Record<string, string> = {};
  if (message.headers && typeof message.headers === 'object' && !Array.isArray(message.headers)) {
    for (const [k, v] of Object.entries(message.headers as Record<string, unknown>)) {
      if (typeof v === 'string' && k.length <= 100 && v.length <= 2048) {
        safeHeaders[k] = v;
      }
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(parsed.href, {
      method,
      headers: safeHeaders,
      body: method === 'POST' && typeof message.body === 'string' ? message.body : undefined,
      signal: controller.signal,
    });

    const bodyText = await res.text();
    const selectedHeaders: Record<string, string> = {};
    for (const key of ['content-type', 'x-ratelimit-remaining', 'x-ratelimit-reset', 'retry-after']) {
      const val = res.headers.get(key);
      if (val !== null) selectedHeaders[key] = val;
    }

    return {
      ok: true,
      status: res.status,
      statusText: res.statusText,
      headers: selectedHeaders,
      body: bodyText,
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      networkError: true,
      message: isAbort ? 'Request timed out' : err?.message || 'Network request failed',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export const KEY = 'mediaByTab';

declare const browser: any;

// Storage session helpers: prefer native chrome.storage.session because webextension-polyfill
// does not wrap storage.session in MV3 builds.
const getSessionStorage = () => {
  if (typeof chrome !== 'undefined' && chrome.storage?.session) {
    return chrome.storage.session;
  }
  if (typeof browser !== 'undefined' && browser?.storage?.session) {
    return browser.storage.session;
  }
  return undefined;
};

export const load = async (): Promise<Record<number, MediaState>> => {
  try {
    const sess = getSessionStorage();
    if (!sess) return {};
    const data = await sess.get(KEY);
    return data?.[KEY] ?? {};
  } catch {
    return {};
  }
};

export const save = async (m: Record<number, MediaState>): Promise<void> => {
  try {
    const sess = getSessionStorage();
    if (!sess) return;
    await sess.set({ [KEY]: m });
  } catch {
    // Session storage may be unavailable in restricted environments
  }
};

/**
 * Offscreen Document Helper for audio chime.
 * Checks for existing offscreen document, creates one if missing, and sends PLAY_SOUND.
 */
export async function playSound(): Promise<void> {
  const api: any = typeof chrome !== 'undefined' && chrome.offscreen ? chrome : (typeof browser !== 'undefined' ? browser : chrome);
  try {
    const has =
      typeof api?.runtime?.getContexts === 'function'
        ? (
            await api.runtime.getContexts({
              contextTypes: ['OFFSCREEN_DOCUMENT'],
            })
          ).length > 0
        : false;

    if (!has && api?.offscreen?.createDocument) {
      await api.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['AUDIO_PLAYBACK'],
        justification: 'Play Pomodoro end sound',
      });
    }

    api?.runtime?.sendMessage?.({ type: 'PLAY_SOUND' })?.catch?.(() => {});
  } catch (err) {
    console.warn('[SlimBar] Failed to play sound via offscreen:', err);
  }
}

/**
 * Background startup check: if Pomodoro was running while worker died / browser closed,
 * check if it completed while closed and handle appropriately.
 */
export async function checkStartupPomodoro(): Promise<void> {
  try {
    const pomodoro = await getPomodoro();
    if (pomodoro && pomodoro.startedAt !== null) {
      const now = Date.now();
      const endTime = pomodoro.startedAt + pomodoro.durationMs;
      if (now >= endTime) {
        // Completed while closed!
        const settings = await getSettings();
        const updated = completeSession(pomodoro, settings, endTime);
        await setPomodoro(updated);
        await playSound();
        chrome.notifications.create({
          type: 'basic',
          iconUrl: 'icons/icon-128.png',
          title: 'SlimBar Pomodoro',
          message:
            pomodoro.mode === 'work'
              ? 'Focus session completed while closed!'
              : 'Break completed while closed!',
          priority: 2,
        });
        if (settings.autoCycle) {
          await schedulePomodoroAlarm(updated.durationMs);
        }
      } else {
        // Still running! Ensure alarm exists for the remaining time
        await schedulePomodoroAlarm(endTime - now);
      }
    }
  } catch (err) {
    console.warn('[SlimBar] Startup pomodoro check error:', err);
  }
}

/**
 * Background calendar refresh: fetches today's Google Calendar events if authenticated.
 */
export async function refreshCalendarEvents(): Promise<void> {
  try {
    const token = await getToken(false);
    if (token) {
      await fetchTodayEvents(token);
    }
  } catch (err) {
    console.warn('[SlimBar] Background calendar refresh error:', err);
  }
}

export default defineBackground(() => {
  let lastBroadcastDigest: string | null = null;

  /**
   * Broadcast ACTIVE_MEDIA_CHANGED to all tabs, throttled
   * Skip if title/artist/playing/tabId unchanged
   */
  async function broadcastActiveMedia(mediaMap?: Record<number, MediaState>): Promise<void> {
    const media = mediaMap ?? (await load());
    const active = pickActive(media);

    const digest = active
      ? `${active.sourceAppId}|${active.title}|${active.artist}|${active.playing}`
      : 'none';

    if (lastBroadcastDigest === digest) {
      return;
    }
    lastBroadcastDigest = digest;

    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs
          .sendMessage(tab.id, {
            type: 'ACTIVE_MEDIA_CHANGED',
            state: active,
          })
          .catch(() => {});
      }
    }
  }

  // Service Worker Initialization
  chrome.runtime.onInstalled.addListener(async (details) => {
    if (details.reason === 'install') {
      setupPeriodicAlarms();
      // Launch 3-screen interactive onboarding on first install (skip in automated test runners)
      if (typeof navigator === 'undefined' || !navigator.webdriver) {
        chrome.tabs
          .create({
            url: chrome.runtime.getURL('onboarding.html'),
          })
          .catch(() => {});
      }
    }
  });

  // Action Click: clicking toolbar pin icon toggles SlimBar on active tab
  if (chrome.action?.onClicked) {
    chrome.action.onClicked.addListener(async (tab) => {
      if (tab?.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'TOGGLE_BAR' }).catch(() => {});
      }
    });
  }

  // Check if pomodoro was running before worker was suspended or browser restarted
  checkStartupPomodoro();

  // Background startup: refresh calendar events
  refreshCalendarEvents();

  // Alarms: media-gc, pomodoro, calendar-refresh
  chrome.alarms.onAlarm.addListener(async (alarm) => {
    // 1. Alarm 'media-gc' every 1 min removes entries not updated for 60s and not playing
    if (alarm.name === ALARM_NAMES.MEDIA_GC || alarm.name === 'media-gc') {
      const media = await load();
      const now = Date.now();
      let changed = false;

      for (const [idStr, state] of Object.entries(media)) {
        const id = Number(idStr);
        if (!state.playing && now - state.updatedAt > 60000) {
          delete media[id];
          changed = true;
        }
      }

      if (changed) {
        await save(media);
        await broadcastActiveMedia(media);
      }
    }

    // 2. Pomodoro Alarm ('pomodoro-end', ALARM_NAMES.POMODORO, legacy)
    if (
      alarm.name === ALARM_NAMES.POMODORO ||
      alarm.name === 'pomodoro-end' ||
      alarm.name === ALARM_NAMES.POMODORO_LEGACY
    ) {
      const pomodoro = await getPomodoro();
      const settings = await getSettings();
      const prevMode = pomodoro.mode;
      const updated = completeSession(pomodoro, settings);
      await setPomodoro(updated);

      await playSound();

      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: 'SlimBar Focus',
        message:
          prevMode === 'work'
            ? 'Great focus session! Time for a break.'
            : 'Break finished! Ready to focus?',
        priority: 2,
      });

      if (prevMode === 'work') {
        recordPomodoroCompleted().catch(() => {});
      }

      if (settings.autoCycle) {
        await schedulePomodoroAlarm(updated.durationMs);
      }
    }

    // 3. Calendar Poll Alarm ('calendar-refresh' every 15 min)
    if (
      alarm.name === ALARM_NAMES.CALENDAR_POLL ||
      alarm.name === 'calendar-refresh' ||
      alarm.name === ALARM_NAMES.CALENDAR_POLL_LEGACY
    ) {
      await refreshCalendarEvents();
    }

    // 4. License Refresh Alarm ('license-refresh' every 24h)
    if (
      alarm.name === 'license-refresh' ||
      alarm.name === ALARM_NAMES.LICENSE_REFRESH ||
      alarm.name === ALARM_NAMES.LICENSE_CHECK
    ) {
      await refreshLicense();
    }

    // 5. Cloud Sync Alarm ('sync-layout' every 30 min)
    if (alarm.name === 'sync-layout' || alarm.name === ALARM_NAMES.SYNC_LAYOUT) {
      await syncLayout().catch(() => {});
    }

    // 6. Daily Anonymous Metrics Flush Alarm ('metrics-flush' every 24h)
    if (alarm.name === 'metrics-flush' || alarm.name === ALARM_NAMES.METRICS_FLUSH) {
      await flushMetrics().catch(() => {});
    }
  });

  // Keyboard Commands
  if (chrome.commands?.onCommand) {
    chrome.commands.onCommand.addListener(async (command) => {
      // commands.onCommand 'toggle-bar' -> send TOGGLE_BAR to the active tab
      if (command === 'toggle-bar') {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id) {
          chrome.tabs.sendMessage(activeTab.id, { type: 'TOGGLE_BAR' }).catch(() => {});
        }
      } else if (command === 'pomodoro-toggle') {
        const pomodoro = await getPomodoro();
        if (pomodoro.startedAt !== null) {
          // Pause
          const paused = pauseTimer(pomodoro);
          await setPomodoro(paused);
          await clearPomodoroAlarm();
        } else {
          // Start / Resume
          const { nextState, durationMs } = startTimer(pomodoro);
          await setPomodoro(nextState);
          await schedulePomodoroAlarm(durationMs);
        }
      }
    });
  }

  // Message Dispatcher
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return;

    // 1. MEDIA_UPDATE (store with sender.tab.id, broadcast)
    if (message.type === 'MEDIA_UPDATE' && sender.tab?.id) {
      const tabId = sender.tab.id;
      const state: MediaState = {
        sourceAppId: String(tabId),
        sourceAppName: message.state?.sourceAppName ?? 'Browser Tab',
        ...message.state,
      };

      (async () => {
        const media = await load();
        media[tabId] = state;
        await save(media);
        await broadcastActiveMedia(media);
        sendResponse({ success: true });
      })();
      return true;
    }

    // 2. MEDIA_GONE (delete, broadcast)
    if (message.type === 'MEDIA_GONE' && sender.tab?.id) {
      const tabId = sender.tab.id;
      (async () => {
        const media = await load();
        if (media[tabId]) {
          delete media[tabId];
          await save(media);
          await broadcastActiveMedia(media);
        }
        sendResponse({ success: true });
      })();
      return true;
    }

    // 3. GET_ACTIVE_MEDIA (respond with pickActive)
    if (message.type === 'GET_ACTIVE_MEDIA') {
      load().then((media) => {
        sendResponse(pickActive(media));
      });
      return true;
    }

    // 4. WHO_AM_I (respond sender.tab.id)
    if (message.type === 'WHO_AM_I') {
      sendResponse(sender.tab?.id ?? null);
      return true;
    }

    // 5. MEDIA_COMMAND (forward via tabs.sendMessage)
    if (message.type === 'MEDIA_COMMAND') {
      (async () => {
        let targetTabId = message.tabId || (message.sourceAppId ? Number(message.sourceAppId) : 0);
        if (!targetTabId) {
          const media = await load();
          const active = pickActive(media);
          targetTabId = (active as any)?.tabId ?? (active?.sourceAppId ? Number(active.sourceAppId) : 0);
        }

        if (targetTabId) {
          try {
            const res = await chrome.tabs.sendMessage(targetTabId, message);
            sendResponse(res);
          } catch {
            sendResponse({ success: false });
          }
        } else {
          sendResponse({ success: false, reason: 'No active media tab' });
        }
      })();
      return true;
    }

    // 6. FOCUS_TAB (tabs.update active + windows.update focused)
    if (message.type === 'FOCUS_TAB' || message.type === 'FOCUS_MEDIA_TAB') {
      (async () => {
        let targetTabId =
          message.tabId ||
          message.payload?.tabId ||
          (message.sourceAppId ? Number(message.sourceAppId) : 0) ||
          (message.payload?.sourceAppId ? Number(message.payload.sourceAppId) : 0);
        if (!targetTabId) {
          const media = await load();
          const active = pickActive(media);
          targetTabId = (active as any)?.tabId ?? (active?.sourceAppId ? Number(active.sourceAppId) : 0);
        }

        if (targetTabId) {
          try {
            const tab = await chrome.tabs.get(targetTabId);
            await chrome.tabs.update(targetTabId, { active: true });
            if (tab.windowId) {
              await chrome.windows.update(tab.windowId, { focused: true });
            }
            sendResponse({ success: true });
          } catch {
            sendResponse({ success: false });
          }
        } else {
          sendResponse({ success: false });
        }
      })();
      return true;
    }

    // 7. TOGGLE_BAR
    if (message.type === 'TOGGLE_BAR') {
      (async () => {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id) {
          chrome.tabs.sendMessage(activeTab.id, { type: 'TOGGLE_BAR' }).catch(() => {});
        }
        sendResponse({ success: true });
      })();
      return true;
    }

    // 8. PLAY_SOUND / PLAY_CHIME
    if (message.type === 'PLAY_SOUND' || message.type === 'PLAY_CHIME') {
      playSound().catch(() => {});
      sendResponse({ success: true });
      return true;
    }

    // 9. CONNECT_CALENDAR
    if (message.type === 'CONNECT_CALENDAR') {
      (async () => {
        try {
          if (!isGoogleClientIdConfigured(getManifestOAuthClientId())) {
            sendResponse({
              success: false,
              notConfigured: true,
              error: 'Calendar not configured (placeholder OAuth client ID). See SETUP.md.',
            });
            return;
          }
          const token = await getToken(true);
          if (token) {
            await fetchTodayEvents(token);
            sendResponse({ success: true });
          } else {
            sendResponse({ success: false, error: 'Authorization was cancelled or failed' });
          }
        } catch (err: any) {
          sendResponse({ success: false, error: err?.message || 'Connection error' });
        }
      })();
      return true;
    }

    // 10. REFRESH_CALENDAR
    if (message.type === 'REFRESH_CALENDAR') {
      (async () => {
        try {
          await refreshCalendarEvents();
          sendResponse({ success: true });
        } catch (err: any) {
          sendResponse({ success: false, error: err?.message });
        }
      })();
      return true;
    }

    // 11. DISCONNECT_CALENDAR
    if (message.type === 'DISCONNECT_CALENDAR') {
      (async () => {
        await disconnectCalendar();
        sendResponse({ success: true });
      })();
      return true;
    }

    // 12. SYNC_NOW (Manual or triggered sync)
    if (message.type === 'SYNC_NOW') {
      (async () => {
        const res = await syncLayout({ forceUpload: message.forceUpload });
        sendResponse(res);
      })();
      return true;
    }

    // 13. BG_HTTP_FETCH (Proxy GitHub/LeetCode API requests through service worker to avoid page CORS)
    if (message.type === 'BG_HTTP_FETCH') {
      (async () => {
        const res = await handleBackgroundHttpFetch(message);
        sendResponse(res);
      })();
      return true;
    }

    // 14. SCHEDULE_ALARM / CANCEL_ALARM (content scripts do not have direct access to chrome.alarms)
    if (message.type === 'SCHEDULE_ALARM' && typeof message.id === 'string' && typeof message.whenMs === 'number') {
      (async () => {
        try {
          if (message.id === ALARM_NAMES.POMODORO || message.id === 'pomodoro-end') {
            await clearPomodoroAlarm();
          }
          await chrome.alarms.create(message.id, { when: message.whenMs });
          sendResponse({ success: true });
        } catch (err: any) {
          sendResponse({ success: false, error: err?.message });
        }
      })();
      return true;
    }

    if (message.type === 'CANCEL_ALARM' && typeof message.id === 'string') {
      (async () => {
        try {
          if (message.id === ALARM_NAMES.POMODORO || message.id === 'pomodoro-end') {
            await clearPomodoroAlarm();
          } else {
            await chrome.alarms.clear(message.id);
          }
          sendResponse({ success: true });
        } catch (err: any) {
          sendResponse({ success: false, error: err?.message });
        }
      })();
      return true;
    }
  });

  // tabs.onRemoved deletes the entry
  chrome.tabs.onRemoved.addListener(async (tabId) => {
    const media = await load();
    if (media[tabId]) {
      delete media[tabId];
      await save(media);
      await broadcastActiveMedia(media);
    }
  });

  // Schedule background periodic alarms
  setupPeriodicAlarms();

  // Initial sync trigger on background startup
  syncLayout().catch((err) => {
    console.warn('[SlimBar] Startup sync failed:', err);
  });

  // Debounced sync trigger on storage change (5s debounce)
  let syncDebounceTimer: any = null;
  const triggerDebouncedSync = () => {
    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(() => {
      syncLayout().catch((err) => {
        console.warn('[SlimBar] Debounced storage sync failed:', err);
      });
    }, 5000);
  };

  if (chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'sync') {
        triggerDebouncedSync();
      } else if (areaName === 'local') {
        if (
          changes['local:counters'] ||
          changes['sync:settings'] ||
          changes['sync:layout']
        ) {
          triggerDebouncedSync();
        }
      }
    });
  }
});
