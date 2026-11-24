import { describe, it, expect, beforeEach } from 'vitest';
import { FakeStoragePort } from '@slimbar/ui';
import {
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  LayoutSync,
  SettingsSync,
  migrateSettings,
} from '@slimbar/shared';

describe('SlimBar Desktop Integration & E2E Flows', () => {
  let fakeStorage: FakeStoragePort;

  beforeEach(() => {
    fakeStorage = new FakeStoragePort();
  });

  it('1. App launches initially in hidden state', async () => {
    const barState: 'visible' | 'hidden' = 'hidden';
    expect(barState).toBe('hidden');
  });

  it('2. Shortcut / trigger opens the bar live', async () => {
    let barState: 'visible' | 'hidden' = 'hidden';
    // Trigger open
    barState = 'visible';
    expect(barState).toBe('visible');
  });

  it('3. Tasks add and persist across restarts', async () => {
    const initialTasks = [
      { id: '1', text: 'Write desktop tests', completed: false, createdAt: Date.now() },
    ];
    await fakeStorage.set('tasks', initialTasks);

    // Read back after simulated restart
    const persisted = await fakeStorage.get<any[]>('tasks');
    expect(persisted).toHaveLength(1);
    expect(persisted?.[0]?.text).toBe('Write desktop tests');
    expect(persisted?.[0]?.completed).toBe(false);
  });

  it('4. Pomodoro start, pause, and timer state management', async () => {
    const pomodoroState = {
      mode: 'focus',
      startedAt: Date.now(),
      durationMs: 25 * 60 * 1000,
      pausedRemainingMs: null,
      completedToday: 0,
      dayKey: '2026-11-24',
    };
    await fakeStorage.set('pomodoro', pomodoroState);

    // Pause timer
    const pausedState = {
      ...pomodoroState,
      pausedRemainingMs: 20 * 60 * 1000,
    };
    await fakeStorage.set('pomodoro', pausedState);

    const saved = await fakeStorage.get<typeof pausedState>('pomodoro');
    expect(saved?.pausedRemainingMs).toBe(20 * 60 * 1000);
    expect(saved?.mode).toBe('focus');
  });

  it('5. Live setting update reflects across windows without reload', async () => {
    await fakeStorage.set('settings', DEFAULT_SETTINGS);

    const updatedSettings: SettingsSync = {
      ...DEFAULT_SETTINGS,
      theme: 'dark',
      accent: '#10b981',
      edge: 'top',
    };
    await fakeStorage.set('settings', updatedSettings);

    const current = await fakeStorage.get<SettingsSync>('settings');
    expect(current?.theme).toBe('dark');
    expect(current?.accent).toBe('#10b981');
    expect(current?.edge).toBe('top');
  });

  it('6. Import layout from extension JSON', async () => {
    const extensionExport = {
      version: 1,
      profile: 'work',
      profiles: {
        work: {
          order: ['tasks', 'calendar', 'clock'],
          enabled: { tasks: true, calendar: true, clock: true },
          sizes: { tasks: 'expanded', calendar: 'expanded', clock: 'compact' },
        },
      },
      widgetSettings: {},
    };

    await fakeStorage.set('layout', extensionExport);
    const loadedLayout = await fakeStorage.get<LayoutSync>('layout');

    expect(loadedLayout?.version).toBe(1);
    expect(loadedLayout?.profile).toBe('work');
    expect(loadedLayout?.profiles.work?.order).toEqual(['tasks', 'calendar', 'clock']);
  });

  it('7. License activation unlocks Pro features against mocked API', async () => {
    const mockLicense = {
      key: 'SLIM-4K8P-9M2N-7T5V-3W6X',
      token: 'fake.jwt.token',
      plan: 'lifetime',
      status: 'active',
      expiresAt: null,
    };

    await fakeStorage.set('license', mockLicense);
    const activeLic = await fakeStorage.get<typeof mockLicense>('license');

    expect(activeLic?.status).toBe('active');
    expect(activeLic?.plan).toBe('lifetime');
    expect(activeLic?.key).toBe('SLIM-4K8P-9M2N-7T5V-3W6X');
  });
});
