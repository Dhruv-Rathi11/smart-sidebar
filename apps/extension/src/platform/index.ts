import type {
  StoragePort,
  SecretsPort,
  MediaPort,
  MediaCapabilities,
  MediaCmd,
  MediaState,
  NotifyPort,
  SchedulerPort,
  AuthPort,
  ShortcutPort,
  HttpPort,
  PlatformInfo,
} from '@slimbar/shared';
import type { PlatformPorts } from '@slimbar/ui';
import { getManifestOAuthClientId, isGoogleClientIdConfigured } from '../config/oauth';

declare const chrome: any;

const BG_PROXY_HOSTS = new Set([
  'api.github.com',
  'leetcode.com',
  'www.leetcode.com',
  'leetcode-stats-api.herokuapp.com',
]);

export class ChromeStoragePort implements StoragePort {
  private resolveKey(key: string): { area: any; cleanKey: string } {
    let cleanKey = key;
    let isSync = false;
    if (key.startsWith('sync:')) {
      isSync = true;
      cleanKey = key.slice(5);
    } else if (key.startsWith('local:')) {
      cleanKey = key.slice(6);
    }
    const area = isSync ? chrome.storage.sync : chrome.storage.local;
    return { area, cleanKey };
  }

  async get<T>(key: string): Promise<T | undefined> {
    if (typeof chrome === 'undefined' || !chrome.storage) return undefined;
    const { area, cleanKey } = this.resolveKey(key);
    return new Promise((resolve) => {
      let settled = false;
      const done = (val: any) => {
        if (!settled) {
          settled = true;
          resolve(val);
        }
      };
      try {
        const resPromise = area.get([key, cleanKey], (res: any) => {
          done(res ? (res[cleanKey] !== undefined ? res[cleanKey] : res[key]) : undefined);
        });
        if (resPromise && typeof resPromise.then === 'function') {
          resPromise
            .then((res: any) =>
              done(res ? (res[cleanKey] !== undefined ? res[cleanKey] : res[key]) : undefined)
            )
            .catch(() => done(undefined));
        }
      } catch {
        done(undefined);
      }
    });
  }

  async set<T>(key: string, value: T): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    const { area, cleanKey } = this.resolveKey(key);
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      try {
        const resPromise = area.set({ [cleanKey]: value, [key]: value }, () => done());
        if (resPromise && typeof resPromise.then === 'function') {
          resPromise.then(() => done()).catch(() => done());
        }
      } catch {
        done();
      }
    });
  }

  async remove(key: string): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    const { area, cleanKey } = this.resolveKey(key);
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      try {
        const resPromise = area.remove([key, cleanKey], () => done());
        if (resPromise && typeof resPromise.then === 'function') {
          resPromise.then(() => done()).catch(() => done());
        }
      } catch {
        done();
      }
    });
  }

  watch<T>(key: string, cb: (v: T | undefined) => void): () => void {
    if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) return () => {};
    const { cleanKey } = this.resolveKey(key);
    const listener = (changes: Record<string, { oldValue?: any; newValue?: any }>) => {
      if (!changes) return;
      if (changes[cleanKey]) {
        cb(changes[cleanKey].newValue as T | undefined);
      } else if (changes[key]) {
        cb(changes[key].newValue as T | undefined);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      chrome.storage.onChanged.removeListener(listener);
    };
  }
}

export class ChromeSecretsPort implements SecretsPort {
  async get(key: string): Promise<string | null> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return null;
    const fullKey = `secret:${key}`;
    return new Promise((resolve) => {
      chrome.storage.local.get(fullKey, (res: any) => {
        resolve(res ? res[fullKey] ?? null : null);
      });
    });
  }

  async set(key: string, value: string): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    const fullKey = `secret:${key}`;
    return new Promise((resolve) => {
      chrome.storage.local.set({ [fullKey]: value }, () => resolve());
    });
  }

  async remove(key: string): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return;
    const fullKey = `secret:${key}`;
    return new Promise((resolve) => {
      chrome.storage.local.remove(fullKey, () => resolve());
    });
  }
}

export class ChromeMediaPort implements MediaPort {
  private activeState: MediaState | null = null;
  private subscribers = new Set<(s: MediaState | null) => void>();

  constructor(initialState: MediaState | null = null) {
    this.activeState = initialState;
    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((msg: any) => {
        if (msg?.type === 'ACTIVE_MEDIA_CHANGED') {
          this.activeState = msg.state ?? null;
          for (const cb of this.subscribers) {
            cb(this.activeState);
          }
        }
      });
    }
  }

  async getState(): Promise<MediaState | null> {
    if (this.activeState) return this.activeState;
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      return new Promise((resolve) => {
        try {
          chrome.runtime.sendMessage({ type: 'GET_ACTIVE_MEDIA' }, (res: any) => {
            this.activeState = res ?? null;
            resolve(this.activeState);
          });
        } catch {
          resolve(null);
        }
      });
    }
    return null;
  }

  subscribe(cb: (s: MediaState | null) => void): () => void {
    this.subscribers.add(cb);
    return () => {
      this.subscribers.delete(cb);
    };
  }

  async command(cmd: MediaCmd, value?: number): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    const tabId = this.activeState?.sourceAppId ? Number(this.activeState.sourceAppId) : 0;
    try {
      chrome.runtime.sendMessage({
        type: 'MEDIA_COMMAND',
        tabId,
        cmd,
        value,
      });
    } catch (err) {
      console.error('[SlimBar] ChromeMediaPort failed command:', err);
    }
  }

  setActiveState(state: MediaState | null): void {
    this.activeState = state;
  }

  async focusSource(): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    const tabId = this.activeState?.sourceAppId ? Number(this.activeState.sourceAppId) : 0;
    try {
      chrome.runtime.sendMessage({
        type: 'FOCUS_TAB',
        tabId,
      });
    } catch (err) {
      console.error('[SlimBar] ChromeMediaPort failed focusSource:', err);
    }
  }

  capabilities(): MediaCapabilities {
    return {
      toggle: true,
      next: true,
      prev: true,
      seek: true,
      volume: true,
      focusSource: true,
    };
  }
}

export class ChromeNotifyPort implements NotifyPort {
  async notify(title: string, body?: string): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.notifications?.create) {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: chrome.runtime?.getURL ? chrome.runtime.getURL('icons/icon-128.png') : '',
        title,
        message: body || '',
      });
    }
  }

  async playSound(name: 'ding'): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        chrome.runtime.sendMessage({ type: 'PLAY_SOUND', name });
      } catch {}
    }
  }
}

export class ChromeSchedulerPort implements SchedulerPort {
  async scheduleAt(id: string, whenMs: number): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.alarms?.create) {
      chrome.alarms.create(id, { when: whenMs });
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      await new Promise<void>((resolve) => {
        try {
          chrome.runtime.sendMessage({ type: 'SCHEDULE_ALARM', id, whenMs }, () => resolve());
        } catch {
          resolve();
        }
      });
    }
  }

  async cancel(id: string): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.alarms?.clear) {
      chrome.alarms.clear(id);
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      await new Promise<void>((resolve) => {
        try {
          chrome.runtime.sendMessage({ type: 'CANCEL_ALARM', id }, () => resolve());
        } catch {
          resolve();
        }
      });
    }
  }

  onFire(cb: (id: string) => void): () => void {
    if (typeof chrome === 'undefined' || !chrome.alarms?.onAlarm) return () => {};
    const listener = (alarm: any) => cb(alarm.name);
    chrome.alarms.onAlarm.addListener(listener);
    return () => {
      chrome.alarms.onAlarm.removeListener(listener);
    };
  }
}

export class ChromeAuthPort implements AuthPort {
  isConfigured(): boolean {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getManifest) {
      return isGoogleClientIdConfigured(getManifestOAuthClientId());
    }
    return true;
  }

  async isSignedIn(): Promise<boolean> {
    if (!this.isConfigured()) return false;
    const token = await this.getAccessToken();
    return Boolean(token);
  }

  async signIn(): Promise<void> {
    if (!this.isConfigured()) {
      throw new Error('CALENDAR_NOT_CONFIGURED');
    }
    if (typeof chrome !== 'undefined' && chrome.identity?.getAuthToken) {
      await new Promise<void>((resolve, reject) => {
        chrome.identity.getAuthToken({ interactive: true }, (token: string) => {
          if (chrome.runtime?.lastError || !token) {
            reject(new Error(chrome.runtime?.lastError?.message || 'Sign in failed'));
          } else {
            resolve();
          }
        });
      });
    }
  }

  async getAccessToken(): Promise<string | null> {
    if (!this.isConfigured()) return null;
    if (typeof chrome !== 'undefined' && chrome.identity?.getAuthToken) {
      return new Promise((resolve) => {
        chrome.identity.getAuthToken({ interactive: false }, (token: string) => {
          if (chrome.runtime?.lastError || !token) {
            resolve(null);
          } else {
            resolve(token);
          }
        });
      });
    }
    return null;
  }

  async signOut(): Promise<void> {
    const token = await this.getAccessToken();
    if (token && typeof chrome !== 'undefined' && chrome.identity?.removeCachedAuthToken) {
      await new Promise<void>((resolve) => {
        chrome.identity.removeCachedAuthToken({ token }, () => resolve());
      });
    }
  }
}

export class ChromeShortcutPort implements ShortcutPort {
  async register(
    _action: 'toggle-bar' | 'play-pause' | 'next' | 'prev' | 'pomodoro-toggle',
    _accelerator: string,
    _handler: () => void
  ): Promise<{ ok: boolean; reason?: string }> {
    return { ok: true };
  }

  async unregister(_action: string): Promise<void> {}
}

export class ChromeHttpPort implements HttpPort {
  async fetch(url: string, init?: RequestInit): Promise<Response> {
    // Route GitHub and LeetCode API calls through the background service worker so content scripts
    // avoid page-level CORS/CSP restrictions.
    if (typeof window !== 'undefined' && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      let parsed: URL | null = null;
      try {
        parsed = new URL(url);
      } catch {
        parsed = null;
      }

      if (parsed && BG_PROXY_HOSTS.has(parsed.hostname.toLowerCase())) {
        const plainHeaders: Record<string, string> = {};
        if (init?.headers) {
          if (init.headers instanceof Headers) {
            init.headers.forEach((v, k) => {
              plainHeaders[k] = v;
            });
          } else if (Array.isArray(init.headers)) {
            for (const [k, v] of init.headers) {
              plainHeaders[k] = v;
            }
          } else {
            Object.assign(plainHeaders, init.headers);
          }
        }

        const res = await new Promise<any>((resolve) => {
          try {
            chrome.runtime.sendMessage(
              {
                type: 'BG_HTTP_FETCH',
                url: parsed!.href,
                method: init?.method || 'GET',
                headers: plainHeaders,
                body: typeof init?.body === 'string' ? init.body : undefined,
              },
              (reply: any) => {
                if (chrome.runtime?.lastError) {
                  resolve({ ok: false, networkError: true, message: chrome.runtime.lastError.message });
                } else {
                  resolve(reply);
                }
              }
            );
          } catch (err: any) {
            resolve({ ok: false, networkError: true, message: err?.message });
          }
        });

        if (res && res.ok) {
          return new Response(res.body ?? '', {
            status: res.status ?? 200,
            statusText: res.statusText ?? '',
            headers: res.headers ?? {},
          });
        }
        if (res && res.networkError) {
          throw new TypeError(res.message || 'Background HTTP fetch failed');
        }
      }
    }

    return fetch(url, init);
  }
}

export function createChromePlatformPorts(initialMediaState: any = null): PlatformPorts {
  const version =
    typeof chrome !== 'undefined' && chrome.runtime?.getManifest
      ? chrome.runtime.getManifest().version
      : '1.0.0';

  return {
    storage: new ChromeStoragePort(),
    secrets: new ChromeSecretsPort(),
    media: new ChromeMediaPort(initialMediaState),
    notify: new ChromeNotifyPort(),
    scheduler: new ChromeSchedulerPort(),
    auth: new ChromeAuthPort(),
    shortcuts: new ChromeShortcutPort(),
    http: new ChromeHttpPort(),
    info: {
      kind: 'extension',
      os: 'web',
      appVersion: version,
      hasFullscreenSuppression: true,
    },
  };
}
