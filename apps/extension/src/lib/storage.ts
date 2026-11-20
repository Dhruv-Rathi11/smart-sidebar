import { storage } from 'wxt/utils/storage';
import {
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  LayoutSync,
  LayoutSyncSchema,
  Settings,
  SettingsSync,
  SettingsSyncSchema,
  TaskItem,
  TaskItemSchema,
  PomodoroState,
  PomodoroStateSchema,
  CalendarCache,
  CalendarCacheSchema,
  LicenseLocal,
  LicenseLocalSchema,
  CustomCounter,
  CustomCounterSchema,
  CountdownItem,
  CountdownItemSchema,
  GitHubCache,
  GitHubCacheSchema,
  LeetCodeState,
  LeetCodeStateSchema,
} from '@slimbar/shared';
import { z } from 'zod';

export const defaultSettings = DEFAULT_SETTINGS;

// Sync items
export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: defaultSettings,
});

export const layoutItem = storage.defineItem<LayoutSync>('sync:layout', {
  fallback: DEFAULT_LAYOUT,
});

// Local items
export const tasksItem = storage.defineItem<TaskItem[]>('local:tasks', {
  fallback: [],
});

export const notesItem = storage.defineItem<string>('local:notes', {
  fallback: '',
});

export const defaultPomodoro: PomodoroState = {
  mode: 'work',
  startedAt: null,
  durationMs: 25 * 60 * 1000,
  pausedRemainingMs: null,
  completedToday: 0,
  dayKey: new Date().toISOString().slice(0, 10),
};

export const pomodoroItem = storage.defineItem<PomodoroState>('local:pomodoro', {
  fallback: defaultPomodoro,
});

export const calendarCacheItem = storage.defineItem<CalendarCache>('local:calendarCache', {
  fallback: { fetchedAt: 0, events: [] },
});

export const defaultLicense: LicenseLocal = {
  token: null,
  key: null,
  plan: null,
  checkedAt: 0,
  instanceId: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'default-instance-id',
};

export const licenseItem = storage.defineItem<LicenseLocal>('local:license', {
  fallback: defaultLicense,
});

export const countersItem = storage.defineItem<CustomCounter[]>('local:counters', {
  fallback: [],
});

export const countdownsItem = storage.defineItem<CountdownItem[]>('local:countdowns', {
  fallback: [],
});

export const defaultGitHubCache: GitHubCache = {
  username: '',
  currentStreak: 0,
  longestStreak: 0,
  totalContributions: 0,
  fetchedAt: 0,
};

export const githubCacheItem = storage.defineItem<GitHubCache>('local:githubCache', {
  fallback: defaultGitHubCache,
});

export const defaultLeetCodeState: LeetCodeState = {
  username: '',
  mode: 'manual',
  dailyTarget: 3,
  solvedToday: 0,
  totalSolved: 0,
  easySolved: 0,
  mediumSolved: 0,
  hardSolved: 0,
  streak: 0,
  fetchedAt: 0,
};

export const leetcodeItem = storage.defineItem<LeetCodeState>('local:leetcode', {
  fallback: defaultLeetCodeState,
});

export interface SyncMeta {
  lastSyncedAt: number | null;
  lastSyncStatus: 'synced' | 'syncing' | 'error' | 'idle';
  lastSyncError: string | null;
  remoteVersion: number;
  layoutUpdatedAt: number;
  settingsUpdatedAt: number;
  countersUpdatedAt: number;
}

export const defaultSyncMeta: SyncMeta = {
  lastSyncedAt: null,
  lastSyncStatus: 'idle',
  lastSyncError: null,
  remoteVersion: 0,
  layoutUpdatedAt: 0,
  settingsUpdatedAt: 0,
  countersUpdatedAt: 0,
};

export const syncPassphraseItem = storage.defineItem<string>('local:syncPassphrase', {
  fallback: '',
});

export const syncMetaItem = storage.defineItem<SyncMeta>('local:syncMeta', {
  fallback: defaultSyncMeta,
});

// Helper getters & setters for live sync across all tabs
export async function getSettings(): Promise<Settings> {
  return await settingsItem.getValue();
}

export async function setSettings(settings: Partial<Settings>): Promise<void> {
  const current = await settingsItem.getValue();
  const merged = { ...current, ...settings };
  const validated = SettingsSyncSchema.parse(merged);
  await settingsItem.setValue(validated);
  await setSyncMeta({ settingsUpdatedAt: Date.now() });
}

export function watchSettings(callback: (newSettings: Settings, oldSettings?: Settings) => void) {
  return settingsItem.watch(callback);
}

export async function getLayout(): Promise<LayoutSync> {
  return await layoutItem.getValue();
}

export async function setLayout(layout: LayoutSync): Promise<void> {
  const validated = LayoutSyncSchema.parse(layout);
  await layoutItem.setValue(validated);
  await setSyncMeta({ layoutUpdatedAt: Date.now() });
}

export function watchLayout(callback: (newLayout: LayoutSync, oldLayout?: LayoutSync) => void) {
  return layoutItem.watch(callback);
}

export async function getTasks(): Promise<TaskItem[]> {
  return await tasksItem.getValue();
}

export async function setTasks(tasks: TaskItem[]): Promise<void> {
  const validated = z.array(TaskItemSchema).parse(tasks);
  await tasksItem.setValue(validated);
}

export function watchTasks(callback: (newTasks: TaskItem[], oldTasks?: TaskItem[]) => void) {
  return tasksItem.watch(callback);
}

export async function getNotes(): Promise<string> {
  return await notesItem.getValue();
}

export async function setNotes(notes: string): Promise<void> {
  await notesItem.setValue(notes);
}

export function watchNotes(callback: (newNotes: string, oldNotes?: string) => void) {
  return notesItem.watch(callback);
}

export async function getPomodoro(): Promise<PomodoroState> {
  return await pomodoroItem.getValue();
}

export async function setPomodoro(state: PomodoroState): Promise<void> {
  const validated = PomodoroStateSchema.parse(state);
  await pomodoroItem.setValue(validated);
}

export function watchPomodoro(callback: (newState: PomodoroState, oldState?: PomodoroState) => void) {
  return pomodoroItem.watch(callback);
}

export async function getCalendarCache(): Promise<CalendarCache> {
  return await calendarCacheItem.getValue();
}

export async function setCalendarCache(cache: CalendarCache): Promise<void> {
  const validated = CalendarCacheSchema.parse(cache);
  await calendarCacheItem.setValue(validated);
}

export function watchCalendarCache(callback: (newCache: CalendarCache, oldCache?: CalendarCache) => void) {
  return calendarCacheItem.watch(callback);
}

export async function clearCalendarCache(): Promise<void> {
  await calendarCacheItem.setValue({ fetchedAt: 0, events: [] });
}

export async function getLicense(): Promise<LicenseLocal> {
  const val = await licenseItem.getValue();
  if (val && val.instanceId) return val;
  const newInstanceId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'default-instance-id';
  const lic: LicenseLocal = {
    token: null,
    key: null,
    plan: null,
    checkedAt: 0,
    instanceId: newInstanceId,
  };
  await licenseItem.setValue(lic);
  return lic;
}

export async function setLicense(license: LicenseLocal): Promise<void> {
  const validated = LicenseLocalSchema.parse(license);
  await licenseItem.setValue(validated);
}

export async function getCounters(): Promise<CustomCounter[]> {
  return await countersItem.getValue();
}

export async function setCounters(counters: CustomCounter[]): Promise<void> {
  const validated = z.array(CustomCounterSchema).parse(counters);
  await countersItem.setValue(validated);
  await setSyncMeta({ countersUpdatedAt: Date.now() });
}

export function watchCounters(callback: (newCounters: CustomCounter[], oldCounters?: CustomCounter[]) => void) {
  return countersItem.watch(callback);
}

export async function getSyncPassphrase(): Promise<string> {
  return await syncPassphraseItem.getValue();
}

export async function setSyncPassphrase(passphrase: string): Promise<void> {
  await syncPassphraseItem.setValue(passphrase.trim());
}

export async function getSyncMeta(): Promise<SyncMeta> {
  return await syncMetaItem.getValue();
}

export async function setSyncMeta(meta: Partial<SyncMeta>): Promise<void> {
  const current = await syncMetaItem.getValue();
  await syncMetaItem.setValue({ ...current, ...meta });
}

export function watchSyncMeta(callback: (meta: SyncMeta) => void) {
  return syncMetaItem.watch(callback);
}

export async function getCountdowns(): Promise<CountdownItem[]> {
  return await countdownsItem.getValue();
}

export async function setCountdowns(items: CountdownItem[]): Promise<void> {
  const validated = z.array(CountdownItemSchema).parse(items);
  await countdownsItem.setValue(validated);
}

export function watchCountdowns(callback: (newCountdowns: CountdownItem[], oldCountdowns?: CountdownItem[]) => void) {
  return countdownsItem.watch(callback);
}

export async function getGitHubCache(): Promise<GitHubCache> {
  return await githubCacheItem.getValue();
}

export async function setGitHubCache(cache: GitHubCache): Promise<void> {
  const validated = GitHubCacheSchema.parse(cache);
  await githubCacheItem.setValue(validated);
}

export function watchGitHubCache(callback: (newCache: GitHubCache, oldCache?: GitHubCache) => void) {
  return githubCacheItem.watch(callback);
}

export async function getLeetCodeState(): Promise<LeetCodeState> {
  return await leetcodeItem.getValue();
}

export async function setLeetCodeState(state: LeetCodeState): Promise<void> {
  const validated = LeetCodeStateSchema.parse(state);
  await leetcodeItem.setValue(validated);
}

export function watchLeetCodeState(callback: (newState: LeetCodeState, oldState?: LeetCodeState) => void) {
  return leetcodeItem.watch(callback);
}

// Check if a given URL or hostname is in the disabled sites list
export function isSiteDisabled(urlOrHost: string, disabledSites: string[] = []): boolean {
  if (!urlOrHost || !disabledSites || !disabledSites.length) return false;
  let hostname = urlOrHost.toLowerCase().trim();
  const href = urlOrHost.toLowerCase().trim();
  try {
    if (urlOrHost.includes('://')) {
      const parsed = new URL(urlOrHost);
      hostname = parsed.hostname.toLowerCase();
    }
  } catch {
    // ignore
  }

  return disabledSites.some((pattern) => {
    if (!pattern) return false;
    const p = pattern.trim().toLowerCase();
    if (!p) return false;
    return (
      hostname === p ||
      hostname.endsWith('.' + p) ||
      hostname.includes(p) ||
      href.startsWith(p)
    );
  });
}

