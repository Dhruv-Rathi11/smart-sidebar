import { useEffect, useState, useRef } from 'preact/hooks';
import { CustomCounter } from '@slimbar/shared';
import { getCounters, setCounters, watchCounters } from '../lib/storage';
import {
  addCounter,
  decrementCounter,
  deleteCounter,
  getEffectiveStreak,
  incrementCounter,
  markDoneToday,
  resetCounter,
  toDayKey,
} from '../lib/counters';
import { WidgetProps } from '../registry/types';

export function CountersWidget({ size = 'compact' }: WidgetProps) {
  const [counters, setCountersState] = useState<CustomCounter[]>([]);
  const [newCounterName, setNewCounterName] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const todayKey = toDayKey();

  useEffect(() => {
    let isMounted = true;
    getCounters().then((loaded) => {
      if (isMounted) {
        setCountersState(loaded || []);
      }
    });

    // Cross-tab sync via storage.watch
    const unwatch = watchCounters((newCounters) => {
      if (isMounted && newCounters) {
        setCountersState(newCounters);
      }
    });

    return () => {
      isMounted = false;
      if (typeof unwatch === 'function') unwatch();
    };
  }, []);

  const handleAdd = async (e: Event) => {
    e.preventDefault();
    const raw = inputRef.current ? inputRef.current.value : newCounterName;
    const trimmed = raw.trim();
    if (!trimmed) return;

    const updated = addCounter(counters, trimmed);
    setCountersState(updated);
    setNewCounterName('');
    if (inputRef.current) inputRef.current.value = '';
    setShowAddForm(false);
    await setCounters(updated);
  };

  const handleIncrement = async (id: string) => {
    const target = counters.find((c) => c.id === id);
    if (!target) return;
    const updatedCounter = incrementCounter(target, todayKey);
    const updated = counters.map((c) => (c.id === id ? updatedCounter : c));
    setCountersState(updated);
    await setCounters(updated);
  };

  const handleDecrement = async (id: string) => {
    const target = counters.find((c) => c.id === id);
    if (!target) return;
    const updatedCounter = decrementCounter(target);
    const updated = counters.map((c) => (c.id === id ? updatedCounter : c));
    setCountersState(updated);
    await setCounters(updated);
  };

  const handleDoneToday = async (id: string) => {
    const target = counters.find((c) => c.id === id);
    if (!target) return;
    const updatedCounter = markDoneToday(target, todayKey);
    const updated = counters.map((c) => (c.id === id ? updatedCounter : c));
    setCountersState(updated);
    await setCounters(updated);
  };

  const handleDelete = async (id: string) => {
    const updated = deleteCounter(counters, id);
    setCountersState(updated);
    await setCounters(updated);
  };

  const handleReset = async (id: string) => {
    const target = counters.find((c) => c.id === id);
    if (!target) return;
    const updatedCounter = resetCounter(target);
    const updated = counters.map((c) => (c.id === id ? updatedCounter : c));
    setCountersState(updated);
    await setCounters(updated);
  };

  // Compact size
  if (size === 'icon') {
    const totalCount = counters.reduce((acc, c) => acc + c.count, 0);
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '6px',
          fontWeight: 700,
          fontSize: '13px',
          color: 'var(--fg)',
        }}
        title={`Habit Counters: ${totalCount} total`}
      >
        🔢 {totalCount}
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
      {counters.length === 0 ? (
        <div
          style={{
            padding: '12px',
            textAlign: 'center',
            fontSize: '12px',
            color: 'var(--fg-muted)',
            background: 'var(--surface)',
            borderRadius: 'var(--radius)',
          }}
        >
          No habit counters yet.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {counters.map((c) => {
            const isDoneToday = c.lastDoneDay === todayKey;
            const effectiveStreak = getEffectiveStreak(c, todayKey);

            return (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  background: 'var(--surface)',
                  borderRadius: 'var(--radius)',
                  border: isDoneToday ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid var(--border)',
                }}
              >
                {/* Info & Streak */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={c.name}
                    >
                      {c.name}
                    </span>
                    {effectiveStreak > 0 && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: '#f59e0b',
                          background: 'rgba(245, 158, 11, 0.15)',
                          padding: '1px 5px',
                          borderRadius: '8px',
                        }}
                        title={`${effectiveStreak} day streak`}
                      >
                        🔥 {effectiveStreak}d
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--fg-muted)' }}>
                    Count: <strong style={{ color: 'var(--fg)' }}>{c.count}</strong>
                    {isDoneToday && <span style={{ color: '#10b981', marginLeft: '6px' }}>✓ Done today</span>}
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <button
                    onClick={() => handleDoneToday(c.id)}
                    aria-label={`Mark ${c.name} done today`}
                    style={{
                      background: isDoneToday ? '#10b981' : 'var(--surface-subtle)',
                      color: isDoneToday ? '#fff' : 'var(--fg)',
                      border: 'none',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {isDoneToday ? '✓ Done' : 'Done'}
                  </button>

                  <button
                    onClick={() => handleDecrement(c.id)}
                    aria-label={`Decrement ${c.name}`}
                    style={{
                      background: 'var(--surface-subtle)',
                      color: 'var(--fg)',
                      border: 'none',
                      borderRadius: '4px',
                      width: '24px',
                      height: '24px',
                      cursor: 'pointer',
                      fontSize: '13px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    −
                  </button>

                  <button
                    onClick={() => handleIncrement(c.id)}
                    aria-label={`Increment ${c.name}`}
                    style={{
                      background: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                      border: 'none',
                      borderRadius: '4px',
                      width: '24px',
                      height: '24px',
                      cursor: 'pointer',
                      fontSize: '13px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    +
                  </button>

                  {size === 'expanded' && (
                    <>
                      <button
                        onClick={() => handleReset(c.id)}
                        aria-label={`Reset ${c.name}`}
                        style={{
                          background: 'transparent',
                          color: 'var(--fg-muted)',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '12px',
                          padding: '2px 4px',
                        }}
                        title="Reset Count"
                      >
                        ↺
                      </button>
                      <button
                        onClick={() => handleDelete(c.id)}
                        aria-label={`Delete ${c.name}`}
                        style={{
                          background: 'transparent',
                          color: '#ef4444',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '12px',
                          padding: '2px 4px',
                        }}
                        title="Delete Counter"
                      >
                        ✕
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Counter Section */}
      {showAddForm ? (
        <form onSubmit={handleAdd} style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
          <input
            ref={inputRef}
            type="text"
            placeholder="Counter name (e.g. Water, Pushups)"
            value={newCounterName}
            onInput={(e) => setNewCounterName((e.target as HTMLInputElement).value)}
            style={{
              flex: 1,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: '6px 10px',
              color: 'var(--fg)',
              fontSize: '12px',
              outline: 'none',
            }}
            autoFocus
          />
          <button
            type="submit"
            style={{
              background: 'var(--accent)',
              color: 'var(--accent-contrast)',
              border: 'none',
              borderRadius: 'var(--radius)',
              padding: '6px 12px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Add
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm(false)}
            style={{
              background: 'transparent',
              color: 'var(--fg-muted)',
              border: 'none',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            Cancel
          </button>
        </form>
      ) : (
        <button
          onClick={() => setShowAddForm(true)}
          style={{
            background: 'transparent',
            border: '1px dashed var(--border)',
            borderRadius: 'var(--radius)',
            padding: '6px',
            color: 'var(--fg-muted)',
            fontSize: '12px',
            cursor: 'pointer',
            textAlign: 'center',
            marginTop: '2px',
          }}
        >
          + Add Counter
        </button>
      )}
    </div>
  );
}

