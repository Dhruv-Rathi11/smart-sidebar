/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import {
  getToken,
  removeCachedToken,
  getTodayBounds,
  mapGoogleEvent,
  fetchTodayEvents,
  getNextEvent,
  disconnectCalendar,
} from '../src/lib/calendar';
import { CalendarEvent, CalendarCache } from '@slimbar/shared';
import { CalendarWidget, setActiveAuthPort } from '@slimbar/ui';
import { ChromeAuthPort } from '../src/platform';
import { getCalendarCache, setCalendarCache } from '../src/lib/storage';
import { mockBrowser, mockIdentity } from './setup';
import { refreshCalendarEvents } from '../src/entrypoints/background';

describe('Google Calendar Integration & Widget', () => {
  let container: HTMLElement;

  const mockGoogleEventsResponse = {
    items: [
      {
        id: 'evt-1',
        summary: 'Engineering Sync',
        start: { dateTime: new Date(Date.now() + 23 * 60 * 1000).toISOString() },
        end: { dateTime: new Date(Date.now() + 53 * 60 * 1000).toISOString() },
        htmlLink: 'https://calendar.google.com/calendar/event?eid=1',
        location: 'Google Meet',
      },
      {
        id: 'evt-2',
        summary: 'Company All-Hands',
        start: { dateTime: new Date(Date.now() + 120 * 60 * 1000).toISOString() },
        end: { dateTime: new Date(Date.now() + 180 * 60 * 1000).toISOString() },
        htmlLink: 'https://calendar.google.com/calendar/event?eid=2',
        location: 'Auditorium',
      },
      {
        id: 'evt-3',
        summary: 'Team Holiday',
        start: { date: '2026-11-14' },
        end: { date: '2026-11-15' },
        htmlLink: 'https://calendar.google.com/calendar/event?eid=3',
      },
    ],
  };

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    mockIdentity.setMockToken('valid-token-xyz');
    await setCalendarCache({ fetchedAt: 0, events: [] });
    vi.clearAllMocks();
  });

  afterEach(() => {
    render(null, container);
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  describe('Pure Functions & API Client (src/lib/calendar.ts)', () => {
    it('getToken returns token from identity API', async () => {
      mockIdentity.setMockToken('auth-token-123');
      const token = await getToken(false);
      expect(token).toBe('auth-token-123');
      expect(mockIdentity.getAuthToken).toHaveBeenCalledWith(
        { interactive: false },
        expect.any(Function)
      );
    });

    it('removeCachedToken removes token from identity cache', async () => {
      mockIdentity.setMockToken('token-to-remove');
      await removeCachedToken('token-to-remove');
      expect(mockIdentity.removeCachedAuthToken).toHaveBeenCalledWith(
        { token: 'token-to-remove' },
        expect.any(Function)
      );
    });

    it('getTodayBounds generates ISO boundaries covering full local day', () => {
      const fixedDate = new Date('2026-11-14T12:00:00Z');
      const { timeMin, timeMax } = getTodayBounds(fixedDate);

      const minDate = new Date(timeMin);
      const maxDate = new Date(timeMax);

      expect(minDate.getHours()).toBe(0);
      expect(minDate.getMinutes()).toBe(0);
      expect(maxDate.getHours()).toBe(23);
      expect(maxDate.getMinutes()).toBe(59);
    });

    it('mapGoogleEvent maps raw Google items to CalendarEvent schema', () => {
      const rawItem = {
        id: 'google-item-123',
        summary: 'Design Review',
        start: { dateTime: '2026-11-14T14:00:00Z' },
        end: { dateTime: '2026-11-14T15:00:00Z' },
        htmlLink: 'https://calendar.google.com/test',
        location: 'Room 402',
      };

      const mapped = mapGoogleEvent(rawItem);
      expect(mapped).toEqual({
        id: 'google-item-123',
        title: 'Design Review',
        start: '2026-11-14T14:00:00Z',
        end: '2026-11-14T15:00:00Z',
        allDay: false,
        isAllDay: false,
        htmlLink: 'https://calendar.google.com/test',
        link: 'https://calendar.google.com/test',
        location: 'Room 402',
      });
    });

    it('mapGoogleEvent handles all-day events correctly', () => {
      const rawAllDay = {
        id: 'allday-1',
        summary: 'Public Holiday',
        start: { date: '2026-11-14' },
        end: { date: '2026-11-15' },
      };

      const mapped = mapGoogleEvent(rawAllDay);
      expect(mapped.allDay).toBe(true);
      expect(mapped.isAllDay).toBe(true);
      expect(mapped.title).toBe('Public Holiday');
    });

    it('fetchTodayEvents queries Google Calendar primary endpoint with today bounds', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockGoogleEventsResponse,
      });

      const events = await fetchTodayEvents('test-token', { fetchFn: mockFetch as any });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('calendar/v3/calendars/primary/events'),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer test-token',
          }),
        })
      );

      expect(events).toHaveLength(3);
      expect(events[0]!.title).toBe('Engineering Sync');

      // Stored in local storage cache
      const cached = await getCalendarCache();
      expect(cached.events.length).toBe(3);
      expect(cached.fetchedAt).toBeGreaterThan(0);
    });

    it('fetchTodayEvents on 401 removes cached token and retries once non-interactively', async () => {
      let callCount = 0;
      const mockFetch = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.resolve({
            ok: false,
            status: 401,
            statusText: 'Unauthorized',
            text: async () => 'Invalid Credentials',
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => mockGoogleEventsResponse,
        });
      });

      // Token 1 expires, Token 2 is returned on retry
      mockIdentity.setMockToken('refreshed-token-456');

      const events = await fetchTodayEvents('expired-token-123', {
        fetchFn: mockFetch as any,
      });

      expect(mockIdentity.removeCachedAuthToken).toHaveBeenCalledWith(
        { token: 'expired-token-123' },
        expect.any(Function)
      );
      expect(callCount).toBe(2);
      expect(events.length).toBe(3);
    });

    it('getNextEvent calculates minutes until next upcoming event', () => {
      const now = Date.now();
      const events: CalendarEvent[] = [
        {
          id: '1',
          title: 'Planning Meeting',
          start: new Date(now + 23 * 60 * 1000).toISOString(),
          end: new Date(now + 53 * 60 * 1000).toISOString(),
          allDay: false,
        },
      ];

      const next = getNextEvent(events, now);
      expect(next).not.toBeNull();
      expect(next?.minutesUntil).toBe(23);
      expect(next?.isOngoing).toBe(false);
      expect(next?.event.title).toBe('Planning Meeting');
    });

    it('disconnectCalendar removes token and clears local cache', async () => {
      mockIdentity.setMockToken('active-token');
      await setCalendarCache({
        fetchedAt: Date.now(),
        events: [{ id: '1', title: 'Cached Event', start: '', end: '' }],
      });

      await disconnectCalendar();

      expect(mockIdentity.removeCachedAuthToken).toHaveBeenCalledWith(
        { token: 'active-token' },
        expect.any(Function)
      );

      const cache = await getCalendarCache();
      expect(cache.events).toHaveLength(0);
      expect(cache.fetchedAt).toBe(0);
    });
  });

  describe('ACCEPTANCE: Offline Cache, Connection, & Disconnect', () => {
    it('not connected: renders "Connect Google Calendar" button', async () => {
      render(h(CalendarWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('button[aria-label="Connect Google Calendar"]')).not.toBeNull();
      });

      expect(container.textContent).toContain('Google Calendar');
      expect(container.textContent).toContain('Connect read-only Google Calendar');
    });

    it('connect: clicking connect authenticates, fetches events, and displays them', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockGoogleEventsResponse,
      });
      global.fetch = mockFetch as any;

      render(h(CalendarWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('button[aria-label="Connect Google Calendar"]')).not.toBeNull();
      });

      const connectBtn = container.querySelector<HTMLButtonElement>(
        'button[aria-label="Connect Google Calendar"]'
      )!;
      connectBtn.click();

      await vi.waitFor(() => {
        expect(container.textContent).toContain('Engineering Sync');
        expect(container.textContent).toContain('Company All-Hands');
      });

      // Shows "next event in 23 min" countdown banner
      expect(container.querySelector('.sb-event-countdown')?.textContent).toContain(
        'next event in 23 min'
      );
    });

    it('ACCEPTANCE: offline still shows cached events with offline notice', async () => {
      // 1. Populate cache
      const cachedAt = Date.now() - 5 * 60 * 1000; // 5 min ago
      await setCalendarCache({
        fetchedAt: cachedAt,
        events: [
          {
            id: 'cached-1',
            title: 'Offline Standup',
            start: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
            end: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            htmlLink: 'https://meet.google.com/abc-defg-hij',
            location: 'Online',
          },
        ],
      });

      // 2. Render while offline
      Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });

      render(h(CalendarWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.textContent).toContain('Offline Standup');
      });

      // Offline badge indicates cached data
      expect(container.textContent).toContain('Offline (cached 5m ago)');

      // Reset navigator
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    });

    it('clicking an event opens htmlLink in a new tab', async () => {
      const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

      await setCalendarCache({
        fetchedAt: Date.now(),
        events: [
          {
            id: 'link-evt',
            title: '1-on-1 Sync',
            start: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
            end: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
            htmlLink: 'https://calendar.google.com/event?id=123',
          },
        ],
      });

      render(h(CalendarWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('.sb-calendar-event-item')).not.toBeNull();
      });

      const item = container.querySelector<HTMLElement>('.sb-calendar-event-item')!;
      item.click();

      expect(openSpy).toHaveBeenCalledWith(
        'https://calendar.google.com/event?id=123',
        '_blank',
        'noopener,noreferrer'
      );

      openSpy.mockRestore();
    });

    it('ACCEPTANCE: disconnect clears token and cache', async () => {
      await setCalendarCache({
        fetchedAt: Date.now(),
        events: [
          {
            id: 'evt-x',
            title: 'Team Retrospective',
            start: new Date().toISOString(),
            end: new Date().toISOString(),
          },
        ],
      });

      render(h(CalendarWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('button[aria-label="Disconnect Google Calendar"]')).not.toBeNull();
      });

      const disconnectBtn = container.querySelector<HTMLButtonElement>(
        'button[aria-label="Disconnect Google Calendar"]'
      )!;
      disconnectBtn.click();

      await vi.waitFor(async () => {
        const cache = await getCalendarCache();
        expect(cache.events.length).toBe(0);
        expect(cache.fetchedAt).toBe(0);
        expect(container.querySelector('button[aria-label="Connect Google Calendar"]')).not.toBeNull();
      });
    });

    it('background refreshCalendarEvents updates cache when token is present', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockGoogleEventsResponse,
      });
      global.fetch = mockFetch as any;

      mockIdentity.setMockToken('bg-token-789');

      await refreshCalendarEvents();

      const cache = await getCalendarCache();
      expect(cache.events.length).toBe(3);
      expect(cache.events[0]!.title).toBe('Engineering Sync');
    });

    it('renders friendly "Calendar not configured" state when oauth2 client_id is a placeholder', async () => {
      const originalImpl = mockBrowser.runtime.getManifest.getMockImplementation();
      mockBrowser.runtime.getManifest.mockReturnValue({
        manifest_version: 3,
        version: '1.0.0',
        oauth2: {
          client_id: 'YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com',
          scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
        },
      });

      try {
        const chromeAuth = new ChromeAuthPort();
        expect(chromeAuth.isConfigured()).toBe(false);
        setActiveAuthPort(chromeAuth);

        render(h(CalendarWidget, { size: 'expanded' }), container);

        await vi.waitFor(() => {
          expect(container.textContent).toContain('Calendar not configured');
        });
        expect(container.querySelector('.sb-calendar-not-configured')).not.toBeNull();
      } finally {
        if (originalImpl) {
          mockBrowser.runtime.getManifest.mockImplementation(originalImpl);
        } else {
          mockBrowser.runtime.getManifest.mockReturnValue({
            manifest_version: 3,
            version: '1.0.0',
            oauth2: {
              client_id: 'test-configured-client.apps.googleusercontent.com',
              scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
            },
          });
        }
      }
    });
  });
});

