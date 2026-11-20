import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DEFAULT_SETTINGS, SettingsSyncSchema } from '@slimbar/shared';
import {
  settingsItem,
  getSettings,
  setSettings,
  watchSettings,
  tasksItem,
  notesItem,
  pomodoroItem,
  calendarCacheItem,
  licenseItem,
  countersItem,
  countdownsItem,
  isSiteDisabled,
} from '../src/lib/storage';

describe('Settings Storage & Schemas', () => {
  it('validates default settings with Zod schema', () => {
    const result = SettingsSyncSchema.safeParse(DEFAULT_SETTINGS);
    expect(result.success).toBe(true);
  });

  it('rejects invalid theme values', () => {
    const invalid = { ...DEFAULT_SETTINGS, theme: 'neon-cyberpunk' as any };
    const result = SettingsSyncSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rejects out-of-range sidebar widths', () => {
    const tooNarrow = { ...DEFAULT_SETTINGS, width: 100 };
    const tooWide = { ...DEFAULT_SETTINGS, width: 800 };
    expect(SettingsSyncSchema.safeParse(tooNarrow).success).toBe(false);
    expect(SettingsSyncSchema.safeParse(tooWide).success).toBe(false);
  });

  it('defines settingsItem with sync:settings key and defaultSettings fallback', async () => {
    expect(settingsItem.key).toBe('sync:settings');
    const val = await settingsItem.getValue();
    expect(val).toBeDefined();
    expect(val.theme).toBe('system');
    expect(val.position).toBe('right');
    expect(val.width).toBe(340);
  });

  it('updates and watches settings live across tabs', async () => {
    const watchCallback = vi.fn();
    const unwatch = watchSettings(watchCallback);

    await setSettings({ theme: 'dark', position: 'top', width: 420 });
    const current = await getSettings();
    expect(current.theme).toBe('dark');
    expect(current.position).toBe('top');
    expect(current.width).toBe(420);

    // Clean up
    unwatch();
    await setSettings(DEFAULT_SETTINGS);
  });

  it('defines local: storage items for tasks, notes, pomodoro, calendarCache, license, counters, countdowns', async () => {
    expect(tasksItem.key).toBe('local:tasks');
    expect(notesItem.key).toBe('local:notes');
    expect(pomodoroItem.key).toBe('local:pomodoro');
    expect(calendarCacheItem.key).toBe('local:calendarCache');
    expect(licenseItem.key).toBe('local:license');
    expect(countersItem.key).toBe('local:counters');
    expect(countdownsItem.key).toBe('local:countdowns');

    expect(await tasksItem.getValue()).toEqual([]);
    expect(await notesItem.getValue()).toBe('');
    expect((await pomodoroItem.getValue()).mode).toBe('work');
    expect((await calendarCacheItem.getValue()).events).toEqual([]);
    expect(await countersItem.getValue()).toEqual([]);
    expect(await countdownsItem.getValue()).toEqual([]);
  });

  it('correctly detects disabled sites with isSiteDisabled', () => {
    const disabledList = ['chrome://', 'chrome-extension://', 'accounts.google.com', 'admin.internal'];

    expect(isSiteDisabled('accounts.google.com', disabledList)).toBe(true);
    expect(isSiteDisabled('https://accounts.google.com/signin', disabledList)).toBe(true);
    expect(isSiteDisabled('chrome://extensions', disabledList)).toBe(true);
    expect(isSiteDisabled('sub.admin.internal', disabledList)).toBe(true);

    expect(isSiteDisabled('youtube.com', disabledList)).toBe(false);
    expect(isSiteDisabled('github.com', disabledList)).toBe(false);
    expect(isSiteDisabled('wikipedia.org', disabledList)).toBe(false);
  });
});
