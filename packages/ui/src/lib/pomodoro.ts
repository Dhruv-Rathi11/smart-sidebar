import { PomodoroMode, PomodoroState } from '@slimbar/shared';

export const POMODORO_ALARM_NAME = 'pomodoro-end';

export interface PomodoroSettings {
  focusMin?: number;
  shortMin?: number;
  longMin?: number;
  longEvery?: number;
  autoCycle?: boolean;
}

/**
 * Pure function: calculates remaining milliseconds.
 * remaining = durationMs - (Date.now() - startedAt)
 * If paused, returns pausedRemainingMs.
 * If not started, returns durationMs.
 */
export function remainingMs(state: PomodoroState, now?: number): number {
  if (state.pausedRemainingMs !== null) {
    return Math.max(0, state.pausedRemainingMs);
  }
  if (state.startedAt !== null) {
    const currentNow = now ?? Date.now();
    const elapsed = currentNow - state.startedAt;
    return Math.max(0, state.durationMs - elapsed);
  }
  return Math.max(0, state.durationMs);
}

/**
 * Formats milliseconds into mm:ss string.
 */
export function formatTime(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

/**
 * Computes next mode based on completed sessions and longEvery setting.
 * Work sessions cycle to shortBreak, or longBreak every longEvery sessions (default: 4).
 * Breaks cycle back to work.
 */
export function nextMode(
  currentMode: PomodoroMode,
  completedToday: number,
  longEvery: number = 4
): PomodoroMode {
  if (currentMode === 'work') {
    if (completedToday > 0 && completedToday % longEvery === 0) {
      return 'longBreak';
    }
    return 'shortBreak';
  }
  return 'work';
}

/**
 * Gets duration in ms for a mode given settings.
 */
export function getModeDuration(
  mode: PomodoroMode,
  settings?: PomodoroSettings
): number {
  const focusMin = settings?.focusMin ?? 25;
  const shortMin = settings?.shortMin ?? 5;
  const longMin = settings?.longMin ?? 15;

  switch (mode) {
    case 'work':
      return focusMin * 60 * 1000;
    case 'shortBreak':
      return shortMin * 60 * 1000;
    case 'longBreak':
      return longMin * 60 * 1000;
  }
}

/**
 * Gets current day key (YYYY-MM-DD).
 */
export function getDayKey(now?: number): string {
  return new Date(now ?? Date.now()).toISOString().slice(0, 10);
}

/**
 * Resets completedToday if the day has changed.
 */
export function checkDayReset(state: PomodoroState, now?: number): PomodoroState {
  const today = getDayKey(now);
  if (state.dayKey !== today) {
    return {
      ...state,
      dayKey: today,
      completedToday: 0,
    };
  }
  return state;
}

/**
 * Handles completing a session.
 * Increments completedToday on work session completion.
 * Determines next mode (autoCycle starts immediately, otherwise idle).
 */
export function completeSession(
  state: PomodoroState,
  settings?: PomodoroSettings,
  now?: number
): PomodoroState {
  const resetState = checkDayReset(state, now);
  const currentTime = now ?? Date.now();
  const longEvery = settings?.longEvery ?? 4;
  const autoCycle = settings?.autoCycle ?? false;

  let newCompletedToday = resetState.completedToday;
  let targetMode: PomodoroMode;

  if (resetState.mode === 'work') {
    newCompletedToday += 1;
    targetMode = nextMode('work', newCompletedToday, longEvery);
  } else {
    targetMode = 'work';
  }

  const durationMs = getModeDuration(targetMode, settings);

  if (autoCycle) {
    return {
      mode: targetMode,
      startedAt: currentTime,
      durationMs,
      pausedRemainingMs: null,
      completedToday: newCompletedToday,
      dayKey: resetState.dayKey,
    };
  }

  // Idle state waiting for user to start next session
  return {
    mode: targetMode,
    startedAt: null,
    durationMs,
    pausedRemainingMs: null,
    completedToday: newCompletedToday,
    dayKey: resetState.dayKey,
  };
}

/**
 * Starts or resumes timer.
 */
export function startTimer(
  state: PomodoroState,
  now?: number
): { nextState: PomodoroState; durationMs: number } {
  const duration = state.pausedRemainingMs ?? state.durationMs;
  const currentTime = now ?? Date.now();

  const nextState: PomodoroState = {
    ...state,
    startedAt: currentTime,
    durationMs: duration,
    pausedRemainingMs: null,
  };

  return { nextState, durationMs: duration };
}

/**
 * Pauses active timer and captures remaining time.
 */
export function pauseTimer(state: PomodoroState, now?: number): PomodoroState {
  if (state.startedAt === null) return state;
  const left = remainingMs(state, now);
  return {
    ...state,
    startedAt: null,
    pausedRemainingMs: left,
  };
}

/**
 * Resets timer to specified duration (or default for mode).
 */
export function resetTimer(state: PomodoroState, durationMs: number): PomodoroState {
  return {
    ...state,
    startedAt: null,
    durationMs,
    pausedRemainingMs: null,
  };
}

