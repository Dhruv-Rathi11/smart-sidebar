/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import {
  remainingMs,
  formatTime,
  nextMode,
  completeSession,
  startTimer,
  pauseTimer,
  resetTimer,
  getModeDuration,
  checkDayReset,
  POMODORO_ALARM_NAME,
} from '../src/lib/pomodoro';
import { PomodoroState } from '@slimbar/shared';
import { PomodoroWidget } from '../src/widgets/PomodoroWidget';
import { getPomodoro, setPomodoro, setSettings, defaultSettings } from '../src/lib/storage';
import { checkStartupPomodoro, playSound } from '../src/entrypoints/background';
import { mockAlarms, mockNotifications, mockOffscreen, mockBrowser } from './setup';

describe('Pomodoro Timer Suite', () => {
  let container: HTMLElement;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    vi.clearAllMocks();

    await setSettings({
      ...defaultSettings,
      focusMin: 25,
      shortMin: 5,
      longMin: 15,
      longEvery: 4,
      autoCycle: false,
    });

    await setPomodoro({
      mode: 'work',
      startedAt: null,
      durationMs: 25 * 60 * 1000,
      pausedRemainingMs: null,
      completedToday: 0,
      dayKey: new Date().toISOString().slice(0, 10),
    });
  });

  afterEach(() => {
    render(null, container);
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('Pure Functions (src/lib/pomodoro.ts)', () => {
    describe('remainingMs', () => {
      it('returns durationMs when timer has not started and is not paused', () => {
        const state: PomodoroState = {
          mode: 'work',
          startedAt: null,
          durationMs: 25 * 60 * 1000,
          pausedRemainingMs: null,
          completedToday: 0,
          dayKey: '2026-11-14',
        };
        expect(remainingMs(state)).toBe(25 * 60 * 1000);
      });

      it('returns pausedRemainingMs when paused', () => {
        const state: PomodoroState = {
          mode: 'work',
          startedAt: null,
          durationMs: 25 * 60 * 1000,
          pausedRemainingMs: 14 * 60 * 1000,
          completedToday: 0,
          dayKey: '2026-11-14',
        };
        expect(remainingMs(state)).toBe(14 * 60 * 1000);
      });

      it('calculates exact remaining time when running based on startedAt', () => {
        const startedAt = 1000000;
        const now = 1005000; // 5000ms elapsed
        const state: PomodoroState = {
          mode: 'work',
          startedAt,
          durationMs: 60 * 1000,
          pausedRemainingMs: null,
          completedToday: 0,
          dayKey: '2026-11-14',
        };
        expect(remainingMs(state, now)).toBe(55 * 1000);
      });

      it('floors at 0 when elapsed exceeds durationMs', () => {
        const startedAt = 1000000;
        const now = 1070000; // 70s elapsed for a 60s timer
        const state: PomodoroState = {
          mode: 'work',
          startedAt,
          durationMs: 60 * 1000,
          pausedRemainingMs: null,
          completedToday: 0,
          dayKey: '2026-11-14',
        };
        expect(remainingMs(state, now)).toBe(0);
      });
    });

    describe('formatTime', () => {
      it('formats milliseconds to mm:ss with zero-padding', () => {
        expect(formatTime(25 * 60 * 1000)).toBe('25:00');
        expect(formatTime(4 * 60 * 1000 + 5 * 1000)).toBe('04:05');
        expect(formatTime(59 * 1000)).toBe('00:59');
        expect(formatTime(0)).toBe('00:00');
      });
    });

    describe('nextMode (autoCycle & longEvery)', () => {
      it('cycles work to shortBreak for sessions 1, 2, 3 when longEvery=4', () => {
        expect(nextMode('work', 1, 4)).toBe('shortBreak');
        expect(nextMode('work', 2, 4)).toBe('shortBreak');
        expect(nextMode('work', 3, 4)).toBe('shortBreak');
      });

      it('cycles work to longBreak every longEvery sessions (e.g. session 4, 8)', () => {
        expect(nextMode('work', 4, 4)).toBe('longBreak');
        expect(nextMode('work', 8, 4)).toBe('longBreak');
      });

      it('cycles shortBreak and longBreak back to work', () => {
        expect(nextMode('shortBreak', 1, 4)).toBe('work');
        expect(nextMode('longBreak', 4, 4)).toBe('work');
      });
    });

    describe('completeSession', () => {
      it('increments completedToday and prepares next mode in idle state when autoCycle=false', () => {
        const state: PomodoroState = {
          mode: 'work',
          startedAt: 1000,
          durationMs: 25 * 60 * 1000,
          pausedRemainingMs: null,
          completedToday: 0,
          dayKey: '2026-11-14',
        };

        const completed = completeSession(
          state,
          { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoCycle: false },
          2000
        );

        expect(completed.completedToday).toBe(1);
        expect(completed.mode).toBe('shortBreak');
        expect(completed.durationMs).toBe(5 * 60 * 1000);
        expect(completed.startedAt).toBeNull();
      });

      it('automatically starts next session when autoCycle=true', () => {
        const state: PomodoroState = {
          mode: 'work',
          startedAt: 1000,
          durationMs: 25 * 60 * 1000,
          pausedRemainingMs: null,
          completedToday: 0,
          dayKey: '2026-11-14',
        };

        const completed = completeSession(
          state,
          { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoCycle: true },
          50000
        );

        expect(completed.completedToday).toBe(1);
        expect(completed.mode).toBe('shortBreak');
        expect(completed.durationMs).toBe(5 * 60 * 1000);
        expect(completed.startedAt).toBe(50000);
      });

      it('resets completedToday when dayKey has changed', () => {
        const yesterdayState: PomodoroState = {
          mode: 'work',
          startedAt: 1000,
          durationMs: 25 * 60 * 1000,
          pausedRemainingMs: null,
          completedToday: 7,
          dayKey: '2026-11-13',
        };

        const todayTimestamp = new Date('2026-11-14T08:00:00Z').getTime();
        const updated = checkDayReset(yesterdayState, todayTimestamp);

        expect(updated.dayKey).toBe('2026-11-14');
        expect(updated.completedToday).toBe(0);
      });
    });

    describe('startTimer, pauseTimer, resetTimer', () => {
      it('startTimer captures startedAt and duration', () => {
        const state: PomodoroState = {
          mode: 'work',
          startedAt: null,
          durationMs: 25 * 60 * 1000,
          pausedRemainingMs: null,
          completedToday: 0,
          dayKey: '2026-11-14',
        };

        const { nextState, durationMs } = startTimer(state, 5000);
        expect(nextState.startedAt).toBe(5000);
        expect(nextState.pausedRemainingMs).toBeNull();
        expect(durationMs).toBe(25 * 60 * 1000);
      });

      it('pauseTimer captures remaining time and clears startedAt', () => {
        const state: PomodoroState = {
          mode: 'work',
          startedAt: 1000,
          durationMs: 60 * 1000,
          pausedRemainingMs: null,
          completedToday: 0,
          dayKey: '2026-11-14',
        };

        const paused = pauseTimer(state, 15000); // 14s elapsed
        expect(paused.startedAt).toBeNull();
        expect(paused.pausedRemainingMs).toBe(46 * 1000);
      });

      it('resetTimer resets to target duration and clears running/paused state', () => {
        const state: PomodoroState = {
          mode: 'work',
          startedAt: 1000,
          durationMs: 60 * 1000,
          pausedRemainingMs: 30 * 1000,
          completedToday: 2,
          dayKey: '2026-11-14',
        };

        const reset = resetTimer(state, 25 * 60 * 1000);
        expect(reset.startedAt).toBeNull();
        expect(reset.pausedRemainingMs).toBeNull();
        expect(reset.durationMs).toBe(25 * 60 * 1000);
      });
    });
  });

  describe('ACCEPTANCE: Worker Suspension & Restart (Fake Clock)', () => {
    it('completed-while-closed: detects completion on background startup, increments completedToday, plays sound and notifies', async () => {
      const startTime = 100000;
      const durationMs = 60 * 1000; // 1-minute timer

      // 1. Timer starts at T0
      await setPomodoro({
        mode: 'work',
        startedAt: startTime,
        durationMs,
        pausedRemainingMs: null,
        completedToday: 0,
        dayKey: new Date(startTime).toISOString().slice(0, 10),
      });

      // 2. Advance clock past completion (e.g. browser was closed for 90 seconds)
      vi.useFakeTimers();
      const restartTime = startTime + 90 * 1000;
      vi.setSystemTime(restartTime);

      // 3. Worker restarts / initializes
      await checkStartupPomodoro();

      // 4. Verify state updated as completed
      const current = await getPomodoro();
      expect(current.completedToday).toBe(1);
      expect(current.mode).toBe('shortBreak');
      expect(current.startedAt).toBeNull(); // idle awaiting next start

      // 5. Verify notification sent
      expect(mockNotifications.create).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'basic',
          title: 'SlimBar Pomodoro',
          message: expect.stringContaining('completed while closed'),
        })
      );

      // 6. Verify offscreen document created and sound played
      expect(mockOffscreen.createDocument).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'offscreen.html',
          reasons: ['AUDIO_PLAYBACK'],
        })
      );
      expect(mockBrowser.runtime.sendMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'PLAY_SOUND',
        })
      );

      vi.useRealTimers();
    });

    it('still-running-on-startup: reschedules alarm for remaining time when worker restarts before completion', async () => {
      const startTime = 100000;
      const durationMs = 60 * 1000; // 60s timer

      await setPomodoro({
        mode: 'work',
        startedAt: startTime,
        durationMs,
        pausedRemainingMs: null,
        completedToday: 0,
        dayKey: new Date(startTime).toISOString().slice(0, 10),
      });

      // Worker restarts after 20 seconds (40 seconds remaining)
      vi.useFakeTimers();
      const restartTime = startTime + 20 * 1000;
      vi.setSystemTime(restartTime);

      await checkStartupPomodoro();

      // Timer should still be running
      const current = await getPomodoro();
      expect(current.startedAt).toBe(startTime);
      expect(current.completedToday).toBe(0);

      // Alarm was rescheduled for the remaining 40s
      expect(mockAlarms.create).toHaveBeenCalledWith(
        POMODORO_ALARM_NAME,
        expect.objectContaining({
          when: startTime + durationMs,
        })
      );

      vi.useRealTimers();
    });
  });

  describe('PomodoroWidget UI (Preact Component)', () => {
    it('renders mm:ss, mode label, and SVG progress ring in expanded view', async () => {
      render(h(PomodoroWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('.sb-pomodoro-timer-digits')).not.toBeNull();
      });

      expect(container.querySelector('.sb-pomodoro-timer-digits')?.textContent).toBe('25:00');
      expect(container.textContent).toContain('Work');

      // SVG Progress Ring exists
      const circle = container.querySelector('.sb-progress-ring-circle');
      expect(circle).not.toBeNull();
      expect(circle?.getAttribute('stroke-dasharray')).toBeDefined();

      // Buttons exist
      const startBtn = container.querySelector('button[aria-label="Start timer"]');
      const resetBtn = container.querySelector('button[aria-label="Reset timer"]');
      expect(startBtn).not.toBeNull();
      expect(resetBtn).not.toBeNull();
    });

    it('renders tiny progress ring in collapsed view', async () => {
      render(h(PomodoroWidget, { size: 'compact' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('.sb-pomodoro-compact')).not.toBeNull();
      });

      const compact = container.querySelector('.sb-pomodoro-compact');
      expect(compact?.querySelector('svg')).not.toBeNull();
      expect(compact?.textContent).toContain('25:00');
      expect(compact?.textContent).toContain('Work');
      expect(compact?.querySelector('button[aria-label="Start pomodoro"]')).not.toBeNull();
    });

    it('starts and pauses timer on button click and updates alarms', async () => {
      render(h(PomodoroWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('button[aria-label="Start timer"]')).not.toBeNull();
      });

      // 1. Click Start
      const startBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Start timer"]')!;
      startBtn.click();

      await vi.waitFor(async () => {
        const state = await getPomodoro();
        expect(state.startedAt).not.toBeNull();
        expect(mockAlarms.create).toHaveBeenCalledWith(
          POMODORO_ALARM_NAME,
          expect.any(Object)
        );
      });

      // 2. Click Pause
      await vi.waitFor(() => {
        expect(container.querySelector('button[aria-label="Pause timer"]')).not.toBeNull();
      });

      const pauseBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Pause timer"]')!;
      pauseBtn.click();

      await vi.waitFor(async () => {
        const state = await getPomodoro();
        expect(state.startedAt).toBeNull();
        expect(state.pausedRemainingMs).toBeGreaterThan(0);
        expect(mockAlarms.clear).toHaveBeenCalled();
      });
    });

    it('resets timer on Reset button click', async () => {
      await setPomodoro({
        mode: 'work',
        startedAt: null,
        durationMs: 25 * 60 * 1000,
        pausedRemainingMs: 10 * 60 * 1000,
        completedToday: 3,
        dayKey: '2026-11-14',
      });

      render(h(PomodoroWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('.sb-pomodoro-timer-digits')?.textContent).toBe('10:00');
      });

      const resetBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Reset timer"]')!;
      resetBtn.click();

      await vi.waitFor(async () => {
        const state = await getPomodoro();
        expect(state.pausedRemainingMs).toBeNull();
        expect(state.durationMs).toBe(25 * 60 * 1000);
        expect(container.querySelector('.sb-pomodoro-timer-digits')?.textContent).toBe('25:00');
      });
    });

    it('switches modes when mode tabs are clicked', async () => {
      render(h(PomodoroWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelectorAll('button[role="tab"]').length).toBe(3);
      });

      const tabs = container.querySelectorAll<HTMLButtonElement>('button[role="tab"]');
      // Click Break tab (shortBreak, 5 min)
      tabs[1]!.click();

      await vi.waitFor(async () => {
        const state = await getPomodoro();
        expect(state.mode).toBe('shortBreak');
        expect(state.durationMs).toBe(5 * 60 * 1000);
        expect(container.querySelector('.sb-pomodoro-timer-digits')?.textContent).toBe('05:00');
      });
    });

    it('displays Pro flags for stats and custom sounds', async () => {
      render(h(PomodoroWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.textContent).toContain('PRO');
        expect(container.textContent).toContain('Focus Stats & Custom Sounds');
      });
    });
  });
});

