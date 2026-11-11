import { defineBackground } from 'wxt/sandbox';
import { MediaState, PomodoroMode } from '@slimbar/shared';
import { ALARM_NAMES, setupPeriodicAlarms } from '../lib/alarms';
import { getPomodoro, setPomodoro } from '../lib/storage';
import { pickActive } from '../lib/media-hub';

export const KEY = 'mediaByTab';

declare const browser: any;

// Storage session helpers (supports both browser.storage.session and chrome.storage.session)
const getSessionStorage = () =>
  (typeof browser !== 'undefined' ? (browser as any) : chrome).storage.session;

export const load = async (): Promise<Record<number, MediaState>> => {
  try {
    const data = await getSessionStorage().get(KEY);
    return data?.[KEY] ?? {};
  } catch {
    return {};
  }
};

export const save = async (m: Record<number, MediaState>): Promise<void> => {
  try {
    await getSessionStorage().set({ [KEY]: m });
  } catch {
    // Session storage may be unavailable in restricted environments
  }
};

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
      ? `${active.tabId}|${active.title}|${active.artist}|${active.playing}`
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

  // Offscreen Document Helper for audio chime
  async function playChimeViaOffscreen(sound: string) {
    try {
      const existing = await chrome.runtime.getContexts({
        contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
      });

      if (existing.length === 0) {
        await chrome.offscreen.createDocument({
          url: 'offscreen.html',
          reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
          justification: 'Playback of Pomodoro completion chimes and alerts',
        });
      }

      chrome.runtime
        .sendMessage({
          type: 'PLAY_CHIME',
          payload: { sound },
        })
        .catch(() => {});
    } catch (err) {
      console.warn('[SlimBar] Failed to play chime offscreen:', err);
    }
  }

  // Service Worker Initialization
  chrome.runtime.onInstalled.addListener(async (details) => {
    if (details.reason === 'install') {
      setupPeriodicAlarms();
    }
  });

  // Alarms: media-gc and pomodoro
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

    // 2. Pomodoro Alarm
    if (alarm.name === ALARM_NAMES.POMODORO) {
      const pomodoro = await getPomodoro();
      const nextMode: PomodoroMode = pomodoro.mode === 'work' ? 'shortBreak' : 'work';
      const updated = {
        ...pomodoro,
        mode: nextMode,
        startedAt: null,
        pausedRemainingMs: null,
        completedToday:
          pomodoro.mode === 'work' ? pomodoro.completedToday + 1 : pomodoro.completedToday,
      };
      await setPomodoro(updated);

      await playChimeViaOffscreen('pomodoro-complete');

      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: 'SlimBar Focus',
        message:
          pomodoro.mode === 'work'
            ? 'Great focus session! Time for a short break.'
            : 'Break finished! Ready to focus?',
        priority: 2,
      });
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
        if (pomodoro.startedAt) {
          const elapsed = Date.now() - pomodoro.startedAt;
          const left = Math.max(0, pomodoro.durationMs - elapsed);
          await setPomodoro({ ...pomodoro, startedAt: null, pausedRemainingMs: left });
          await chrome.alarms.clear(ALARM_NAMES.POMODORO);
        } else {
          const duration = pomodoro.pausedRemainingMs ?? pomodoro.durationMs;
          await setPomodoro({
            ...pomodoro,
            startedAt: Date.now(),
            durationMs: duration,
            pausedRemainingMs: null,
          });
          chrome.alarms.create(ALARM_NAMES.POMODORO, { when: Date.now() + duration });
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
        tabId,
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
        let targetTabId = message.tabId;
        if (!targetTabId) {
          const media = await load();
          const active = pickActive(media);
          targetTabId = active?.tabId ?? 0;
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
        let targetTabId = message.tabId || message.payload?.tabId;
        if (!targetTabId) {
          const media = await load();
          const active = pickActive(media);
          targetTabId = active?.tabId ?? 0;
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
      playChimeViaOffscreen(message.payload?.sound || 'tick');
      sendResponse({ success: true });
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
});
