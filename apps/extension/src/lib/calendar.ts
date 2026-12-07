import { CalendarCache, CalendarEvent } from '@slimbar/shared';
import { getManifestOAuthClientId, isGoogleClientIdConfigured } from '../config/oauth';
import { clearCalendarCache, setCalendarCache } from './storage';

declare const browser: any;

const getIdentityApi = () => {
  if (typeof browser !== 'undefined' && browser.identity) {
    return browser.identity;
  }
  if (typeof chrome !== 'undefined' && chrome.identity) {
    return chrome.identity;
  }
  return null;
};

/**
 * Retrieves OAuth token via browser/chrome.identity.getAuthToken.
 */
export async function getToken(interactive: boolean = false): Promise<string | null> {
  if (typeof chrome !== 'undefined' && typeof chrome.runtime?.getManifest === 'function') {
    if (!isGoogleClientIdConfigured(getManifestOAuthClientId())) {
      return null;
    }
  }

  const identity = getIdentityApi();
  if (!identity || !identity.getAuthToken) {
    return null;
  }

  return new Promise((resolve) => {
    identity.getAuthToken({ interactive }, (token: string | undefined) => {
      const err = (typeof chrome !== 'undefined' && chrome.runtime?.lastError) ||
                  (typeof browser !== 'undefined' && browser.runtime?.lastError);
      if (err || !token) {
        resolve(null);
      } else {
        resolve(token);
      }
    });
  });
}

/**
 * Removes cached token from identity cache.
 */
export async function removeCachedToken(token: string): Promise<void> {
  const identity = getIdentityApi();
  if (!identity || !identity.removeCachedAuthToken) {
    return;
  }

  return new Promise((resolve) => {
    identity.removeCachedAuthToken({ token }, () => {
      resolve();
    });
  });
}

/**
 * Computes ISO timeMin (00:00:00) and timeMax (23:59:59.999) for today in local timezone.
 */
export function getTodayBounds(now: Date = new Date()): { timeMin: string; timeMax: string } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return {
    timeMin: start.toISOString(),
    timeMax: end.toISOString(),
  };
}

/**
 * Maps raw Google Calendar API event item to SlimBar CalendarEvent format.
 */
export function mapGoogleEvent(item: any): CalendarEvent {
  const start = item.start?.dateTime || item.start?.date || '';
  const end = item.end?.dateTime || item.end?.date || '';
  const allDay = !item.start?.dateTime && Boolean(item.start?.date);
  const htmlLink = item.htmlLink || item.link || '';

  return {
    id: item.id || `cal-${Math.random().toString(36).slice(2)}`,
    title: item.summary || '(No title)',
    start,
    end,
    allDay,
    isAllDay: allDay,
    htmlLink,
    link: htmlLink,
    location: item.location || undefined,
  };
}

export interface FetchEventsOptions {
  retryOn401?: boolean;
  now?: Date;
  fetchFn?: typeof fetch;
}

/**
 * Hits Google Calendar API for today's events:
 * primary/events?timeMin=...&timeMax=...&singleEvents=true&orderBy=startTime&maxResults=25
 * On 401: calls removeCachedAuthToken and retries once non-interactively.
 * Stores result in calendarCache in local storage.
 */
export async function fetchTodayEvents(
  token: string,
  options: FetchEventsOptions = {}
): Promise<CalendarEvent[]> {
  const { retryOn401 = true, now = new Date(), fetchFn = fetch } = options;
  const { timeMin, timeMax } = getTodayBounds(now);

  const params = new URLSearchParams({
    timeMin,
    timeMax,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '25',
  });

  const endpoint = `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`;

  const response = await fetchFn(endpoint, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  // 401 Unauthorized handling: remove cached token and retry once non-interactively
  if (response.status === 401 && retryOn401) {
    await removeCachedToken(token);
    const refreshedToken = await getToken(false);
    if (refreshedToken && refreshedToken !== token) {
      return fetchTodayEvents(refreshedToken, { ...options, retryOn401: false });
    }
    throw new Error('Google Calendar authorization expired (401). Please reconnect.');
  }

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    throw new Error(`Google Calendar API error (${response.status}): ${errorBody || response.statusText}`);
  }

  const data = await response.json();
  const rawItems = Array.isArray(data?.items) ? data.items : [];
  const events = rawItems.map(mapGoogleEvent);

  // Store in chrome.storage.local
  await setCalendarCache({
    fetchedAt: Date.now(),
    events,
  });

  return events;
}

export interface NextEventInfo {
  event: CalendarEvent;
  minutesUntil: number;
  isOngoing: boolean;
}

/**
 * Finds next upcoming or ongoing event for countdown calculation.
 */
export function getNextEvent(
  events: CalendarEvent[],
  nowMs: number = Date.now()
): NextEventInfo | null {
  if (!events || events.length === 0) return null;

  // Filter out past events
  const candidateEvents: NextEventInfo[] = [];

  for (const event of events) {
    if (event.allDay) {
      continue; // Skip all-day events for minute countdowns
    }

    const startMs = new Date(event.start).getTime();
    const endMs = new Date(event.end).getTime();

    if (isNaN(startMs)) continue;

    if (startMs <= nowMs && (!isNaN(endMs) ? endMs > nowMs : true)) {
      // Ongoing right now
      candidateEvents.push({
        event,
        minutesUntil: 0,
        isOngoing: true,
      });
    } else if (startMs > nowMs) {
      const diffMinutes = Math.max(1, Math.round((startMs - nowMs) / 60000));
      candidateEvents.push({
        event,
        minutesUntil: diffMinutes,
        isOngoing: false,
      });
    }
  }

  if (candidateEvents.length === 0) return null;

  // Return the closest upcoming or ongoing event
  candidateEvents.sort((a, b) => {
    if (a.isOngoing && !b.isOngoing) return -1;
    if (!a.isOngoing && b.isOngoing) return 1;
    return a.minutesUntil - b.minutesUntil;
  });

  return candidateEvents[0] || null;
}

/**
 * Disconnects Google Calendar: removes cached token and clears local calendarCache.
 */
export async function disconnectCalendar(): Promise<void> {
  const token = await getToken(false);
  if (token) {
    await removeCachedToken(token);
  }
  await clearCalendarCache();
}

