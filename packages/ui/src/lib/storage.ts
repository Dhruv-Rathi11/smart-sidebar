import type { StoragePort } from '@slimbar/shared';
import {
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  LayoutSync,
  Settings,
  TaskItem,
  PomodoroState,
  CalendarCache,
  LicenseLocal,
  CustomCounter,
  CountdownItem,
  GitHubCache,
  LeetCodeState,
} from '@slimbar/shared';
import { FakeStoragePort } from '../fakes';

export interface SyncMeta {
  version: number;
  hash: string | null;
  lastSyncedAt: number;
}

export const defaultSettings: Settings = DEFAULT_SETTINGS;

export const defaultPomodoro: PomodoroState = {
  mode: 'work',
  startedAt: null,
  durationMs: 25 * 60 * 1000,
  pausedRemainingMs: null,
  completedToday: 0,
  dayKey: new Date().toISOString().slice(0, 10),
};

export const defaultLicense: LicenseLocal = {
  token: null,
  key: null,
  plan: null,
  checkedAt: 0,
  instanceId: '',
};

export const defaultGitHubCache: GitHubCache = {
  username: '',
  currentStreak: 0,
  longestStreak: 0,
  totalContributions: 0,
  fetchedAt: 0,
};

export const defaultLeetCodeState: LeetCodeState = {
  username: '',
  mode: 'manual',
  dailyTarget: 1,
  solvedToday: 0,
  totalSolved: 0,
  easySolved: 0,
  mediumSolved: 0,
  hardSolved: 0,
  streak: 0,
  fetchedAt: 0,
};

export const defaultSyncMeta: SyncMeta = {
  version: 1,
  hash: null,
  lastSyncedAt: 0,
};

let activeStoragePort: StoragePort = new FakeStoragePort();

export function setActiveStoragePort(port: StoragePort): void {
  activeStoragePort = port;
}

export function getActiveStoragePort(): StoragePort {
  return activeStoragePort;
}

// Settings
export async function getSettings(storage: StoragePort = activeStoragePort): Promise<Settings> {
  const val = await storage.get<Settings>('sync:settings');
  return val ? { ...defaultSettings, ...val } : { ...defaultSettings };
}

export async function setSettings(
  partial: Partial<Settings>,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  const current = await getSettings(storage);
  const updated = { ...current, ...partial };
  await storage.set('sync:settings', updated);
}

export const settingsItem = {
  getValue: (storage?: StoragePort) => getSettings(storage),
  setValue: (val: Partial<Settings>, storage?: StoragePort) => setSettings(val, storage),
};

export function watchSettings(
  callback: (newSettings: Settings, oldSettings?: Settings) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<Settings>('sync:settings', (val) => {
    callback(val ? { ...defaultSettings, ...val } : { ...defaultSettings });
  });
}

// Layout
export async function getLayout(storage: StoragePort = activeStoragePort): Promise<LayoutSync> {
  const val = await storage.get<LayoutSync>('sync:layout');
  return val ? val : DEFAULT_LAYOUT;
}

export async function setLayout(
  layout: LayoutSync,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('sync:layout', layout);
}

export function watchLayout(
  callback: (newLayout: LayoutSync, oldLayout?: LayoutSync) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<LayoutSync>('sync:layout', (val) => {
    callback(val || DEFAULT_LAYOUT);
  });
}

// Tasks
export async function getTasks(storage: StoragePort = activeStoragePort): Promise<TaskItem[]> {
  const val = await storage.get<TaskItem[]>('local:tasks');
  return val || [];
}

export async function setTasks(
  tasks: TaskItem[],
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:tasks', tasks);
}

export function watchTasks(
  callback: (newTasks: TaskItem[], oldTasks?: TaskItem[]) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<TaskItem[]>('local:tasks', (val) => {
    callback(val || []);
  });
}

// Notes
export async function getNotes(storage: StoragePort = activeStoragePort): Promise<string> {
  const val = await storage.get<string>('local:notes');
  return val || '';
}

export async function setNotes(
  notes: string,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:notes', notes);
}

export function watchNotes(
  callback: (newNotes: string, oldNotes?: string) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<string>('local:notes', (val) => {
    callback(val || '');
  });
}

// Pomodoro
export async function getPomodoro(
  storage: StoragePort = activeStoragePort
): Promise<PomodoroState> {
  const val = await storage.get<PomodoroState>('local:pomodoro');
  return val ? { ...defaultPomodoro, ...val } : { ...defaultPomodoro };
}

export async function setPomodoro(
  state: PomodoroState,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:pomodoro', state);
}

export function watchPomodoro(
  callback: (newState: PomodoroState, oldState?: PomodoroState) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<PomodoroState>('local:pomodoro', (val) => {
    callback(val ? { ...defaultPomodoro, ...val } : { ...defaultPomodoro });
  });
}

// Calendar Cache
export async function getCalendarCache(
  storage: StoragePort = activeStoragePort
): Promise<CalendarCache> {
  const val = await storage.get<CalendarCache>('local:calendarCache');
  return val || { events: [], fetchedAt: 0 };
}

export async function setCalendarCache(
  cache: CalendarCache,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:calendarCache', cache);
}

export function watchCalendarCache(
  callback: (newCache: CalendarCache, oldCache?: CalendarCache) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<CalendarCache>('local:calendarCache', (val) => {
    callback(val || { events: [], fetchedAt: 0 });
  });
}

export async function clearCalendarCache(
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.remove('local:calendarCache');
}

// License
export async function getLicense(
  storage: StoragePort = activeStoragePort
): Promise<LicenseLocal> {
  const val = await storage.get<LicenseLocal>('local:license');
  return val ? { ...defaultLicense, ...val } : { ...defaultLicense };
}

export async function setLicense(
  license: LicenseLocal,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:license', license);
}

// Counters
export async function getCounters(
  storage: StoragePort = activeStoragePort
): Promise<CustomCounter[]> {
  const val = await storage.get<CustomCounter[]>('local:counters');
  return val || [];
}

export async function setCounters(
  counters: CustomCounter[],
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:counters', counters);
}

export function watchCounters(
  callback: (newCounters: CustomCounter[], oldCounters?: CustomCounter[]) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<CustomCounter[]>('local:counters', (val) => {
    callback(val || []);
  });
}

// Countdowns
export async function getCountdowns(
  storage: StoragePort = activeStoragePort
): Promise<CountdownItem[]> {
  const val = await storage.get<CountdownItem[]>('local:countdowns');
  return val || [];
}

export async function setCountdowns(
  items: CountdownItem[],
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:countdowns', items);
}

export function watchCountdowns(
  callback: (newCountdowns: CountdownItem[], oldCountdowns?: CountdownItem[]) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<CountdownItem[]>('local:countdowns', (val) => {
    callback(val || []);
  });
}

// GitHub Cache
export async function getGitHubCache(
  storage: StoragePort = activeStoragePort
): Promise<GitHubCache> {
  const val = await storage.get<GitHubCache>('local:githubCache');
  return val ? { ...defaultGitHubCache, ...val } : { ...defaultGitHubCache };
}

export async function setGitHubCache(
  cache: GitHubCache,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:githubCache', cache);
}

export function watchGitHubCache(
  callback: (newCache: GitHubCache, oldCache?: GitHubCache) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<GitHubCache>('local:githubCache', (val) => {
    callback(val ? { ...defaultGitHubCache, ...val } : { ...defaultGitHubCache });
  });
}

// LeetCode State
export async function getLeetCodeState(
  storage: StoragePort = activeStoragePort
): Promise<LeetCodeState> {
  const val = await storage.get<LeetCodeState>('local:leetcode');
  return val ? { ...defaultLeetCodeState, ...val } : { ...defaultLeetCodeState };
}

export async function setLeetCodeState(
  state: LeetCodeState,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:leetcode', state);
}

export function watchLeetCodeState(
  callback: (newState: LeetCodeState, oldState?: LeetCodeState) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<LeetCodeState>('local:leetcode', (val) => {
    callback(val ? { ...defaultLeetCodeState, ...val } : { ...defaultLeetCodeState });
  });
}

// Sync Passphrase & Meta
export async function getSyncPassphrase(
  storage: StoragePort = activeStoragePort
): Promise<string> {
  const val = await storage.get<string>('local:syncPassphrase');
  return val || '';
}

export async function setSyncPassphrase(
  passphrase: string,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  await storage.set('local:syncPassphrase', passphrase);
}

export async function getSyncMeta(
  storage: StoragePort = activeStoragePort
): Promise<SyncMeta> {
  const val = await storage.get<SyncMeta>('local:syncMeta');
  return val ? { ...defaultSyncMeta, ...val } : { ...defaultSyncMeta };
}

export async function setSyncMeta(
  meta: Partial<SyncMeta>,
  storage: StoragePort = activeStoragePort
): Promise<void> {
  const current = await getSyncMeta(storage);
  await storage.set('local:syncMeta', { ...current, ...meta });
}

export function watchSyncMeta(
  callback: (meta: SyncMeta) => void,
  storage: StoragePort = activeStoragePort
): () => void {
  return storage.watch<SyncMeta>('local:syncMeta', (val) => {
    callback(val ? { ...defaultSyncMeta, ...val } : { ...defaultSyncMeta });
  });
}

// Site disable check helper
export function isSiteDisabled(urlOrHost: string, disabledSites: string[] = []): boolean {
  if (!urlOrHost || !Array.isArray(disabledSites) || disabledSites.length === 0) {
    return false;
  }
  let target = urlOrHost.toLowerCase().trim();
  try {
    if (target.startsWith('http://') || target.startsWith('https://')) {
      const u = new URL(target);
      target = u.hostname.toLowerCase();
    }
  } catch {}

  return disabledSites.some((site) => {
    const s = site.toLowerCase().trim();
    return target === s || target.endsWith('.' + s);
  });
}
