import { useEffect, useState, useMemo } from 'preact/hooks';
import { PomodoroMode, PomodoroState, Settings } from '@slimbar/shared';
import { getPomodoro, setPomodoro, watchPomodoro, getSettings, watchSettings, defaultSettings } from '../lib/storage';
import { clearPomodoroAlarm, schedulePomodoroAlarm } from '../lib/alarms';
import {
  remainingMs,
  formatTime,
  startTimer,
  pauseTimer,
  resetTimer,
  getModeDuration,
  checkDayReset,
} from '../lib/pomodoro';
import { WidgetProps } from '../registry/types';

export function PomodoroWidget({ size = 'compact' }: WidgetProps) {
  const [state, setState] = useState<PomodoroState>({
    mode: 'work',
    startedAt: null,
    durationMs: 25 * 60 * 1000,
    pausedRemainingMs: null,
    completedToday: 0,
    dayKey: new Date().toISOString().slice(0, 10),
  });

  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [, setTick] = useState(0);

  // Load state and settings, and watch for live updates
  useEffect(() => {
    let isMounted = true;

    getPomodoro().then((saved) => {
      if (isMounted && saved) {
        setState(checkDayReset(saved));
      }
    });

    getSettings().then((s) => {
      if (isMounted && s) {
        setSettings(s);
      }
    });

    const unwatchPomodoro = watchPomodoro((newPomodoro) => {
      if (isMounted && newPomodoro) {
        setState(checkDayReset(newPomodoro));
      }
    });

    const unwatchSettings = watchSettings((newSettings) => {
      if (isMounted && newSettings) {
        setSettings(newSettings);
      }
    });

    return () => {
      isMounted = false;
      if (typeof unwatchPomodoro === 'function') unwatchPomodoro();
      if (typeof unwatchSettings === 'function') unwatchSettings();
    };
  }, []);

  // UI interval: purely triggers re-renders while timer is running
  // remainingMs(state) calculates the exact ground truth time on the fly
  useEffect(() => {
    if (state.startedAt === null) return;

    const interval = setInterval(() => {
      setTick((t) => t + 1);
    }, 250);

    return () => clearInterval(interval);
  }, [state.startedAt]);

  const currentRemaining = remainingMs(state);
  const timeFormatted = formatTime(currentRemaining);
  const isRunning = state.startedAt !== null;

  // Fraction remaining for SVG progress ring (0 to 1)
  const totalDuration = state.durationMs || 1;
  const progress = Math.min(1, Math.max(0, currentRemaining / totalDuration));

  const handleStart = async () => {
    const { nextState, durationMs } = startTimer(state);
    setState(nextState);
    await setPomodoro(nextState);
    await schedulePomodoroAlarm(durationMs);
  };

  const handlePause = async () => {
    const paused = pauseTimer(state);
    setState(paused);
    await setPomodoro(paused);
    await clearPomodoroAlarm();
  };

  const handleReset = async () => {
    const defaultDur = getModeDuration(state.mode, settings);
    const reset = resetTimer(state, defaultDur);
    setState(reset);
    await setPomodoro(reset);
    await clearPomodoroAlarm();
  };

  const handleSwitchMode = async (mode: PomodoroMode) => {
    const dur = getModeDuration(mode, settings);
    const updated: PomodoroState = {
      ...state,
      mode,
      startedAt: null,
      durationMs: dur,
      pausedRemainingMs: null,
    };
    setState(updated);
    await setPomodoro(updated);
    await clearPomodoroAlarm();
  };

  // Ring colors
  const modeColor =
    state.mode === 'work'
      ? 'var(--accent, #3b82f6)'
      : state.mode === 'shortBreak'
      ? '#10b981'
      : '#8b5cf6';

  const modeLabel =
    state.mode === 'work'
      ? 'Work'
      : state.mode === 'shortBreak'
      ? 'Short Break'
      : 'Long Break';

  // Collapsed view (compact / icon)
  if (size === 'compact' || size === 'icon') {
    // Tiny SVG progress ring (diameter 24px, radius 9, circumference = 2 * PI * 9 ≈ 56.55)
    const tinyR = 9;
    const tinyCircumference = 2 * Math.PI * tinyR;
    const tinyOffset = tinyCircumference * (1 - progress);

    return (
      <div
        class="sb-pomodoro-compact"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '2px 0',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {/* Tiny SVG progress ring */}
          <div style={{ position: 'relative', width: '24px', height: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" style={{ transform: 'rotate(-90deg)' }}>
              <circle
                cx="12"
                cy="12"
                r={tinyR}
                fill="none"
                stroke="var(--border, rgba(51, 65, 85, 0.4))"
                stroke-width="2.5"
              />
              <circle
                cx="12"
                cy="12"
                r={tinyR}
                fill="none"
                stroke={modeColor}
                stroke-width="2.5"
                stroke-dasharray={tinyCircumference}
                stroke-dashoffset={tinyOffset}
                stroke-linecap="round"
              />
            </svg>
            <span style={{ position: 'absolute', fontSize: '9px' }}>
              {isRunning ? '▶' : '⏸'}
            </span>
          </div>

          <span
            style={{
              fontSize: '13px',
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--fg, #f8fafc)',
            }}
          >
            {timeFormatted}
          </span>
          <span style={{ fontSize: '11px', color: 'var(--fg-muted, #94a3b8)' }}>
            ({modeLabel})
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span
            style={{
              fontSize: '11px',
              padding: '1px 6px',
              borderRadius: '8px',
              background: 'var(--surface-subtle, #172033)',
              color: 'var(--fg-muted, #94a3b8)',
            }}
            title={`${state.completedToday} sessions completed today`}
          >
            🍅 {state.completedToday}
          </span>

          {isRunning ? (
            <button
              type="button"
              onClick={handlePause}
              class="sb-btn-mini"
              aria-label="Pause pomodoro"
              title="Pause timer"
              style={{
                background: 'var(--surface-subtle, #172033)',
                border: '1px solid var(--border, rgba(51, 65, 85, 0.7))',
                color: 'var(--fg, #f8fafc)',
                cursor: 'pointer',
                borderRadius: '4px',
                padding: '2px 8px',
                fontSize: '11px',
              }}
            >
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              class="sb-btn-mini"
              aria-label="Start pomodoro"
              title="Start timer"
              style={{
                background: 'var(--accent, #3b82f6)',
                border: 'none',
                color: 'var(--accent-contrast, #ffffff)',
                cursor: 'pointer',
                borderRadius: '4px',
                padding: '2px 8px',
                fontSize: '11px',
                fontWeight: 600,
              }}
            >
              Start
            </button>
          )}
        </div>
      </div>
    );
  }

  // Expanded view
  // Large SVG ring (diameter 120px, radius 48, circumference = 2 * PI * 48 ≈ 301.59)
  const ringRadius = 48;
  const circumference = 2 * Math.PI * ringRadius;
  const strokeOffset = circumference * (1 - progress);

  return (
    <div class="sb-pomodoro-expanded" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {/* Mode switcher tabs */}
      <div
        role="tablist"
        aria-label="Pomodoro Mode Selector"
        style={{
          display: 'flex',
          gap: '4px',
          background: 'var(--surface-subtle, #172033)',
          borderRadius: '8px',
          padding: '3px',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={state.mode === 'work'}
          onClick={() => handleSwitchMode('work')}
          style={{
            flex: 1,
            padding: '5px 8px',
            fontSize: '11px',
            fontWeight: 600,
            borderRadius: '6px',
            border: 'none',
            cursor: 'pointer',
            background: state.mode === 'work' ? 'var(--accent, #3b82f6)' : 'transparent',
            color: state.mode === 'work' ? 'var(--accent-contrast, #ffffff)' : 'var(--fg-muted, #94a3b8)',
            transition: 'all 120ms ease',
          }}
        >
          Work ({settings.focusMin ?? 25}m)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={state.mode === 'shortBreak'}
          onClick={() => handleSwitchMode('shortBreak')}
          style={{
            flex: 1,
            padding: '5px 8px',
            fontSize: '11px',
            fontWeight: 600,
            borderRadius: '6px',
            border: 'none',
            cursor: 'pointer',
            background: state.mode === 'shortBreak' ? '#10b981' : 'transparent',
            color: state.mode === 'shortBreak' ? '#ffffff' : 'var(--fg-muted, #94a3b8)',
            transition: 'all 120ms ease',
          }}
        >
          Break ({settings.shortMin ?? 5}m)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={state.mode === 'longBreak'}
          onClick={() => handleSwitchMode('longBreak')}
          style={{
            flex: 1,
            padding: '5px 8px',
            fontSize: '11px',
            fontWeight: 600,
            borderRadius: '6px',
            border: 'none',
            cursor: 'pointer',
            background: state.mode === 'longBreak' ? '#8b5cf6' : 'transparent',
            color: state.mode === 'longBreak' ? '#ffffff' : 'var(--fg-muted, #94a3b8)',
            transition: 'all 120ms ease',
          }}
        >
          Long ({settings.longMin ?? 15}m)
        </button>
      </div>

      {/* SVG Progress Ring with central timer */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '4px 0' }}>
        <div style={{ position: 'relative', width: '120px', height: '120px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="120" height="120" viewBox="0 0 120 120" style={{ transform: 'rotate(-90deg)' }}>
            <circle
              cx="60"
              cy="60"
              r={ringRadius}
              fill="none"
              stroke="var(--border, rgba(51, 65, 85, 0.4))"
              stroke-width="6"
            />
            <circle
              class="sb-progress-ring-circle"
              cx="60"
              cy="60"
              r={ringRadius}
              fill="none"
              stroke={modeColor}
              stroke-width="6"
              stroke-dasharray={circumference}
              stroke-dashoffset={strokeOffset}
              stroke-linecap="round"
              style={{
                transition: 'stroke-dashoffset 200ms linear, stroke 200ms ease',
              }}
            />
          </svg>

          <div
            style={{
              position: 'absolute',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              userSelect: 'none',
            }}
          >
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                letterSpacing: '0.5px',
                textTransform: 'uppercase',
                color: modeColor,
                marginBottom: '2px',
              }}
            >
              {modeLabel}
            </span>
            <span
              class="sb-pomodoro-timer-digits"
              style={{
                fontSize: '26px',
                fontWeight: 800,
                letterSpacing: '-0.5px',
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--fg, #f8fafc)',
              }}
            >
              {timeFormatted}
            </span>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', alignItems: 'center' }}>
        {isRunning ? (
          <button
            type="button"
            onClick={handlePause}
            aria-label="Pause timer"
            style={{
              padding: '6px 18px',
              borderRadius: '6px',
              border: '1px solid var(--border, rgba(51, 65, 85, 0.7))',
              background: 'var(--surface-subtle, #172033)',
              color: 'var(--fg, #f8fafc)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Pause
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStart}
            aria-label="Start timer"
            style={{
              padding: '6px 20px',
              borderRadius: '6px',
              border: 'none',
              background: 'var(--accent, #3b82f6)',
              color: 'var(--accent-contrast, #ffffff)',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Start
          </button>
        )}

        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset timer"
          style={{
            padding: '6px 14px',
            borderRadius: '6px',
            border: '1px solid var(--border, rgba(51, 65, 85, 0.4))',
            background: 'transparent',
            color: 'var(--fg-muted, #94a3b8)',
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          Reset
        </button>
      </div>

      {/* Sessions today & Pro indicators */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11px',
          color: 'var(--fg-muted, #94a3b8)',
          paddingTop: '6px',
          borderTop: '1px solid var(--border, rgba(51, 65, 85, 0.4))',
        }}
      >
        <span aria-label={`${state.completedToday} sessions completed today`}>
          🍅 {state.completedToday} today
        </span>
        <span style={{ fontSize: '10px', color: 'var(--fg-muted, #94a3b8)' }} title="Customize at chrome://extensions/shortcuts">
          Alt+Shift+P toggle
        </span>
      </div>

      {/* Pro Features (Flagged for Prompt 17) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'rgba(59, 130, 246, 0.08)',
          border: '1px dashed rgba(59, 130, 246, 0.3)',
          borderRadius: '6px',
          padding: '4px 8px',
          fontSize: '10px',
          color: 'var(--fg-muted, #94a3b8)',
        }}
      >
        <span>📊 Focus Stats & Custom Sounds</span>
        <span
          style={{
            background: 'rgba(59, 130, 246, 0.2)',
            color: 'var(--accent, #3b82f6)',
            padding: '1px 5px',
            borderRadius: '4px',
            fontWeight: 700,
            fontSize: '9px',
          }}
        >
          PRO
        </span>
      </div>
    </div>
  );
}
