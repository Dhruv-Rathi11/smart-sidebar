import { defineBackground } from 'wxt/sandbox';
import {
  GlobalMediaState,
  MediaState,
  PomodoroMode,
  SESSION_KEYS,
  TabMediaState,
} from '@slimbar/shared';
import { ALARM_NAMES, setupPeriodicAlarms } from '../lib/alarms';
import { getPomodoro, setPomodoro } from '../lib/storage';

export default defineBackground(() => {
  // In-memory cache for fast lookups while worker is alive, backed by chrome.storage.session
  let activeMediaTabId: number | null = null;
  const tabMediaMap = new Map<number, MediaState>();

  async function persistMediaState() {
    try {
      const serialized = Array.from(tabMediaMap.values());
      await chrome.storage.session.set({
        [SESSION_KEYS.TAB_MEDIA_STATES]: serialized,
        [SESSION_KEYS.ACTIVE_MEDIA_TAB]: activeMediaTabId,
      });
    } catch {
      // Session storage may be unavailable in some contexts
    }
  }

  async function restoreMediaState() {
    try {
      const raw = await chrome.storage.session.get([
        SESSION_KEYS.TAB_MEDIA_STATES,
        SESSION_KEYS.ACTIVE_MEDIA_TAB,
      ]);
      if (raw[SESSION_KEYS.TAB_MEDIA_STATES]) {
        const list: MediaState[] = raw[SESSION_KEYS.TAB_MEDIA_STATES];
        tabMediaMap.clear();
        for (const item of list) {
          tabMediaMap.set(item.tabId, item);
        }
      }
      if (raw[SESSION_KEYS.ACTIVE_MEDIA_TAB]) {
        activeMediaTabId = raw[SESSION_KEYS.ACTIVE_MEDIA_TAB];
      }
    } catch (_err) {
      // Session storage may be unavailable in some contexts
    }
  }

  function getActiveMediaState(): MediaState | null {
    if (activeMediaTabId && tabMediaMap.has(activeMediaTabId)) {
      return tabMediaMap.get(activeMediaTabId)!;
    }
    // Return first available media tab if any
    const first = tabMediaMap.values().next().value;
    return first || null;
  }

  async function broadcastActiveMediaChanged() {
    const activeMedia = getActiveMediaState();
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs
          .sendMessage(tab.id, {
            type: 'ACTIVE_MEDIA_CHANGED',
            state: activeMedia,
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

      chrome.runtime.sendMessage({
        type: 'PLAY_CHIME',
        payload: { sound },
      }).catch(() => {});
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

  // Alarm Listener
  chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === ALARM_NAMES.POMODORO) {
      const pomodoro = await getPomodoro();
      const nextMode: PomodoroMode = pomodoro.mode === 'work' ? 'shortBreak' : 'work';
      const updated = {
        ...pomodoro,
        mode: nextMode,
        startedAt: null,
        pausedRemainingMs: null,
        completedToday: pomodoro.mode === 'work' ? pomodoro.completedToday + 1 : pomodoro.completedToday,
      };
      await setPomodoro(updated);

      // Audio chime
      await playChimeViaOffscreen('pomodoro-complete');

      // Notification
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon-128.png',
        title: 'SlimBar Focus',
        message: pomodoro.mode === 'work' ? 'Great focus session! Time for a short break.' : 'Break finished! Ready to focus?',
        priority: 2,
      });
    }
  });

  // Keyboard Commands
  if (chrome.commands?.onCommand) {
    chrome.commands.onCommand.addListener(async (command) => {
      if (command === 'toggle-bar') {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id) {
          chrome.tabs.sendMessage(activeTab.id, { type: 'TOGGLE_SIDEBAR_VISIBILITY' }).catch(() => {});
        }
      } else if (command === 'pomodoro-toggle') {
        const pomodoro = await getPomodoro();
        if (pomodoro.startedAt) {
          // Pause
          const elapsed = Date.now() - pomodoro.startedAt;
          const left = Math.max(0, pomodoro.durationMs - elapsed);
          await setPomodoro({ ...pomodoro, startedAt: null, pausedRemainingMs: left });
          await chrome.alarms.clear(ALARM_NAMES.POMODORO);
        } else {
          // Start
          const duration = pomodoro.pausedRemainingMs ?? pomodoro.durationMs;
          await setPomodoro({ ...pomodoro, startedAt: Date.now(), durationMs: duration, pausedRemainingMs: null });
          chrome.alarms.create(ALARM_NAMES.POMODORO, { when: Date.now() + duration });
        }
      } else if (command === 'toggle-play') {
        if (activeMediaTabId) {
          chrome.tabs.sendMessage(activeMediaTabId, {
            type: 'EXECUTE_MEDIA_COMMAND',
            payload: { type: 'TOGGLE_PLAY' },
          }).catch(() => {});
        }
      }
    });
  }

  // Message Dispatcher
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return;

    // 1. Unified MEDIA_UPDATE (from content/media.ts)
    if (message.type === 'MEDIA_UPDATE' && sender.tab?.id) {
      const tabId = sender.tab.id;
      const mediaState: MediaState = {
        tabId,
        ...message.state,
      };

      tabMediaMap.set(tabId, mediaState);
      if (mediaState.playing) {
        activeMediaTabId = tabId;
      }

      console.log(
        '[SlimBar ServiceWorker] Media update from tab',
        tabId,
        mediaState.title,
        mediaState.artist,
        mediaState.playing
      );

      persistMediaState();
      broadcastActiveMediaChanged();
      sendResponse({ success: true });
      return true;
    }

    // 2. Tab media gone (no elements or navigation)
    if (message.type === 'MEDIA_GONE' && sender.tab?.id) {
      const tabId = sender.tab.id;
      console.log('[SlimBar ServiceWorker] Media gone from tab', tabId);
      tabMediaMap.delete(tabId);
      if (activeMediaTabId === tabId) {
        activeMediaTabId = null;
        for (const [id, s] of tabMediaMap.entries()) {
          if (s.playing) {
            activeMediaTabId = id;
            break;
          }
        }
        if (!activeMediaTabId && tabMediaMap.size > 0) {
          activeMediaTabId = tabMediaMap.keys().next().value ?? null;
        }
      }
      persistMediaState();
      broadcastActiveMediaChanged();
      sendResponse({ success: true });
      return true;
    }

    // 3. GET_ACTIVE_MEDIA query
    if (message.type === 'GET_ACTIVE_MEDIA') {
      sendResponse(getActiveMediaState());
      return true;
    }

    // 4. MEDIA_COMMAND
    if (message.type === 'MEDIA_COMMAND') {
      const targetTabId = message.tabId || activeMediaTabId;
      if (targetTabId) {
        chrome.tabs.sendMessage(targetTabId, message).then(sendResponse).catch(() => {
          sendResponse({ success: false });
        });
        return true;
      }
      sendResponse({ success: false, reason: 'No active media tab' });
      return true;
    }

    // 5. FOCUS_TAB
    if (message.type === 'FOCUS_TAB' || message.type === 'FOCUS_MEDIA_TAB') {
      const targetTabId = message.tabId || message.payload?.tabId || activeMediaTabId;
      if (targetTabId) {
        chrome.tabs.get(targetTabId, (tab) => {
          if (tab) {
            chrome.tabs.update(targetTabId, { active: true });
            if (tab.windowId) {
              chrome.windows.update(tab.windowId, { focused: true });
            }
          }
        });
      }
      sendResponse({ success: true });
      return true;
    }

    // 6. Legacy compatibility for TAB_MEDIA_UPDATE
    if (message.type === 'TAB_MEDIA_UPDATE' && sender.tab?.id) {
      const tabId = sender.tab.id;
      const mediaState: MediaState = {
        tabId,
        site: 'generic',
        title: message.payload.track?.title ?? null,
        artist: message.payload.track?.artist ?? null,
        artwork: message.payload.track?.artworkUrl ?? null,
        playing: message.payload.track?.isPlaying ?? false,
        volume: message.payload.track?.volume ?? 1,
        currentTime: message.payload.track?.currentTime ?? 0,
        duration: message.payload.track?.duration ?? 0,
        updatedAt: Date.now(),
        lastPlayedAt: message.payload.track?.isPlaying ? Date.now() : 0,
      };

      tabMediaMap.set(tabId, mediaState);
      if (mediaState.playing) {
        activeMediaTabId = tabId;
      }
      persistMediaState();
      broadcastActiveMediaChanged();
      sendResponse({ success: true });
      return true;
    }

    if (message.type === 'PLAY_CHIME') {
      playChimeViaOffscreen(message.payload?.sound || 'tick');
      sendResponse({ success: true });
      return true;
    }
  });

  // Clean up disconnected tabs
  chrome.tabs.onRemoved.addListener((tabId) => {
    if (tabMediaMap.has(tabId)) {
      tabMediaMap.delete(tabId);
      if (activeMediaTabId === tabId) {
        const remaining = Array.from(tabMediaMap.keys());
        activeMediaTabId = remaining[0] ?? null;
      }
      persistMediaState();
      broadcastActiveMediaChanged();
    }
  });

  // Initial restore
  restoreMediaState();
});
