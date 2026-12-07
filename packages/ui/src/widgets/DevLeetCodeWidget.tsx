import { useEffect, useState } from 'preact/hooks';
import { LeetCodeState } from '@slimbar/shared';
import { WidgetProps } from '../registry/types';
import {
  incrementLeetCodeSolved,
  decrementLeetCodeSolved,
  setLeetCodeDailyTarget,
  getEffectiveLeetCodeStreak,
  ProblemDifficulty,
} from '../lib/leetcode/manual';
import { defaultLeetCodeProvider, LEETCODE_CACHE_TTL_MS } from '../lib/leetcode/provider';
import { getLeetCodeState, setLeetCodeState, watchLeetCodeState } from '../lib/storage';
import { toDayKey } from '../lib/counters';

export function DevLeetCodeWidget({ size = 'compact' }: WidgetProps) {
  const [state, setState] = useState<LeetCodeState>({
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
  });

  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [targetInput, setTargetInput] = useState(3);
  const [usernameInput, setUsernameInput] = useState('');
  const [modeInput, setModeInput] = useState<'manual' | 'experimental'>('manual');

  const todayKey = toDayKey();

  // Load from local storage
  useEffect(() => {
    let isMounted = true;

    getLeetCodeState().then((loaded) => {
      if (isMounted && loaded) {
        // If loaded on a new day, reset solvedToday for display
        const isToday = loaded.lastDoneDay === todayKey;
        const normalized: LeetCodeState = {
          ...loaded,
          solvedToday: isToday ? loaded.solvedToday : 0,
        };
        setState(normalized);
        setTargetInput(loaded.dailyTarget || 3);
        setUsernameInput(loaded.username || '');
        setModeInput(loaded.mode || 'manual');

        // If experimental mode enabled and username set, try auto-sync
        if (loaded.mode === 'experimental' && loaded.username?.trim()) {
          attemptExperimentalSync(loaded);
        }
      }
    });

    const unwatch = watchLeetCodeState((newState) => {
      if (isMounted && newState) {
        setState(newState);
      }
    });

    return () => {
      isMounted = false;
      if (typeof unwatch === 'function') unwatch();
    };
  }, []);

  const attemptExperimentalSync = async (currentState: LeetCodeState, force = false) => {
    if (!currentState.username?.trim()) {
      setSyncError('Enter a LeetCode username in settings to enable auto-sync.');
      return;
    }

    // Check 1h cache
    const cacheAge = Date.now() - (currentState.fetchedAt || 0);
    if (!force && cacheAge < LEETCODE_CACHE_TTL_MS && currentState.totalSolved > 0) {
      return;
    }

    setSyncing(true);
    setSyncError(null);
    try {
      const stats = await defaultLeetCodeProvider.getStats(currentState.username);
      const updated: LeetCodeState = {
        ...currentState,
        totalSolved: stats.solved,
        easySolved: stats.easy ?? currentState.easySolved,
        mediumSolved: stats.medium ?? currentState.mediumSolved,
        hardSolved: stats.hard ?? currentState.hardSolved,
        streak: stats.streak !== undefined ? stats.streak : currentState.streak,
        fetchedAt: Date.now(),
      };
      setState(updated);
      await setLeetCodeState(updated);
    } catch (err: any) {
      // Fall back gracefully to manual counter while surfacing a friendly message
      setSyncError(err?.message || 'Unable to sync LeetCode stats. Manual counter active.');
    } finally {
      setSyncing(false);
    }
  };

  const handleIncrement = async (diff: ProblemDifficulty) => {
    const updated = incrementLeetCodeSolved(state, diff, todayKey);
    setState(updated);
    await setLeetCodeState(updated);
  };

  const handleDecrement = async (diff: ProblemDifficulty) => {
    const updated = decrementLeetCodeSolved(state, diff);
    setState(updated);
    await setLeetCodeState(updated);
  };

  const handleSaveSettings = async (e: Event) => {
    e.preventDefault();
    let updated = setLeetCodeDailyTarget(state, targetInput);
    updated = {
      ...updated,
      username: usernameInput.trim(),
      mode: modeInput,
    };

    setState(updated);
    await setLeetCodeState(updated);
    setShowSettings(false);
    setSyncError(null);

    if (modeInput === 'experimental') {
      attemptExperimentalSync(updated, true);
    }
  };

  const effectiveStreak = getEffectiveLeetCodeStreak(state, todayKey);
  const targetMet = state.solvedToday >= state.dailyTarget;

  // Settings view
  if (showSettings) {
    return (
      <div
        style={{
          padding: '12px',
          background: 'var(--surface)',
          borderRadius: 'var(--radius)',
          fontSize: '12px',
          color: 'var(--fg)',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: '8px' }}>💻 Configure LeetCode Tracker</div>
        <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--fg-muted)', display: 'block', marginBottom: '2px' }}>
              Daily Problem Target:
            </label>
            <input
              type="number"
              min="1"
              max="20"
              value={targetInput}
              onInput={(e) => setTargetInput(Number((e.target as HTMLInputElement).value))}
              style={{
                width: '100%',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                padding: '6px 8px',
                color: 'var(--fg)',
                fontSize: '12px',
                boxSizing: 'border-box',
              }}
              required
            />
          </div>

          <div>
            <label style={{ fontSize: '11px', color: 'var(--fg-muted)', display: 'block', marginBottom: '2px' }}>
              Tracking Mode:
            </label>
            <select
              value={modeInput}
              onChange={(e) => setModeInput((e.target as HTMLSelectElement).value as any)}
              style={{
                width: '100%',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                padding: '6px 8px',
                color: 'var(--fg)',
                fontSize: '12px',
                boxSizing: 'border-box',
              }}
            >
              <option value="manual">Manual Counter (Recommended, 100% Offline)</option>
              <option value="experimental">Auto-Sync (Experimental)</option>
            </select>
          </div>

          {modeInput === 'experimental' && (
            <div>
              <label style={{ fontSize: '11px', color: 'var(--fg-muted)', display: 'block', marginBottom: '2px' }}>
                LeetCode Username:
              </label>
              <input
                type="text"
                placeholder="e.g. touriste"
                value={usernameInput}
                onInput={(e) => setUsernameInput((e.target as HTMLInputElement).value)}
                style={{
                  width: '100%',
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  padding: '6px 8px',
                  color: 'var(--fg)',
                  fontSize: '12px',
                  boxSizing: 'border-box',
                }}
              />
              <span style={{ fontSize: '10px', color: '#f59e0b', marginTop: '2px', display: 'block' }}>
                ⚠️ Experimental provider. Fails silently back to manual counter if rate-limited or blocked.
              </span>
            </div>
          )}

          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', marginTop: '4px' }}>
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              style={{
                background: 'transparent',
                color: 'var(--fg-muted)',
                border: 'none',
                fontSize: '11px',
                cursor: 'pointer',
                padding: '4px 8px',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-contrast)',
                border: 'none',
                borderRadius: '4px',
                padding: '6px 12px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Save
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '2px 0',
        color: 'var(--fg)',
      }}
    >
      <div
        style={{
          background: 'var(--surface)',
          borderRadius: 'var(--radius)',
          padding: '10px 12px',
          border: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '14px' }}>💻</span>
            <span style={{ fontWeight: 600, fontSize: '13px' }}>LeetCode Daily</span>
            {syncing && <span style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>⏳ syncing...</span>}
            {state.mode === 'experimental' && (
              <span
                style={{
                  fontSize: '9px',
                  background: 'rgba(245, 158, 11, 0.2)',
                  color: '#f59e0b',
                  padding: '1px 4px',
                  borderRadius: '4px',
                  fontWeight: 600,
                }}
              >
                exp
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: effectiveStreak > 0 ? '#f59e0b' : 'var(--fg-muted)',
                background: effectiveStreak > 0 ? 'rgba(245, 158, 11, 0.15)' : 'var(--surface-subtle)',
                padding: '2px 6px',
                borderRadius: '10px',
              }}
            >
              🔥 {effectiveStreak} Day{effectiveStreak === 1 ? '' : 's'}
            </span>
            {state.mode === 'experimental' && (
              <button
                onClick={() => attemptExperimentalSync(state, true)}
                aria-label="Refresh LeetCode stats"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--fg-muted)',
                  cursor: 'pointer',
                  fontSize: '12px',
                  padding: '2px',
                }}
                title="Refresh stats"
              >
                ↺
              </button>
            )}
            <button
              onClick={() => setShowSettings(true)}
              aria-label="Configure LeetCode tracker"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--fg-muted)',
                cursor: 'pointer',
                fontSize: '12px',
                padding: '2px',
              }}
              title="Settings"
            >
              ⚙
            </button>
          </div>
        </div>

        {/* Friendly Error Notice in Experimental Mode */}
        {syncError && state.mode === 'experimental' && (
          <div
            role="status"
            style={{
              fontSize: '10px',
              padding: '4px 6px',
              borderRadius: '4px',
              background: 'rgba(245, 158, 11, 0.15)',
              color: '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
            }}
          >
            <span>⚠️ {syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              aria-label="Dismiss LeetCode sync error"
              style={{
                background: 'transparent',
                border: 'none',
                color: '#f59e0b',
                cursor: 'pointer',
                fontSize: '10px',
                padding: 0,
              }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Progress & Solved Today */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--surface-subtle)',
            padding: '6px 10px',
            borderRadius: '6px',
          }}
        >
          <div>
            <div style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>Today's Target</div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: targetMet ? '#10b981' : 'var(--fg)' }}>
              {state.solvedToday} / {state.dailyTarget} solved
              {targetMet && <span style={{ color: '#10b981', marginLeft: '4px' }}>✓</span>}
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>Total Solved</div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--fg)' }}>
              {state.totalSolved}
            </div>
          </div>
        </div>

        {/* Difficulty Breakdown & Quick Log Buttons */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
          {/* Easy */}
          <div
            style={{
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              borderRadius: '6px',
              padding: '6px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '10px', color: '#10b981', fontWeight: 600 }}>Easy ({state.easySolved})</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginTop: '4px' }}>
              <button
                onClick={() => handleDecrement('easy')}
                disabled={state.easySolved <= 0}
                aria-label="Decrement easy"
                style={{
                  background: 'var(--surface)',
                  color: 'var(--fg)',
                  border: 'none',
                  borderRadius: '3px',
                  width: '18px',
                  height: '18px',
                  fontSize: '11px',
                  cursor: state.easySolved <= 0 ? 'default' : 'pointer',
                  opacity: state.easySolved <= 0 ? 0.4 : 1,
                }}
              >
                −
              </button>
              <button
                onClick={() => handleIncrement('easy')}
                aria-label="Add easy solved problem"
                style={{
                  background: '#10b981',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '3px',
                  width: '18px',
                  height: '18px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                +
              </button>
            </div>
          </div>

          {/* Medium */}
          <div
            style={{
              background: 'rgba(245, 158, 11, 0.08)',
              border: '1px solid rgba(245, 158, 11, 0.25)',
              borderRadius: '6px',
              padding: '6px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '10px', color: '#f59e0b', fontWeight: 600 }}>Med ({state.mediumSolved})</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginTop: '4px' }}>
              <button
                onClick={() => handleDecrement('medium')}
                disabled={state.mediumSolved <= 0}
                aria-label="Decrement medium"
                style={{
                  background: 'var(--surface)',
                  color: 'var(--fg)',
                  border: 'none',
                  borderRadius: '3px',
                  width: '18px',
                  height: '18px',
                  fontSize: '11px',
                  cursor: state.mediumSolved <= 0 ? 'default' : 'pointer',
                  opacity: state.mediumSolved <= 0 ? 0.4 : 1,
                }}
              >
                −
              </button>
              <button
                onClick={() => handleIncrement('medium')}
                aria-label="Add medium solved problem"
                style={{
                  background: '#f59e0b',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '3px',
                  width: '18px',
                  height: '18px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                +
              </button>
            </div>
          </div>

          {/* Hard */}
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              borderRadius: '6px',
              padding: '6px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '10px', color: '#ef4444', fontWeight: 600 }}>Hard ({state.hardSolved})</div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginTop: '4px' }}>
              <button
                onClick={() => handleDecrement('hard')}
                disabled={state.hardSolved <= 0}
                aria-label="Decrement hard"
                style={{
                  background: 'var(--surface)',
                  color: 'var(--fg)',
                  border: 'none',
                  borderRadius: '3px',
                  width: '18px',
                  height: '18px',
                  fontSize: '11px',
                  cursor: state.hardSolved <= 0 ? 'default' : 'pointer',
                  opacity: state.hardSolved <= 0 ? 0.4 : 1,
                }}
              >
                −
              </button>
              <button
                onClick={() => handleIncrement('hard')}
                aria-label="Add hard solved problem"
                style={{
                  background: '#ef4444',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '3px',
                  width: '18px',
                  height: '18px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* LeetCode Direct Link */}
        <a
          href="https://leetcode.com/problemset/all/"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'block',
            textAlign: 'center',
            fontSize: '11px',
            color: 'var(--accent)',
            textDecoration: 'none',
            padding: '4px',
            background: 'var(--surface-subtle)',
            borderRadius: '4px',
            marginTop: '2px',
          }}
        >
          Daily Challenge ↗
        </a>
      </div>
    </div>
  );
}
