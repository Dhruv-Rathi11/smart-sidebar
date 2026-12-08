import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { sendNotification, isPermissionGranted, requestPermission } from '@tauri-apps/plugin-notification';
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
  StatsPort,
  StatsResult,
  LeetCodeStatsData,
  GitHubStatsData,
  PlatformInfo,
  MediaState,
  MediaCmd,
  MediaCapabilities,
} from '@slimbar/shared';
import {
  type PlatformPorts,
  getGitHubStats,
  defaultLeetCodeProvider,
} from '@slimbar/ui';

// ============================================================================
// 1. StoragePort
// ============================================================================
export class DesktopStoragePort implements StoragePort {
  private watchers = new Map<string, Set<(v: any) => void>>();

  constructor() {
    listen<{ key: string; value: any }>('storage://changed', (event) => {
      const { key, value } = event.payload;
      const cbs = this.watchers.get(key);
      if (cbs) {
        cbs.forEach((cb) => cb(value ?? undefined));
      }
    }).catch(() => {});
  }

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

// ============================================================================
// 2. SecretsPort
// ============================================================================
export class DesktopSecretsPort implements SecretsPort {
  async get(key: string): Promise<string | null> {
    try {
      const res = await invoke<string | null>('secret_get', { key });
      return res ?? null;
    } catch {
      return null;
    }
  }

  async set(key: string, value: string): Promise<void> {
    try {
      await invoke('secret_set', { key, value });
    } catch (e) {
      console.error('Failed to set secret:', e);
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await invoke('secret_remove', { key });
    } catch (e) {
      console.error('Failed to remove secret:', e);
    }
  }
}

export async function exportAllData(): Promise<Record<string, any>> {
  return await invoke<Record<string, any>>('storage_export_all');
}

export async function deleteAllData(): Promise<void> {
  await invoke('storage_wipe_all');
  await invoke('secret_wipe_all');
}

// ============================================================================
// 3. MediaPort
// ============================================================================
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

// ============================================================================
// 4. NotifyPort
// ============================================================================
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
    await invoke('sound_play', { name, soundEnabled: true });
  }
}

// ============================================================================
// 5. SchedulerPort
// ============================================================================
export class DesktopSchedulerPort implements SchedulerPort {
  async scheduleAt(id: string, whenMs: number): Promise<void> {
    await invoke('scheduler_schedule_at', {
      id,
      whenMs,
      intervalMs: null,
      jobType: id,
    });
  }

  async cancel(id: string): Promise<void> {
    await invoke('scheduler_cancel', { id });
  }

  onFire(cb: (id: string) => void): () => void {
    let unlisten: (() => void) | null = null;
    listen<{ id: string; completedWhileClosed?: boolean }>('scheduler://fire', (event) => {
      cb(event.payload.id);
    }).then((unsub) => {
      unlisten = unsub;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }
}

// ============================================================================
// 6. AuthPort (Google Calendar Loopback OAuth & PKCE)
// ============================================================================
interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

export class DesktopAuthPort implements AuthPort {
  private secrets: SecretsPort;
  private cachedToken: CachedToken | null = null;
  private clientId = 'placeholder-google-desktop-client-id.apps.googleusercontent.com';

  constructor(secrets: SecretsPort) {
    this.secrets = secrets;
  }

  async isSignedIn(): Promise<boolean> {
    const refreshToken = await this.secrets.get('google_refresh_token');
    return refreshToken !== null;
  }

  async signIn(): Promise<void> {
    const port = 41234;
    const state = Math.random().toString(36).substring(2, 15);

    // 1. Generate PKCE challenge
    const pkce = await invoke<{ verifier: string; challenge: string }>('oauth_generate_pkce');

    // 2. Start loopback listener
    const listenPromise = invoke<string>('oauth_listen', { port, state });

    // 3. Open browser
    const redirectUri = `http://127.0.0.1:${port}/oauth/callback`;
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(
      this.clientId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(
      'https://www.googleapis.com/auth/calendar.readonly'
    )}&code_challenge=${encodeURIComponent(pkce.challenge)}&code_challenge_method=S256&state=${state}&access_type=offline&prompt=consent`;

    await openUrl(authUrl).catch(() => {});

    try {
      const code = await listenPromise;
      if (!code) throw new Error('Authorization code missing');

      // 4. Exchange code for tokens
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: this.clientId,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: pkce.verifier,
        }),
      });

      if (tokenRes.ok) {
        const data = await tokenRes.json();
        if (data.refresh_token) {
          await this.secrets.set('google_refresh_token', data.refresh_token);
        }
        if (data.access_token) {
          this.cachedToken = {
            accessToken: data.access_token,
            expiresAt: Date.now() + (data.expires_in || 3600) * 1000 - 60000,
          };
        }
      }
    } catch (e) {
      console.warn('Desktop Google OAuth flow canceled or failed:', e);
    }
  }

  async getAccessToken(): Promise<string | null> {
    if (this.cachedToken && this.cachedToken.expiresAt > Date.now()) {
      return this.cachedToken.accessToken;
    }

    const refreshToken = await this.secrets.get('google_refresh_token');
    if (!refreshToken) return null;

    try {
      const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          refresh_token: refreshToken,
          client_id: this.clientId,
          grant_type: 'refresh_token',
        }),
      });

      if (refreshRes.ok) {
        const data = await refreshRes.json();
        this.cachedToken = {
          accessToken: data.access_token,
          expiresAt: Date.now() + (data.expires_in || 3600) * 1000 - 60000,
        };
        return data.access_token;
      }
    } catch {
      // ignore
    }

    return null;
  }

  async signOut(): Promise<void> {
    const token = await this.secrets.get('google_refresh_token');
    if (token) {
      fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
        method: 'POST',
      }).catch(() => {});
    }

    await this.secrets.remove('google_refresh_token');
    this.cachedToken = null;
  }
}

// ============================================================================
// 7. ShortcutPort
// ============================================================================
export class DesktopShortcutPort implements ShortcutPort {
  async register(
    action: 'toggle-bar' | 'play-pause' | 'next' | 'prev' | 'pomodoro-toggle',
    accelerator: string,
    handler: () => void
  ): Promise<{ ok: boolean; reason?: string }> {
    try {
      await invoke('shortcut_register', { action, accelerator });
      listen<string>('shortcut://triggered', (event) => {
        if (event.payload === action) {
          handler();
        }
      });
      return { ok: true };
    } catch (e: any) {
      return { ok: false, reason: e?.toString() ?? 'Registration failed' };
    }
  }

  async unregister(action: string): Promise<void> {
    try {
      await invoke('shortcut_unregister', { action });
    } catch {
      // ignore
    }
  }
}

// ============================================================================
// 8. HttpPort (Allowlist Enforcement)
// ============================================================================
const ALLOWED_DOMAINS = [
  'api.slimbar.app',
  'api.slimbar.dev',
  'api.github.com',
  'accounts.google.com',
  'oauth2.googleapis.com',
  'www.googleapis.com',
  'leetcode.com',
  'cloudflareworkers.com',
];

export class DesktopHttpPort implements HttpPort {
  async fetch(url: string, init?: RequestInit): Promise<Response> {
    try {
      const parsed = new URL(url);
      const isAllowed = ALLOWED_DOMAINS.some(
        (domain) => parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`)
      );
      if (!isAllowed) {
        throw new Error(`Outbound request to domain ${parsed.hostname} blocked by security policy`);
      }
    } catch (e: any) {
      if (e.message.includes('blocked by security policy')) {
        throw e;
      }
    }

    return window.fetch(url, init);
  }
}

export class DesktopStatsPort implements StatsPort {
  async getLeetCodeStats(
    username: string,
    _options?: { forceRefresh?: boolean },
  ): Promise<StatsResult<LeetCodeStatsData>> {
    const trimmed = username.trim();
    if (!trimmed) return { ok: false, error: 'no_username' };
    try {
      const stats = await defaultLeetCodeProvider.getStats(trimmed);
      if (!stats) return { ok: false, error: 'network' };
      return {
        ok: true,
        data: {
          username: trimmed,
          solved: stats.solved,
          easy: stats.easy ?? 0,
          medium: stats.medium ?? 0,
          hard: stats.hard ?? 0,
          streak: stats.streak,
          fetchedAt: Date.now(),
        },
      };
    } catch {
      return { ok: false, error: 'network' };
    }
  }

  async getGitHubStats(
    username: string,
    options?: { token?: string; forceRefresh?: boolean },
  ): Promise<StatsResult<GitHubStatsData>> {
    const trimmed = username.trim();
    if (!trimmed) return { ok: false, error: 'no_username' };
    try {
      const res = await getGitHubStats(trimmed, options?.token, Boolean(options?.forceRefresh));
      if (res.rateLimited) return { ok: false, error: 'rate_limited' };
      if (res.isOffline) return { ok: false, error: 'network' };
      if (res.error) return { ok: false, error: 'not_found' };
      return {
        ok: true,
        data: {
          username: res.username,
          currentStreak: res.currentStreak,
          longestStreak: res.longestStreak,
          totalContributions: res.totalContributions,
          fetchedAt: res.fetchedAt,
        },
      };
    } catch {
      return { ok: false, error: 'network' };
    }
  }
}

// ============================================================================
// 9. PlatformInfo
// ============================================================================
export const desktopPlatformInfo: PlatformInfo = {
  kind: 'desktop',
  os: 'windows',
  appVersion: '0.1.0',
  hasFullscreenSuppression: true,
};

export function createDesktopPorts(): PlatformPorts {
  const storage = new DesktopStoragePort();
  const secrets = new DesktopSecretsPort();
  const media = new DesktopMediaPort();
  const notify = new DesktopNotifyPort();
  const scheduler = new DesktopSchedulerPort();
  const auth = new DesktopAuthPort(secrets);
  const shortcut = new DesktopShortcutPort();
  const http = new DesktopHttpPort();
  const stats = new DesktopStatsPort();

  return {
    storage,
    secrets,
    media,
    notify,
    scheduler,
    auth,
    shortcuts: shortcut,
    http,
    stats,
    info: desktopPlatformInfo,
  };
}
