import { defineBackground } from 'wxt/sandbox';
import {
  GlobalMediaState,
  MediaCommand,
  PomodoroMode,
  SESSION_KEYS,
  STORAGE_KEYS,
  TabMediaState,
} from '@slimbar/shared';
import { ALARM_NAMES, setupPeriodicAlarms } from '../lib/alarms';
import { getPomodoro, setPomodoro } from '../lib/storage';

export default defineBackground(() => {
  // In-memory cache for fast lookups while worker is alive, backed by chrome.storage.session
  let activeMediaTabId: number | null = null;
  const tabMediaMap = new Map<number, TabMediaState>();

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
        const list: TabMediaState[] = raw[SESSION_KEYS.TAB_MEDIA_STATES];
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

  function getGlobalMediaState(): GlobalMediaState {
    const tabsWithMedia = Array.from(tabMediaMap.values());
    const activeTab = activeMediaTabId ? tabMediaMap.get(activeMediaTabId) : null;

    return {
      activeTabId: activeMediaTabId,
      activeTrack: activeTab ? activeTab.track : (tabsWithMedia[0]?.track || null),
      tabsWithMedia,
    };
  }

  async function broadcastMediaUpdate() {
    const state = getGlobalMediaState();
    const tabs = await chrome.tabs.query({});
    for (const tab of tabs) {
      if (tab.id) {
        chrome.tabs.sendMessage(tab.id, {
          type: 'GLOBAL_MEDIA_STATE_CHANGED',
          payload: state,
        }).catch(() => {});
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

    if (message.type === 'TAB_MEDIA_UPDATE' && sender.tab?.id) {
      const tabId = sender.tab.id;
      const mediaUpdate: TabMediaState = {
        tabId,
        adapterName: message.payload.adapterName,
        track: message.payload.track,
        lastUpdated: Date.now(),
      };

      tabMediaMap.set(tabId, mediaUpdate);
      if (message.payload.track.isPlaying) {
        activeMediaTabId = tabId;
      }

      persistMediaState();
      broadcastMediaUpdate();
      sendResponse({ success: true });
      return true;
    }

    if (message.type === 'GET_GLOBAL_MEDIA_STATE') {
      sendResponse(getGlobalMediaState());
      return true;
    }

    if (message.type === 'EXECUTE_MEDIA_COMMAND') {
      const targetTabId = activeMediaTabId;
      if (targetTabId) {
        chrome.tabs.sendMessage(targetTabId, message).then(sendResponse).catch(() => {
          sendResponse({ success: false });
        });
        return true;
      }
      sendResponse({ success: false, reason: 'No active media tab' });
      return true;
    }

    if (message.type === 'FOCUS_MEDIA_TAB') {
      const targetTabId = message.payload?.tabId || activeMediaTabId;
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
      broadcastMediaUpdate();
    }
  });

  // Initial restore
  restoreMediaState();
});
