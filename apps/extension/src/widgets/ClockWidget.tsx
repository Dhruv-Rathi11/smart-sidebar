import { useEffect, useState } from 'preact/hooks';
import { WidgetProps } from '../registry/types';

export function ClockWidget({ size }: WidgetProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hours = time.getHours().toString().padStart(2, '0');
  const minutes = time.getMinutes().toString().padStart(2, '0');
  const seconds = time.getSeconds().toString().padStart(2, '0');
  const dateStr = time.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  if (size === 'icon') {
    return (
      <div style={{ textAlign: 'center', fontWeight: 'bold', fontSize: '11px' }}>
        {hours}:{minutes}
      </div>
    );
  }

  return (
    <div class="sb-widget-card">
      <div class="sb-widget-header">
        <div class="sb-widget-title-group">
          <span>Clock</span>
        </div>
        <span style={{ fontSize: '11px', color: 'var(--sb-text-subtle)' }}>{dateStr}</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
        <span style={{ fontSize: '26px', fontWeight: '700', letterSpacing: '-0.5px', color: 'var(--sb-text-main)' }}>
          {hours}:{minutes}
        </span>
        <span style={{ fontSize: '13px', color: 'var(--sb-text-muted)', fontWeight: '500' }}>
          :{seconds}
        </span>
      </div>

      {size === 'expanded' && (
        <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--sb-border)', paddingTop: '6px', marginTop: '2px', fontSize: '11px', color: 'var(--sb-text-muted)' }}>
          <div>
            <div style={{ fontWeight: 600 }}>UTC</div>
            <div>{new Date().toLocaleTimeString('en-US', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hour12: false })}</div>
          </div>
          <div>
            <div style={{ fontWeight: 600 }}>IST</div>
            <div>{new Date().toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false })}</div>
          </div>
          <div>
            <div style={{ fontWeight: 600 }}>PST</div>
            <div>{new Date().toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hour12: false })}</div>
          </div>
        </div>
      )}
    </div>
  );
}

