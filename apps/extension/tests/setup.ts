import { vi } from 'vitest';

const globalOnChangedListeners = new Set<(changes: any, areaName: string) => void>();

function createStorageArea(areaName: string) {
  const store = new Map<string, any>();
  const areaOnChangedListeners = new Set<(changes: any) => void>();

  return {
    get: async (keys?: any) => {
      if (!keys) return Object.fromEntries(store);
      if (typeof keys === 'string') return { [keys]: store.get(keys) };
      if (Array.isArray(keys)) {
        const res: Record<string, any> = {};
        for (const k of keys) res[k] = store.get(k);
        return res;
      }
      if (typeof keys === 'object') {
        const res: Record<string, any> = { ...keys };
        for (const k of Object.keys(keys)) {
          if (store.has(k)) res[k] = store.get(k);
        }
        return res;
      }
      return {};
    },
    set: async (items: Record<string, any>) => {
      const changes: Record<string, { oldValue: any; newValue: any }> = {};
      for (const [k, v] of Object.entries(items)) {
        const oldValue = store.get(k);
        store.set(k, v);
        changes[k] = { oldValue, newValue: v };
      }
      for (const fn of globalOnChangedListeners) {
        fn(changes, areaName);
      }
      for (const fn of areaOnChangedListeners) {
        fn(changes);
      }
    },
    remove: async (keys: any) => {
      const arr = Array.isArray(keys) ? keys : [keys];
      const changes: Record<string, { oldValue: any; newValue: any }> = {};
      for (const k of arr) {
        const oldValue = store.get(k);
        store.delete(k);
        changes[k] = { oldValue, newValue: undefined };
      }
      for (const fn of globalOnChangedListeners) {
        fn(changes, areaName);
      }
      for (const fn of areaOnChangedListeners) {
        fn(changes);
      }
    },
    clear: async () => {
      const changes: Record<string, { oldValue: any; newValue: any }> = {};
      for (const [k, v] of store.entries()) {
        changes[k] = { oldValue: v, newValue: undefined };
      }
      store.clear();
      for (const fn of globalOnChangedListeners) {
        fn(changes, areaName);
      }
      for (const fn of areaOnChangedListeners) {
        fn(changes);
      }
    },
    onChanged: {
      addListener: (fn: any) => areaOnChangedListeners.add(fn),
      removeListener: (fn: any) => areaOnChangedListeners.delete(fn),
      hasListener: (fn: any) => areaOnChangedListeners.has(fn),
    },
  };
}

// Alarms mock
const alarmListeners = new Set<(alarm: { name: string; scheduledTime?: number }) => void>();
const alarmsMap = new Map<string, { name: string; scheduledTime: number; periodInMinutes?: number }>();

export const mockAlarms = {
  create: vi.fn((name: string, alarmInfo?: any) => {
    let scheduledTime = Date.now();
    if (alarmInfo?.when) {
      scheduledTime = alarmInfo.when;
    } else if (alarmInfo?.delayInMinutes) {
      scheduledTime = Date.now() + alarmInfo.delayInMinutes * 60000;
    }
    alarmsMap.set(name, { name, scheduledTime, periodInMinutes: alarmInfo?.periodInMinutes });
  }),
  clear: vi.fn(async (name: string) => {
    const existed = alarmsMap.has(name);
    alarmsMap.delete(name);
    return existed;
  }),
  clearAll: vi.fn(async () => {
    const count = alarmsMap.size;
    alarmsMap.clear();
    return count > 0;
  }),
  get: vi.fn(async (name: string) => alarmsMap.get(name)),
  getAll: vi.fn(async () => Array.from(alarmsMap.values())),
  onAlarm: {
    addListener: (fn: any) => alarmListeners.add(fn),
    removeListener: (fn: any) => alarmListeners.delete(fn),
    trigger: async (name: string) => {
      const alarm = alarmsMap.get(name) || { name, scheduledTime: Date.now() };
      for (const fn of alarmListeners) {
        await fn(alarm);
      }
    },
  },
};

// Notifications mock
export const mockNotifications = {
  create: vi.fn((options: any, callback?: any) => {
    const id = 'notif-' + Math.random().toString(36).slice(2);
    if (callback) callback(id);
    return Promise.resolve(id);
  }),
  clear: vi.fn((id: string, callback?: any) => {
    if (callback) callback(true);
    return Promise.resolve(true);
  }),
};

// Offscreen mock
let offscreenDocOpen = false;
export const mockOffscreen = {
  createDocument: vi.fn(async () => {
    offscreenDocOpen = true;
  }),
  closeDocument: vi.fn(async () => {
    offscreenDocOpen = false;
  }),
  Reason: {
    AUDIO_PLAYBACK: 'AUDIO_PLAYBACK',
  },
};

// Commands mock
const commandListeners = new Set<(command: string) => void>();
export const mockCommands = {
  onCommand: {
    addListener: (fn: any) => commandListeners.add(fn),
    removeListener: (fn: any) => commandListeners.delete(fn),
    trigger: async (command: string) => {
      for (const fn of commandListeners) {
        await fn(command);
      }
    },
  },
};

const messageListeners = new Set<any>();

// Identity mock
let mockCachedToken: string | null = 'test-token-12345';
export const mockIdentity = {
  getAuthToken: vi.fn((details: any, callback: any) => {
    if (callback) callback(mockCachedToken);
    return Promise.resolve(mockCachedToken);
  }),
  removeCachedAuthToken: vi.fn((details: any, callback?: any) => {
    if (mockCachedToken === details.token) {
      mockCachedToken = null;
    }
    if (callback) callback();
    return Promise.resolve();
  }),
  clearAllCachedAuthTokens: vi.fn((callback?: any) => {
    mockCachedToken = null;
    if (callback) callback();
    return Promise.resolve();
  }),
  setMockToken: (token: string | null) => {
    mockCachedToken = token;
  },
};

// Permissions mock
const grantedOrigins = new Set<string>(['https://api.github.com/*']);
export const mockPermissions = {
  contains: vi.fn(async (details: any) => {
    if (details?.origins) {
      return details.origins.every((o: string) => grantedOrigins.has(o));
    }
    return true;
  }),
  request: vi.fn(async (details: any) => {
    if (details?.origins) {
      details.origins.forEach((o: string) => grantedOrigins.add(o));
    }
    return true;
  }),
  remove: vi.fn(async (details: any) => {
    if (details?.origins) {
      details.origins.forEach((o: string) => grantedOrigins.delete(o));
    }
    return true;
  }),
  setGranted: (origin: string, granted: boolean) => {
    if (granted) grantedOrigins.add(origin);
    else grantedOrigins.delete(origin);
  },
};

export const mockBrowser: any = {
  runtime: {
    id: 'test-extension-id',
    getURL: (path: string) => `chrome-extension://test-extension-id/${path}`,
    sendMessage: vi.fn(async (msg: any) => {
      for (const fn of messageListeners) {
        fn(msg, {}, () => {});
      }
    }),
    onMessage: {
      addListener: (fn: any) => messageListeners.add(fn),
      removeListener: (fn: any) => messageListeners.delete(fn),
    },
    getContexts: vi.fn(async (filter?: any) => {
      if (offscreenDocOpen && filter?.contextTypes?.includes('OFFSCREEN_DOCUMENT')) {
        return [{ contextType: 'OFFSCREEN_DOCUMENT' }];
      }
      return [];
    }),
    ContextType: {
      OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT',
    },
  },
  alarms: mockAlarms,
  notifications: mockNotifications,
  offscreen: mockOffscreen,
  commands: mockCommands,
  identity: mockIdentity,
  permissions: mockPermissions,
  tabs: {
    query: vi.fn(async () => [{ id: 1, active: true, currentWindow: true }]),
    get: vi.fn(async (id: number) => ({ id, windowId: 1, active: true })),
    update: vi.fn(async (id: number, info: any) => ({ id, ...info })),
    sendMessage: vi.fn(async () => ({ success: true })),
    onRemoved: { addListener: vi.fn(), removeListener: vi.fn() },
  },
  windows: {
    update: vi.fn(async () => {}),
  },
  storage: {
    local: createStorageArea('local'),
    sync: createStorageArea('sync'),
    session: createStorageArea('session'),
    managed: createStorageArea('managed'),
    onChanged: {
      addListener: (fn: any) => globalOnChangedListeners.add(fn),
      removeListener: (fn: any) => globalOnChangedListeners.delete(fn),
      hasListener: (fn: any) => globalOnChangedListeners.has(fn),
    },
  },
};

(globalThis as any).chrome = mockBrowser;
Object.defineProperty(globalThis, 'browser', {
  get() {
    return (globalThis as any).chrome || mockBrowser;
  },
  set(val) {
    (globalThis as any).chrome = val;
  },
  configurable: true,
});

import { setActiveStoragePort, setActiveSchedulerPort } from '@slimbar/ui';
import { ChromeStoragePort, ChromeSchedulerPort } from '../src/platform';

setActiveStoragePort(new ChromeStoragePort());
setActiveSchedulerPort(new ChromeSchedulerPort());

import { TextEncoder as NodeTextEncoder, TextDecoder as NodeTextDecoder } from 'node:util';
import nodeCrypto from 'node:crypto';

// Ensure global Uint8Array and WebCrypto consistency across JSDOM realm
const NodeUint8Array = new NodeTextEncoder().encode('').constructor;

globalThis.TextEncoder = NodeTextEncoder as any;
globalThis.TextDecoder = NodeTextDecoder as any;
globalThis.Uint8Array = NodeUint8Array as any;

if (typeof window !== 'undefined') {
  (window as any).TextEncoder = NodeTextEncoder;
  (window as any).TextDecoder = NodeTextDecoder;
  (window as any).Uint8Array = NodeUint8Array;
  if (!window.crypto || !window.crypto.subtle) {
    (window as any).crypto = (nodeCrypto as any).webcrypto || nodeCrypto;
  }
}

