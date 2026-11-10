import {
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  LayoutSync,
  LayoutSyncSchema,
  SettingsSync,
  SettingsSyncSchema,
  STORAGE_KEYS,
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
} from '@slimbar/shared';
import { z } from 'zod';

// Helper for chrome.storage.sync
export async function getSettings(): Promise<SettingsSync> {
  try {
    const raw = await chrome.storage.sync.get(STORAGE_KEYS.SETTINGS);
    const parsed = SettingsSyncSchema.safeParse(raw[STORAGE_KEYS.SETTINGS]);
    return parsed.success ? parsed.data : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function setSettings(settings: Partial<SettingsSync>): Promise<void> {
  const current = await getSettings();
  const merged = { ...current, ...settings };
  const validated = SettingsSyncSchema.parse(merged);
  await chrome.storage.sync.set({ [STORAGE_KEYS.SETTINGS]: validated });
}

// Helper for layout profile
export async function getLayout(): Promise<LayoutSync> {
  try {
    const raw = await chrome.storage.sync.get(STORAGE_KEYS.LAYOUT);
    const parsed = LayoutSyncSchema.safeParse(raw[STORAGE_KEYS.LAYOUT]);
    return parsed.success ? parsed.data : DEFAULT_LAYOUT;
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export async function setLayout(layout: LayoutSync): Promise<void> {
  const validated = LayoutSyncSchema.parse(layout);
  await chrome.storage.sync.set({ [STORAGE_KEYS.LAYOUT]: validated });
}

// Helper for chrome.storage.local (tasks)
export async function getTasks(): Promise<TaskItem[]> {
  try {
    const raw = await chrome.storage.local.get(STORAGE_KEYS.TASKS);
    const parsed = z.array(TaskItemSchema).safeParse(raw[STORAGE_KEYS.TASKS]);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export async function setTasks(tasks: TaskItem[]): Promise<void> {
  const validated = z.array(TaskItemSchema).parse(tasks);
  await chrome.storage.local.set({ [STORAGE_KEYS.TASKS]: validated });
}

// Helper for notes
export async function getNotes(): Promise<string> {
  try {
    const raw = await chrome.storage.local.get(STORAGE_KEYS.NOTES);
    return typeof raw[STORAGE_KEYS.NOTES] === 'string' ? raw[STORAGE_KEYS.NOTES] : '';
  } catch {
    return '';
  }
}

export async function setNotes(notes: string): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.NOTES]: notes });
}

// Helper for Pomodoro
export async function getPomodoro(): Promise<PomodoroState> {
  try {
    const raw = await chrome.storage.local.get(STORAGE_KEYS.POMODORO);
    const parsed = PomodoroStateSchema.safeParse(raw[STORAGE_KEYS.POMODORO]);
    return parsed.success ? parsed.data : {
      mode: 'work',
      startedAt: null,
      durationMs: 25 * 60 * 1000,
      pausedRemainingMs: null,
      completedToday: 0,
      dayKey: new Date().toISOString().slice(0, 10),
    };
  } catch {
    return {
      mode: 'work',
      startedAt: null,
      durationMs: 25 * 60 * 1000,
      pausedRemainingMs: null,
      completedToday: 0,
      dayKey: new Date().toISOString().slice(0, 10),
    };
  }
}

export async function setPomodoro(state: PomodoroState): Promise<void> {
  const validated = PomodoroStateSchema.parse(state);
  await chrome.storage.local.set({ [STORAGE_KEYS.POMODORO]: validated });
}

// Helper for Calendar Cache
export async function getCalendarCache(): Promise<CalendarCache> {
  try {
    const raw = await chrome.storage.local.get(STORAGE_KEYS.CALENDAR_CACHE);
    const parsed = CalendarCacheSchema.safeParse(raw[STORAGE_KEYS.CALENDAR_CACHE]);
    return parsed.success ? parsed.data : { fetchedAt: 0, events: [] };
  } catch {
    return { fetchedAt: 0, events: [] };
  }
}

export async function setCalendarCache(cache: CalendarCache): Promise<void> {
  const validated = CalendarCacheSchema.parse(cache);
  await chrome.storage.local.set({ [STORAGE_KEYS.CALENDAR_CACHE]: validated });
}

// Helper for License
export async function getLicense(): Promise<LicenseLocal> {
  try {
    const raw = await chrome.storage.local.get(STORAGE_KEYS.LICENSE);
    const parsed = LicenseLocalSchema.safeParse(raw[STORAGE_KEYS.LICENSE]);
    if (parsed.success) return parsed.data;
  } catch (_err) {
    // Default to newly generated instance ID
  }
  
  // Create or return default with instance ID
  const newInstanceId = crypto.randomUUID();
  const defaultLicense: LicenseLocal = {
    token: null,
    key: null,
    plan: null,
    checkedAt: 0,
    instanceId: newInstanceId,
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.LICENSE]: defaultLicense });
  return defaultLicense;
}

export async function setLicense(license: LicenseLocal): Promise<void> {
  const validated = LicenseLocalSchema.parse(license);
  await chrome.storage.local.set({ [STORAGE_KEYS.LICENSE]: validated });
}

// Helper for Counters & Countdowns
export async function getCounters(): Promise<CustomCounter[]> {
  try {
    const raw = await chrome.storage.local.get(STORAGE_KEYS.COUNTERS);
    const parsed = z.array(CustomCounterSchema).safeParse(raw[STORAGE_KEYS.COUNTERS]);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export async function setCounters(counters: CustomCounter[]): Promise<void> {
  const validated = z.array(CustomCounterSchema).parse(counters);
  await chrome.storage.local.set({ [STORAGE_KEYS.COUNTERS]: validated });
}

export async function getCountdowns(): Promise<CountdownItem[]> {
  try {
    const raw = await chrome.storage.local.get(STORAGE_KEYS.COUNTDOWNS);
    const parsed = z.array(CountdownItemSchema).safeParse(raw[STORAGE_KEYS.COUNTDOWNS]);
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export async function setCountdowns(items: CountdownItem[]): Promise<void> {
  const validated = z.array(CountdownItemSchema).parse(items);
  await chrome.storage.local.set({ [STORAGE_KEYS.COUNTDOWNS]: validated });
}

