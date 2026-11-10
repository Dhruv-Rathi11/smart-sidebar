import { useEffect, useState } from 'preact/hooks';
import { CalendarEvent } from '@slimbar/shared';
import { getCalendarCache } from '../lib/storage';
import { WidgetProps } from '../registry/types';

export function CalendarWidget({ size }: WidgetProps) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [isConnected, setIsConnected] = useState<boolean>(false);

  useEffect(() => {
    getCalendarCache().then((cache) => {
      setEvents(cache.events);
      setIsConnected(cache.fetchedAt > 0);
    });
  }, []);

  const handleConnect = () => {
    // Triggers chrome.identity Google OAuth flow
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (token) {
        setIsConnected(true);
        // Refresh calendar events
      }
    });
  };

  return (
    <div class="sb-widget-card">
      <div class="sb-widget-header">
        <div class="sb-widget-title-group">
          <span>Calendar</span>
        </div>
        <span style={{ fontSize: '11px', color: 'var(--sb-text-subtle)' }}>Today</span>
      </div>

      {!isConnected ? (
        <div style={{ textAlign: 'center', padding: '10px 0', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' }}>
          <p style={{ fontSize: '11px', color: 'var(--sb-text-muted)' }}>
            Connect Google Calendar to see your schedule & countdown to meetings.
          </p>
          <button
            onClick={handleConnect}
            class="sb-btn-icon"
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              background: 'var(--sb-accent)',
              color: 'var(--sb-accent-contrast)',
              fontWeight: 600,
              fontSize: '11px',
            }}
          >
            Connect Google
          </button>
        </div>
      ) : events.length === 0 ? (
        <div style={{ padding: '8px 0', fontSize: '11px', color: 'var(--sb-text-subtle)', textAlign: 'center' }}>
          No more events scheduled for today.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {events.slice(0, 3).map((event) => {
            const startTime = new Date(event.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return (
              <div
                key={event.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '4px 6px',
                  background: 'var(--sb-surface-subtle)',
                  borderRadius: '6px',
                  fontSize: '12px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--sb-text-main)' }}>{event.title}</div>
                  <div style={{ fontSize: '10px', color: 'var(--sb-text-muted)' }}>{startTime}</div>
                </div>
                {event.link && (
                  <a
                    href={event.link}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      fontSize: '11px',
                      color: 'var(--sb-accent)',
                      textDecoration: 'none',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      background: 'rgba(59, 130, 246, 0.1)',
                    }}
                  >
                    Join
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

