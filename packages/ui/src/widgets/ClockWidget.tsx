import { useEffect, useState } from 'preact/hooks';
import { WidgetSize } from '@slimbar/shared';
import { getSettings } from '../lib/storage';

interface ClockWidgetProps {
  size: WidgetSize;
  timezones?: string[];
}

export function ClockWidget({ size, timezones }: ClockWidgetProps) {
  const [time, setTime] = useState(new Date());
  const [activeTimezones, setActiveTimezones] = useState<string[]>(
    timezones || ['UTC', 'Asia/Kolkata', 'America/New_York']
  );

  // Per-second updates ONLY when expanded; otherwise 10s or 30s
  useEffect(() => {
    const intervalMs = size === 'expanded' ? 1000 : 10000;
    const timer = setInterval(() => setTime(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [size]);

  // Load configured timezones from settings if not passed
  useEffect(() => {
    if (!timezones) {
      getSettings().then((s) => {
        if (s.timezones && s.timezones.length > 0) {
          setActiveTimezones(s.timezones.slice(0, 3));
        }
      });
    }
  }, [timezones]);

  const hours = time.getHours().toString().padStart(2, '0');
  const minutes = time.getMinutes().toString().padStart(2, '0');
  const seconds = time.getSeconds().toString().padStart(2, '0');

  // Format city/timezone gracefully
  const formatCityTime = (tz: string) => {
    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      return formatter.format(time);
    } catch {
      return 'Invalid TZ';
    }
  };

  const getCityLabel = (tz: string) => {
    if (tz === 'UTC') return 'UTC';
    const parts = tz.split('/');
    return (parts[parts.length - 1] || tz).replace(/_/g, ' ');
  };

  // Collapsed view: HH:MM
  if (size !== 'expanded') {
    return (
      <div
        class="sb-clock-collapsed"
        style={{
          fontSize: '14px',
          fontWeight: 700,
          letterSpacing: '0.5px',
          color: 'var(--fg, #f8fafc)',
          textAlign: 'center',
          padding: '4px 0',
        }}
      >
        <span>{hours}</span>
        <span style={{ opacity: 0.6 }}>:</span>
        <span>{minutes}</span>
      </div>
    );
  }

  // Expanded view: local time + up to 3 cities via Intl.DateTimeFormat
  const dateStr = time.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div class="sb-clock-expanded" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {/* Local Time Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
          <span style={{ fontSize: '26px', fontWeight: 800, color: 'var(--fg, #f8fafc)', letterSpacing: '-0.5px' }}>
            {hours}:{minutes}
          </span>
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--fg-muted, #94a3b8)' }}>
            :{seconds}
          </span>
        </div>
        <span style={{ fontSize: '11px', color: 'var(--fg-muted, #94a3b8)' }}>{dateStr}</span>
      </div>

      {/* Up to 3 Cities / Timezones */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.min(activeTimezones.length, 3)}, 1fr)`,
          gap: '8px',
          paddingTop: '8px',
          borderTop: '1px solid var(--border, rgba(51, 65, 85, 0.7))',
        }}
      >
        {activeTimezones.slice(0, 3).map((tz) => (
          <div
            key={tz}
            style={{
              background: 'rgba(255, 255, 255, 0.03)',
              borderRadius: '6px',
              padding: '4px 6px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: '10px',
                fontWeight: 600,
                color: 'var(--fg-muted, #94a3b8)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              title={tz}
            >
              {getCityLabel(tz)}
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--fg, #f8fafc)', marginTop: '2px' }}>
              {formatCityTime(tz)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
