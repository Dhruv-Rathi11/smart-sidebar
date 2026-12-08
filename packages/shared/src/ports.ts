import type { MediaCmd, MediaState } from './messages';

export interface StoragePort {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  remove(key: string): Promise<void>;
  watch<T>(key: string, cb: (v: T | undefined) => void): () => void;
}

export interface SecretsPort {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export type MediaCapabilities = {
  toggle: boolean;
  next: boolean;
  prev: boolean;
  seek: boolean;
  volume: boolean;
  focusSource: boolean;
};

export interface MediaPort {
  getState(): Promise<MediaState | null>;
  subscribe(cb: (s: MediaState | null) => void): () => void;
  command(cmd: MediaCmd, value?: number): Promise<void>;
  capabilities(): MediaCapabilities;
  focusSource?(): Promise<void>;
}

export interface NotifyPort {
  notify(title: string, body?: string): Promise<void>;
  playSound(name: 'ding'): Promise<void>;
}

export interface SchedulerPort {
  scheduleAt(id: string, whenMs: number): Promise<void>;
  cancel(id: string): Promise<void>;
  onFire(cb: (id: string) => void): () => void;
}

export interface AuthPort {
  isConfigured?(): boolean | Promise<boolean>;
  isSignedIn(): Promise<boolean>;
  signIn(): Promise<void>;
  getAccessToken(): Promise<string | null>;
  signOut(): Promise<void>;
}

export interface ShortcutPort {
  register(
    action: 'toggle-bar' | 'play-pause' | 'next' | 'prev' | 'pomodoro-toggle',
    accelerator: string,
    handler: () => void
  ): Promise<{ ok: boolean; reason?: string }>;
  unregister(action: string): Promise<void>;
}

export interface HttpPort {
  fetch(url: string, init?: RequestInit): Promise<Response>;
}

export type StatsErrorCode =
  | 'network'
  | `http_${number}`
  | 'not_found'
  | 'rate_limited'
  | 'bad_shape'
  | 'no_username'
  | 'invalid_username';

export interface LeetCodeStatsData {
  username: string;
  solved: number;
  easy: number;
  medium: number;
  hard: number;
  streak?: number;
  totalActiveDays?: number;
  fetchedAt: number;
}

export interface GitHubStatsData {
  username: string;
  currentStreak: number;
  longestStreak: number;
  totalContributions: number;
  fetchedAt: number;
}

export type StatsResult<T> =
  | { ok: true; data: T; cached?: boolean; stale?: boolean }
  | { ok: false; error: StatsErrorCode };

export interface StatsPort {
  getLeetCodeStats(
    username: string,
    options?: { forceRefresh?: boolean }
  ): Promise<StatsResult<LeetCodeStatsData>>;
  getGitHubStats(
    username: string,
    options?: { token?: string; forceRefresh?: boolean }
  ): Promise<StatsResult<GitHubStatsData>>;
}

export interface PlatformInfo {
  kind: 'extension' | 'desktop';
  os: string;
  appVersion: string;
  hasFullscreenSuppression: boolean;
}
