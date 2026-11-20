import { useEffect, useState, useRef } from 'preact/hooks';
import { CountdownItem } from '@slimbar/shared';
import { getCountdowns, setCountdowns, watchCountdowns } from '../lib/storage';
import { addCountdown, deleteCountdown, getCountdownRemaining } from '../lib/countdowns';
import { WidgetProps } from '../registry/types';

export function CountdownsWidget({ size = 'compact' }: WidgetProps) {
  const [countdowns, setCountdownsState] = useState<CountdownItem[]>([]);
  const [now, setNow] = useState<number>(Date.now());
  const [showAddForm, setShowAddForm] = useState(false);
  const [labelInput, setLabelInput] = useState('');
  const [dateInput, setDateInput] = useState('');

  useEffect(() => {
    let isMounted = true;
    getCountdowns().then((loaded) => {
      if (isMounted) {
        setCountdownsState(loaded || []);
      }
    });

    const unwatch = watchCountdowns((newItems) => {
      if (isMounted && newItems) {
        setCountdownsState(newItems);
      }
    });

    // Update every second for live countdown
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      isMounted = false;
      clearInterval(timer);
      if (typeof unwatch === 'function') unwatch();
    };
  }, []);

  const handleAdd = async (e: Event) => {
    e.preventDefault();
    const trimmed = labelInput.trim();
    if (!trimmed || !dateInput) return;

    const targetIso = new Date(dateInput).toISOString();
    const updated = addCountdown(countdowns, trimmed, targetIso);
    setCountdownsState(updated);
    setLabelInput('');
    setDateInput('');
    setShowAddForm(false);
    await setCountdowns(updated);
  };

  const handleDelete = async (id: string) => {
    const updated = deleteCountdown(countdowns, id);
    setCountdownsState(updated);
    await setCountdowns(updated);
  };

  if (size === 'icon') {
    const activeCount = countdowns.filter((c) => !getCountdownRemaining(c.targetDate, now).isCompleted).length;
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
        title={`Event Countdowns: ${activeCount} active`}
      >
        ⏳ {activeCount}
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
      {countdowns.length === 0 ? (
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
          No active countdowns.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {countdowns.map((item) => {
            const status = getCountdownRemaining(item.targetDate, now);

            return (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 10px',
                  background: 'var(--surface)',
                  borderRadius: 'var(--radius)',
                  border: status.isCompleted
                    ? '1px solid rgba(16, 185, 129, 0.4)'
                    : '1px solid var(--border)',
                }}
              >
                {/* Countdown Info */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', flex: 1, minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: '13px',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={item.label}
                  >
                    {item.label}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {status.isCompleted ? (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: '#10b981',
                          background: 'rgba(16, 185, 129, 0.15)',
                          padding: '1px 6px',
                          borderRadius: '8px',
                        }}
                      >
                        ✓ Completed
                      </span>
                    ) : (
                      <span
                        style={{
                          fontSize: '12px',
                          fontWeight: 700,
                          color: 'var(--accent)',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        ⏱ {status.formatted}
                      </span>
                    )}
                  </div>
                </div>

                {/* Delete button */}
                <button
                  onClick={() => handleDelete(item.id)}
                  aria-label={`Delete countdown ${item.label}`}
                  style={{
                    background: 'transparent',
                    color: 'var(--fg-muted)',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '12px',
                    padding: '4px',
                    borderRadius: '4px',
                  }}
                  title="Delete Countdown"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Countdown Form */}
      {showAddForm ? (
        <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
          <input
            type="text"
            placeholder="Event Label (e.g. Exam, Launch)"
            value={labelInput}
            onInput={(e) => setLabelInput((e.target as HTMLInputElement).value)}
            style={{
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
          <input
            type="datetime-local"
            value={dateInput}
            onChange={(e) => setDateInput((e.target as HTMLInputElement).value)}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              padding: '6px 10px',
              color: 'var(--fg)',
              fontSize: '12px',
              outline: 'none',
            }}
          />
          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              style={{
                background: 'transparent',
                color: 'var(--fg-muted)',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12px',
                padding: '4px 8px',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!labelInput.trim() || !dateInput}
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-contrast)',
                border: 'none',
                borderRadius: 'var(--radius)',
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                opacity: !labelInput.trim() || !dateInput ? 0.6 : 1,
              }}
            >
              Add Countdown
            </button>
          </div>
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
          + Add Countdown
        </button>
      )}
    </div>
  );
}

