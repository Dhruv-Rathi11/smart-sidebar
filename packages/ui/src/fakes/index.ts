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
  StatsPort,
  StatsResult,
  LeetCodeStatsData,
  GitHubStatsData,
  PlatformInfo,
} from '@slimbar/shared';
import type { PlatformPorts } from '../platform/PlatformContext';

export class FakeStoragePort implements StoragePort {
  private data = new Map<string, any>();
  private watchers = new Map<string, Set<(v: any) => void>>();

  constructor(initialData?: Record<string, any>) {
    if (initialData) {
      for (const [k, v] of Object.entries(initialData)) {
        this.data.set(k, structuredClone(v));
      }
    }
  }

  async get<T>(key: string): Promise<T | undefined> {
    const val = this.data.get(key);
    return val !== undefined ? (structuredClone(val) as T) : undefined;
  }

  async set<T>(key: string, value: T): Promise<void> {
    this.data.set(key, structuredClone(value));
    const setWatchers = this.watchers.get(key);
    if (setWatchers) {
      for (const cb of setWatchers) {
        cb(structuredClone(value));
      }
    }
  }

  async remove(key: string): Promise<void> {
    this.data.delete(key);
    const setWatchers = this.watchers.get(key);
    if (setWatchers) {
      for (const cb of setWatchers) {
        cb(undefined);
      }
    }
  }

  watch<T>(key: string, cb: (v: T | undefined) => void): () => void {
    if (!this.watchers.has(key)) {
      this.watchers.set(key, new Set());
    }
    const cbs = this.watchers.get(key)!;
    const wrapped = (val: any) => cb(val as T | undefined);
    cbs.add(wrapped);
    return () => {
      cbs.delete(wrapped);
    };
  }

  dump(): Record<string, any> {
    const obj: Record<string, any> = {};
    for (const [k, v] of this.data.entries()) {
      obj[k] = v;
    }
    return obj;
  }
}

export class FakeSecretsPort implements SecretsPort {
  private secrets = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.secrets.get(key) ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    this.secrets.set(key, value);
  }

  async remove(key: string): Promise<void> {
    this.secrets.delete(key);
  }
}

export class FakeMediaPort implements MediaPort {
  private state: MediaState | null = null;
  private subscribers = new Set<(s: MediaState | null) => void>();
  private caps: MediaCapabilities;
  public commandsReceived: Array<{ cmd: MediaCmd; value?: number }> = [];
  public focusSourceCalled = false;

  constructor(
    initialState: MediaState | null = null,
    capabilities: Partial<MediaCapabilities> = {}
  ) {
    this.state = initialState;
    this.caps = {
      toggle: true,
      next: true,
      prev: true,
      seek: true,
      volume: true,
      focusSource: true,
      ...capabilities,
    };
  }

  async getState(): Promise<MediaState | null> {
    return this.state ? structuredClone(this.state) : null;
  }

  subscribe(cb: (s: MediaState | null) => void): () => void {
    this.subscribers.add(cb);
    return () => {
      this.subscribers.delete(cb);
    };
  }

  async command(cmd: MediaCmd, value?: number): Promise<void> {
    this.commandsReceived.push({ cmd, value });
    if (this.state) {
      if (cmd === 'play') this.state.playing = true;
      if (cmd === 'pause') this.state.playing = false;
      if (cmd === 'toggle') this.state.playing = !this.state.playing;
      if (cmd === 'seek' && value !== undefined) this.state.currentTime = value;
      if (cmd === 'volume' && value !== undefined) this.state.volume = value;
      this.notifySubscribers();
    }
  }

  async focusSource(): Promise<void> {
    this.focusSourceCalled = true;
  }

  capabilities(): MediaCapabilities {
    return { ...this.caps };
  }

  setCapabilities(caps: Partial<MediaCapabilities>): void {
    this.caps = { ...this.caps, ...caps };
  }

  setState(state: MediaState | null): void {
    this.state = state;
    this.notifySubscribers();
  }

  private notifySubscribers(): void {
    const clone = this.state ? structuredClone(this.state) : null;
    for (const cb of this.subscribers) {
      cb(clone);
    }
  }
}

export class FakeNotifyPort implements NotifyPort {
  public notifications: Array<{ title: string; body?: string }> = [];
  public soundsPlayed: string[] = [];

  async notify(title: string, body?: string): Promise<void> {
    this.notifications.push({ title, body });
  }

  async playSound(name: 'ding'): Promise<void> {
    this.soundsPlayed.push(name);
  }
}

export class FakeSchedulerPort implements SchedulerPort {
  public scheduled = new Map<string, number>();
  private fireCallbacks = new Set<(id: string) => void>();

  async scheduleAt(id: string, whenMs: number): Promise<void> {
    this.scheduled.set(id, whenMs);
  }

  async cancel(id: string): Promise<void> {
    this.scheduled.delete(id);
  }

  onFire(cb: (id: string) => void): () => void {
    this.fireCallbacks.add(cb);
    return () => {
      this.fireCallbacks.delete(cb);
    };
  }

  trigger(id: string): void {
    for (const cb of this.fireCallbacks) {
      cb(id);
    }
  }
}

export class FakeAuthPort implements AuthPort {
  private signedIn = false;
  private token: string | null = null;

  constructor(signedIn = false, token: string | null = null) {
    this.signedIn = signedIn;
    this.token = token;
  }

  async isSignedIn(): Promise<boolean> {
    return this.signedIn;
  }

  async signIn(): Promise<void> {
    this.signedIn = true;
    this.token = 'fake_access_token_' + Date.now();
  }

  async getAccessToken(): Promise<string | null> {
    return this.signedIn ? this.token : null;
  }

  async signOut(): Promise<void> {
    this.signedIn = false;
    this.token = null;
  }
}

export class FakeShortcutPort implements ShortcutPort {
  public registered = new Map<string, { accelerator: string; handler: () => void }>();

  async register(
    action: 'toggle-bar' | 'play-pause' | 'next' | 'prev' | 'pomodoro-toggle',
    accelerator: string,
    handler: () => void
  ): Promise<{ ok: boolean; reason?: string }> {
    this.registered.set(action, { accelerator, handler });
    return { ok: true };
  }

  async unregister(action: string): Promise<void> {
    this.registered.delete(action);
  }

  trigger(action: string): void {
    const entry = this.registered.get(action);
    if (entry) entry.handler();
  }
}

export class FakeHttpPort implements HttpPort {
  private handler: (url: string, init?: RequestInit) => Promise<Response>;

  constructor(handler?: (url: string, init?: RequestInit) => Promise<Response>) {
    this.handler =
      handler ||
      (async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }));
  }

  async fetch(url: string, init?: RequestInit): Promise<Response> {
    return this.handler(url, init);
  }
}

export class FakeStatsPort implements StatsPort {
  private leetCodeHandler: (
    username: string,
    options?: { forceRefresh?: boolean },
  ) => Promise<StatsResult<LeetCodeStatsData>>;
  private gitHubHandler: (
    username: string,
    options?: { token?: string; forceRefresh?: boolean },
  ) => Promise<StatsResult<GitHubStatsData>>;

  constructor(options?: {
    getLeetCodeStats?: (
      username: string,
      opts?: { forceRefresh?: boolean },
    ) => Promise<StatsResult<LeetCodeStatsData>>;
    getGitHubStats?: (
      username: string,
      opts?: { token?: string; forceRefresh?: boolean },
    ) => Promise<StatsResult<GitHubStatsData>>;
  }) {
    this.leetCodeHandler =
      options?.getLeetCodeStats ||
      (async (username) => ({
        ok: true,
        data: {
          username,
          solved: 42,
          easy: 20,
          medium: 18,
          hard: 4,
          streak: 3,
          fetchedAt: Date.now(),
        },
      }));
    this.gitHubHandler =
      options?.getGitHubStats ||
      (async (username) => ({
        ok: true,
        data: {
          username,
          currentStreak: 5,
          longestStreak: 12,
          totalContributions: 120,
          fetchedAt: Date.now(),
        },
      }));
  }

  getLeetCodeStats(
    username: string,
    options?: { forceRefresh?: boolean },
  ): Promise<StatsResult<LeetCodeStatsData>> {
    return this.leetCodeHandler(username, options);
  }

  getGitHubStats(
    username: string,
    options?: { token?: string; forceRefresh?: boolean },
  ): Promise<StatsResult<GitHubStatsData>> {
    return this.gitHubHandler(username, options);
  }
}

export function createFakePlatformPorts(overrides: Partial<PlatformPorts> = {}): PlatformPorts {
  return {
    storage: new FakeStoragePort(),
    secrets: new FakeSecretsPort(),
    media: new FakeMediaPort(),
    notify: new FakeNotifyPort(),
    scheduler: new FakeSchedulerPort(),
    auth: new FakeAuthPort(),
    shortcuts: new FakeShortcutPort(),
    http: new FakeHttpPort(),
    stats: new FakeStatsPort(),
    info: {
      kind: 'desktop',
      os: 'win32',
      appVersion: '1.0.0',
      hasFullscreenSuppression: true,
    },
    ...overrides,
  };
}
