import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { sendNotification, isPermissionGranted, requestPermission } from '@tauri-apps/plugin-notification';
import { register, unregister } from '@tauri-apps/plugin-global-shortcut';
import { openUrl } from '@tauri-apps/plugin-opener';
import type {
  StoragePort,
  SecretsPort,
  MediaPort,
  NotifyPort,
  SchedulerPort,
  AuthPort,
  ShortcutPort,
  HttpPort,
  PlatformInfo,
  MediaState,
  MediaCmd,
  MediaCapabilities,
} from '@slimbar/shared';
import type { PlatformPorts } from '@slimbar/ui';

// 1. StoragePort
export class DesktopStoragePort implements StoragePort {
  private watchers = new Map<string, Set<(v: any) => void>>();

  async get<T>(key: string): Promise<T | undefined> {
    try {
      const val = await invoke<T | null>('storage_get', { key });
      return val ?? undefined;
    } catch {
      return undefined;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    try {
      await invoke('storage_set', { key, value });
      const cbs = this.watchers.get(key);
      if (cbs) {
        cbs.forEach((cb) => cb(value));
      }
    } catch (e) {
      console.error('Desktop storage set error:', e);
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await invoke('storage_remove', { key });
      const cbs = this.watchers.get(key);
      if (cbs) {
        cbs.forEach((cb) => cb(undefined));
      }
    } catch (e) {
      console.error('Desktop storage remove error:', e);
    }
  }

  watch<T>(key: string, cb: (v: T | undefined) => void): () => void {
    if (!this.watchers.has(key)) {
      this.watchers.set(key, new Set());
    }
    this.watchers.get(key)!.add(cb);
    return () => {
      this.watchers.get(key)?.delete(cb);
    };
  }
}

// 2. SecretsPort
export class DesktopSecretsPort implements SecretsPort {
  private inMemory = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.inMemory.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.inMemory.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.inMemory.delete(key);
  }
}

// 3. MediaPort
export class DesktopMediaPort implements MediaPort {
  async getState(): Promise<MediaState | null> {
    try {
      const state = await invoke<MediaState | null>('get_current_media');
      return state ?? null;
    } catch {
      return null;
    }
  }

  subscribe(cb: (s: MediaState | null) => void): () => void {
    let unlisten: (() => void) | null = null;
    listen<MediaState>('media://changed', (event) => {
      cb(event.payload);
    }).then((unsub) => {
      unlisten = unsub;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }

  async command(cmd: MediaCmd, value?: number): Promise<void> {
    switch (cmd) {
      case 'toggle':
        await invoke('media_toggle');
        break;
      case 'play':
        await invoke('media_play');
        break;
      case 'pause':
        await invoke('media_pause');
        break;
      case 'next':
        await invoke('media_next');
        break;
      case 'prev':
        await invoke('media_prev');
        break;
      case 'seek':
        if (typeof value === 'number') {
          await invoke('media_seek', { positionSec: value });
        }
        break;
    }
  }

  capabilities(): MediaCapabilities {
    return {
      toggle: true,
      next: true,
      prev: true,
      seek: true,
      volume: false,
      focusSource: false,
    };
  }
}

// 4. NotifyPort
export class DesktopNotifyPort implements NotifyPort {
  async notify(title: string, body?: string): Promise<void> {
    let permitted = await isPermissionGranted();
    if (!permitted) {
      const permission = await requestPermission();
      permitted = permission === 'granted';
    }
    if (permitted) {
      sendNotification({ title, body });
    }
  }

  async playSound(name: 'ding'): Promise<void> {
    await invoke('sound_play', { name });
  }
}

// 5. SchedulerPort
export class DesktopSchedulerPort implements SchedulerPort {
  async scheduleAt(id: string, whenMs: number): Promise<void> {
    await invoke('scheduler_schedule_at', { id, whenMs });
  }

  async cancel(id: string): Promise<void> {
    await invoke('scheduler_cancel', { id });
  }

  onFire(cb: (id: string) => void): () => void {
    let unlisten: (() => void) | null = null;
    listen<string>('scheduler://fire', (event) => {
      cb(event.payload);
    }).then((unsub) => {
      unlisten = unsub;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }
}

// 6. AuthPort
export class DesktopAuthPort implements AuthPort {
  private token: string | null = null;

  async isSignedIn(): Promise<boolean> {
    return this.token !== null;
  }

  async signIn(): Promise<void> {
    const port = 41234;
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=fake-client-id&redirect_uri=http://127.0.0.1:${port}&response_type=code&scope=email%20profile`;
    openUrl(authUrl).catch(() => {});
    try {
      const code = await invoke<string>('oauth_listen', { port });
      if (code) {
        this.token = `desktop-token-${code}`;
      }
    } catch {
      // ignore
    }
  }

  async getAccessToken(): Promise<string | null> {
    return this.token;
  }

  async signOut(): Promise<void> {
    this.token = null;
  }
}

// 7. ShortcutPort
export class DesktopShortcutPort implements ShortcutPort {
  async register(
    _action: 'toggle-bar' | 'play-pause' | 'next' | 'prev' | 'pomodoro-toggle',
    accelerator: string,
    handler: () => void
  ): Promise<{ ok: boolean; reason?: string }> {
    try {
      await register(accelerator, (event) => {
        if (event.state === 'Pressed') {
          handler();
        }
      });
      return { ok: true };
    } catch (e: any) {
      return { ok: false, reason: e?.message ?? 'Failed to register shortcut' };
    }
  }

  async unregister(action: string): Promise<void> {
    try {
      await unregister(action);
    } catch {
      // ignore
    }
  }
}

// 8. HttpPort
export class DesktopHttpPort implements HttpPort {
  fetch(url: string, init?: RequestInit): Promise<Response> {
    return window.fetch(url, init);
  }
}

// 9. PlatformInfo
export const desktopPlatformInfo: PlatformInfo = {
  kind: 'desktop',
  os: 'windows',
  appVersion: '0.1.0',
  hasFullscreenSuppression: true,
};

export function createDesktopPorts(): PlatformPorts {
  return {
    storage: new DesktopStoragePort(),
    secrets: new DesktopSecretsPort(),
    media: new DesktopMediaPort(),
    notify: new DesktopNotifyPort(),
    scheduler: new DesktopSchedulerPort(),
    auth: new DesktopAuthPort(),
    shortcuts: new DesktopShortcutPort(),
    http: new DesktopHttpPort(),
    info: desktopPlatformInfo,
  };
}
