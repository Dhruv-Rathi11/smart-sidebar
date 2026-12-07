import { useEffect, useState, useMemo } from 'preact/hooks';
import { CalendarCache, CalendarEvent } from '@slimbar/shared';
import { getCalendarCache, watchCalendarCache } from '../lib/storage';
import { disconnectCalendar, fetchTodayEvents, getActiveAuthPort, getNextEvent, getToken, NextEventInfo } from '../lib/calendar';
import { WidgetProps } from '../registry/types';

export function CalendarWidget({ size = 'compact' }: WidgetProps) {
  const [cache, setCache] = useState<CalendarCache>({ fetchedAt: 0, events: [] });
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConfigured, setIsConfigured] = useState<boolean>(true);
  const [nowMs, setNowMs] = useState<number>(Date.now());
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Load from local storage cache & live watch
  useEffect(() => {
    let isMounted = true;

    const authPort = getActiveAuthPort();
    if (typeof authPort.isConfigured === 'function') {
      Promise.resolve(authPort.isConfigured())
        .then((configured) => {
          if (isMounted) setIsConfigured(Boolean(configured));
        })
        .catch(() => {});
    }

    getCalendarCache().then((cached) => {
      if (isMounted && cached) {
        setCache(cached);
      }
    });

    const unwatch = watchCalendarCache((newCache) => {
      if (isMounted && newCache) {
        setCache(newCache);
      }
    });

    // Monitor online/offline status
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Update countdown every 60 seconds
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 60000);

    return () => {
      isMounted = false;
      if (typeof unwatch === 'function') unwatch();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, []);

  const isConnected = cache.fetchedAt > 0 || cache.events.length > 0;

  // Next event countdown calculation
  const nextEventInfo: NextEventInfo | null = useMemo(() => {
    return getNextEvent(cache.events, nowMs);
  }, [cache.events, nowMs]);

  const handleConnect = async () => {
    const authPort = getActiveAuthPort();
    if (typeof authPort.isConfigured === 'function') {
      const configured = await Promise.resolve(authPort.isConfigured()).catch(() => false);
      if (!configured) {
        setIsConfigured(false);
        setErrorMsg(null);
        return;
      }
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getToken(true);
      if (token) {
        const events = await fetchTodayEvents(token);
        setCache({ fetchedAt: Date.now(), events });
      } else {
        setErrorMsg('Authorization was cancelled or failed.');
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (
        msg === 'CALENDAR_NOT_CONFIGURED' ||
        msg.toLowerCase().includes('oauth2') ||
        msg.toLowerCase().includes('client_id') ||
        msg.toLowerCase().includes('bad client id')
      ) {
        setIsConfigured(false);
        setErrorMsg(null);
      } else {
        setErrorMsg(msg || 'Failed to connect Google Calendar.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getToken(false);
      if (token) {
        const events = await fetchTodayEvents(token);
        setCache({ fetchedAt: Date.now(), events });
      } else {
        // Re-authenticate if token was invalidated
        const interactiveToken = await getToken(true);
        if (interactiveToken) {
          const events = await fetchTodayEvents(interactiveToken);
          setCache({ fetchedAt: Date.now(), events });
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to refresh calendar.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    try {
      await disconnectCalendar();
      setCache({ fetchedAt: 0, events: [] });
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to disconnect.');
    } finally {
      setLoading(false);
    }
  };

  const handleEventClick = (event: CalendarEvent) => {
    const url = event.htmlLink || event.link;
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  // Format relative cache age (e.g. "Updated 4m ago")
  const cacheAgeMinutes = cache.fetchedAt > 0
    ? Math.max(0, Math.round((nowMs - cache.fetchedAt) / 60000))
    : 0;
  const isOfflineState = !isOnline || Boolean(errorMsg && cache.events.length > 0);

  // Format time display
  const formatEventTime = (event: CalendarEvent) => {
    if (event.allDay) return 'All Day';
    if (!event.start) return '';
    try {
      const start = new Date(event.start);
      return start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  // Collapsed view (compact / icon)
  if (size === 'compact' || size === 'icon') {
    return (
      <div
        class="sb-calendar-compact"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '2px 0',
          fontSize: '12px',
        }}
      >
        {!isConfigured ? (
          <span style={{ color: 'var(--fg-muted, #94a3b8)', fontSize: '11px' }}>
            Calendar not configured
          </span>
        ) : !isConnected ? (
          <span style={{ color: 'var(--fg-muted, #94a3b8)', fontSize: '11px' }}>
            Calendar not connected
          </span>
        ) : nextEventInfo ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: '220px',
            }}
          >
            <span style={{ fontSize: '12px' }}>📅</span>
            <span
              style={{
                color: 'var(--fg, #f8fafc)',
                fontWeight: 600,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {nextEventInfo.isOngoing
                ? `Now: ${nextEventInfo.event.title}`
                : `${nextEventInfo.event.title}`}
            </span>
          </div>
        ) : (
          <span style={{ color: 'var(--fg-muted, #94a3b8)' }}>
            {cache.events.length > 0 ? `${cache.events.length} events today` : 'No events today'}
          </span>
        )}

        {isConnected && nextEventInfo && (
          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              padding: '2px 6px',
              borderRadius: '8px',
              background: nextEventInfo.isOngoing ? 'rgba(16, 185, 129, 0.15)' : 'var(--surface-subtle, #172033)',
              color: nextEventInfo.isOngoing ? '#10b981' : 'var(--accent, #3b82f6)',
              flexShrink: 0,
            }}
          >
            {nextEventInfo.isOngoing ? 'Ongoing' : `in ${nextEventInfo.minutesUntil}m`}
          </span>
        )}
      </div>
    );
  }

  // Expanded view
  return (
    <div class="sb-calendar-expanded" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {/* State 0: Not configured (placeholder OAuth client ID) */}
      {!isConfigured && !isConnected ? (
        <div
          class="sb-calendar-not-configured"
          style={{
            textAlign: 'center',
            padding: '16px 8px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <div style={{ fontSize: '26px' }}>📅</div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--fg, #f8fafc)' }}>
            Calendar not configured
          </div>
          <p style={{ fontSize: '11px', color: 'var(--fg-muted, #94a3b8)', margin: 0, maxWidth: '240px' }}>
            Google OAuth is not configured in this build. Follow the setup guide in <code>SETUP.md</code> to add your Google Cloud Client ID.
          </p>
        </div>
      ) : !isConnected ? (
        <div
          class="sb-calendar-not-connected"
          style={{
            textAlign: 'center',
            padding: '16px 8px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <div style={{ fontSize: '28px' }}>📅</div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--fg, #f8fafc)' }}>
            Google Calendar
          </div>
          <p style={{ fontSize: '11px', color: 'var(--fg-muted, #94a3b8)', margin: 0, maxWidth: '240px' }}>
            Connect read-only Google Calendar to view today's agenda & meeting countdowns directly in your sidebar.
          </p>

          <button
            type="button"
            onClick={handleConnect}
            disabled={loading}
            aria-label="Connect Google Calendar"
            style={{
              marginTop: '4px',
              padding: '7px 16px',
              borderRadius: '6px',
              background: 'var(--accent, #3b82f6)',
              color: 'var(--accent-contrast, #ffffff)',
              fontSize: '12px',
              fontWeight: 600,
              border: 'none',
              cursor: loading ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            {loading ? 'Connecting...' : 'Connect Google Calendar'}
          </button>

          {errorMsg && (
            <div style={{ fontSize: '11px', color: '#ef4444', marginTop: '4px' }}>
              ⚠️ {errorMsg}
            </div>
          )}

          <div style={{ fontSize: '10px', color: 'var(--fg-muted, #94a3b8)', marginTop: '6px' }}>
            🔒 Read-only access • Local storage only
          </div>
        </div>
      ) : (
        <>
          {/* Header Bar with Status & Disconnect */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '11px',
              color: 'var(--fg-muted, #94a3b8)',
              paddingBottom: '4px',
              borderBottom: '1px solid var(--border, rgba(51, 65, 85, 0.4))',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {isOfflineState ? (
                <span
                  style={{
                    color: '#f59e0b',
                    background: 'rgba(245, 158, 11, 0.1)',
                    padding: '1px 5px',
                    borderRadius: '4px',
                    fontSize: '10px',
                    fontWeight: 600,
                  }}
                  title="Offline mode: viewing locally cached schedule"
                >
                  Offline (cached {cacheAgeMinutes}m ago)
                </span>
              ) : (
                <span>Today's Schedule</span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                aria-label="Refresh calendar events"
                title="Refresh calendar"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--fg-muted, #94a3b8)',
                  cursor: 'pointer',
                  fontSize: '12px',
                  padding: '2px 4px',
                }}
              >
                {loading ? '⏳' : '🔄'}
              </button>

              <button
                type="button"
                onClick={handleDisconnect}
                disabled={loading}
                aria-label="Disconnect Google Calendar"
                title="Disconnect Google account and clear cache"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--fg-muted, #94a3b8)',
                  cursor: 'pointer',
                  fontSize: '11px',
                  textDecoration: 'underline',
                  padding: '2px 4px',
                }}
              >
                Disconnect
              </button>
            </div>
          </div>

          {/* Next Event Countdown Banner */}
          {nextEventInfo && (
            <div
              class="sb-next-event-banner"
              onClick={() => handleEventClick(nextEventInfo.event)}
              style={{
                background: nextEventInfo.isOngoing
                  ? 'rgba(16, 185, 129, 0.12)'
                  : 'rgba(59, 130, 246, 0.12)',
                border: `1px solid ${nextEventInfo.isOngoing ? 'rgba(16, 185, 129, 0.3)' : 'rgba(59, 130, 246, 0.3)'}`,
                borderRadius: '6px',
                padding: '8px 10px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ minWidth: 0, flex: 1, paddingRight: '8px' }}>
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    color: nextEventInfo.isOngoing ? '#10b981' : 'var(--accent, #3b82f6)',
                    letterSpacing: '0.5px',
                  }}
                >
                  {nextEventInfo.isOngoing ? 'Happening Now' : 'Upcoming Next'}
                </div>
                <div
                  style={{
                    fontSize: '12px',
                    fontWeight: 600,
                    color: 'var(--fg, #f8fafc)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {nextEventInfo.event.title}
                </div>
              </div>

              <div
                class="sb-event-countdown"
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: nextEventInfo.isOngoing ? '#10b981' : 'var(--accent, #3b82f6)',
                  whiteSpace: 'nowrap',
                  background: 'var(--surface, #1e293b)',
                  padding: '3px 7px',
                  borderRadius: '6px',
                }}
              >
                {nextEventInfo.isOngoing ? 'In Progress' : `next event in ${nextEventInfo.minutesUntil} min`}
              </div>
            </div>
          )}

          {/* State 4: Error notice */}
          {errorMsg && (
            <div
              style={{
                fontSize: '11px',
                color: '#ef4444',
                padding: '6px 8px',
                background: 'rgba(239, 68, 68, 0.1)',
                borderRadius: '6px',
              }}
            >
              ⚠️ {errorMsg}
            </div>
          )}

          {/* State 5: Empty events list */}
          {cache.events.length === 0 ? (
            <div
              class="sb-calendar-empty"
              style={{
                textAlign: 'center',
                padding: '16px 8px',
                color: 'var(--fg-muted, #94a3b8)',
                fontSize: '12px',
              }}
            >
              <div style={{ fontSize: '20px', marginBottom: '4px' }}>🎉</div>
              No events scheduled for today. Enjoy your day!
            </div>
          ) : (
            /* Events List */
            <div
              class="sb-calendar-events-list"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                maxHeight: '200px',
                overflowY: 'auto',
              }}
            >
              {cache.events.map((event) => {
                const timeStr = formatEventTime(event);
                return (
                  <div
                    key={event.id}
                    class="sb-calendar-event-item"
                    onClick={() => handleEventClick(event)}
                    tabIndex={0}
                    role="button"
                    aria-label={`Event: ${event.title}, ${timeStr}. Click to open.`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleEventClick(event);
                      }
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 8px',
                      borderRadius: '6px',
                      background: 'var(--surface-subtle, #172033)',
                      cursor: 'pointer',
                      gap: '8px',
                      transition: 'background 120ms ease',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: '12px',
                          fontWeight: 500,
                          color: 'var(--fg, #f8fafc)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {event.title}
                      </div>
                      {event.location && (
                        <div
                          style={{
                            fontSize: '10px',
                            color: 'var(--fg-muted, #94a3b8)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          📍 {event.location}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      <span
                        style={{
                          fontSize: '11px',
                          color: 'var(--fg-muted, #94a3b8)',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {timeStr}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--fg-muted, #94a3b8)' }}>↗</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Account & Pro Footer */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '10px',
              color: 'var(--fg-muted, #94a3b8)',
              paddingTop: '4px',
              borderTop: '1px solid var(--border, rgba(51, 65, 85, 0.4))',
            }}
          >
            <span>Primary Google Account (Free: 1)</span>
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                color: 'var(--fg-muted, #94a3b8)',
              }}
              title="Multi-account calendar support is available in SlimBar Pro"
            >
              <span>+ Add Account</span>
              <span
                style={{
                  background: 'rgba(59, 130, 246, 0.2)',
                  color: 'var(--accent, #3b82f6)',
                  padding: '1px 4px',
                  borderRadius: '3px',
                  fontWeight: 700,
                  fontSize: '8px',
                }}
              >
                PRO
              </span>
            </span>
          </div>
        </>
      )}
    </div>
  );
}
