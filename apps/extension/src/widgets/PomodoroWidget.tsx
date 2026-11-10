import { useEffect, useState } from 'preact/hooks';
import { PomodoroMode, PomodoroState } from '@slimbar/shared';
import { getPomodoro, setPomodoro } from '../lib/storage';
import { clearPomodoroAlarm, schedulePomodoroAlarm } from '../lib/alarms';
import { WidgetProps } from '../registry/types';

const MODE_DURATIONS: Record<PomodoroMode, number> = {
  work: 25 * 60 * 1000,
  shortBreak: 5 * 60 * 1000,
  longBreak: 15 * 60 * 1000,
};

export function PomodoroWidget({ size }: WidgetProps) {
  const [state, setState] = useState<PomodoroState>({
    mode: 'work',
    startedAt: null,
    durationMs: MODE_DURATIONS.work,
    pausedRemainingMs: null,
    completedToday: 0,
    dayKey: new Date().toISOString().slice(0, 10),
  });

  const [remainingMs, setRemainingMs] = useState<number>(MODE_DURATIONS.work);

  // Load from chrome.storage
  useEffect(() => {
    getPomodoro().then((saved) => {
      setState(saved);
      calculateRemaining(saved);
    });

    const handleStorageChange = (changes: any, area: string) => {
      if (area === 'local' && changes['slimbar:pomodoro']) {
        const newVal = changes['slimbar:pomodoro'].newValue;
        if (newVal) {
          setState(newVal);
          calculateRemaining(newVal);
        }
      }
    };
    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => chrome.storage.onChanged.removeListener(handleStorageChange);
  }, []);

  const calculateRemaining = (currState: PomodoroState) => {
    if (currState.pausedRemainingMs !== null) {
      setRemainingMs(currState.pausedRemainingMs);
    } else if (currState.startedAt !== null) {
      const elapsed = Date.now() - currState.startedAt;
      const left = Math.max(0, currState.durationMs - elapsed);
      setRemainingMs(left);
    } else {
      setRemainingMs(currState.durationMs);
    }
  };

  // Timer tick effect while active
  useEffect(() => {
    if (!state.startedAt) return;

    const interval = setInterval(() => {
      const elapsed = Date.now() - (state.startedAt || Date.now());
      const left = Math.max(0, state.durationMs - elapsed);
      setRemainingMs(left);
      if (left <= 0) {
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [state.startedAt, state.durationMs]);

  const handleStart = async () => {
    const duration = state.pausedRemainingMs ?? state.durationMs;
    const now = Date.now();
    const updated: PomodoroState = {
      ...state,
      startedAt: now,
      durationMs: duration,
      pausedRemainingMs: null,
    };
    setState(updated);
    await setPomodoro(updated);
    await schedulePomodoroAlarm(duration);
  };

  const handlePause = async () => {
    if (!state.startedAt) return;
    const elapsed = Date.now() - state.startedAt;
    const left = Math.max(0, state.durationMs - elapsed);

    const updated: PomodoroState = {
      ...state,
      startedAt: null,
      pausedRemainingMs: left,
    };
    setState(updated);
    await setPomodoro(updated);
    await clearPomodoroAlarm();
  };

  const handleReset = async () => {
    const defaultDuration = MODE_DURATIONS[state.mode];
    const updated: PomodoroState = {
      ...state,
      startedAt: null,
      durationMs: defaultDuration,
      pausedRemainingMs: null,
    };
    setState(updated);
    setRemainingMs(defaultDuration);
    await setPomodoro(updated);
    await clearPomodoroAlarm();
  };

  const handleSwitchMode = async (mode: PomodoroMode) => {
    const dur = MODE_DURATIONS[mode];
    const updated: PomodoroState = {
      ...state,
      mode,
      startedAt: null,
      durationMs: dur,
      pausedRemainingMs: null,
    };
    setState(updated);
    setRemainingMs(dur);
    await setPomodoro(updated);
    await clearPomodoroAlarm();
  };

  const minutes = Math.floor(remainingMs / 60000).toString().padStart(2, '0');
  const seconds = Math.floor((remainingMs % 60000) / 1000).toString().padStart(2, '0');
  const isRunning = state.startedAt !== null;

  return (
    <div class="sb-widget-card">
      <div class="sb-widget-header">
        <div class="sb-widget-title-group">
          <span>Focus Timer</span>
        </div>
        <span style={{ fontSize: '11px', color: 'var(--sb-accent)', fontWeight: 600 }}>
          {state.completedToday} done
        </span>
      </div>

      <div style={{ display: 'flex', gap: '4px', background: 'var(--sb-surface-subtle)', borderRadius: '6px', padding: '2px' }}>
        <button
          onClick={() => handleSwitchMode('work')}
          class={`sb-tab-btn ${state.mode === 'work' ? 'active' : ''}`}
        >
          Work
        </button>
        <button
          onClick={() => handleSwitchMode('shortBreak')}
          class={`sb-tab-btn ${state.mode === 'shortBreak' ? 'active' : ''}`}
        >
          Break
        </button>
        <button
          onClick={() => handleSwitchMode('longBreak')}
          class={`sb-tab-btn ${state.mode === 'longBreak' ? 'active' : ''}`}
        >
          Long
        </button>
      </div>

      <div style={{ textAlign: 'center', margin: '4px 0' }}>
        <div style={{ fontSize: '32px', fontWeight: '700', letterSpacing: '-0.5px', color: 'var(--sb-text-main)' }}>
          {minutes}:{seconds}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
        {isRunning ? (
          <button
            onClick={handlePause}
            class="sb-btn-icon"
            style={{ padding: '6px 14px', borderRadius: '6px', background: 'var(--sb-border)', color: 'var(--sb-text-main)', fontWeight: 600 }}
          >
            Pause
          </button>
        ) : (
          <button
            onClick={handleStart}
            class="sb-btn-icon"
            style={{ padding: '6px 16px', borderRadius: '6px', background: 'var(--sb-accent)', color: 'var(--sb-accent-contrast)', fontWeight: 600 }}
          >
            Start
          </button>
        )}
        <button
          onClick={handleReset}
          class="sb-btn-icon"
          style={{ padding: '6px 12px', borderRadius: '6px', background: 'var(--sb-surface-subtle)' }}
        >
          Reset
        </button>
      </div>
    </div>
  );
}

