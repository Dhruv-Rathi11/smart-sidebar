/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  fetchLeetCode,
  fetchGitHub,
  isValidStatsUsername,
  parseLeetCodeGraphQLResponse,
  STATS_CACHE_TTL_MS,
  STATS_FAILURE_BACKOFF_MS,
  __resetStatsInFlightForTests,
} from '../src/background/stats';
import { handleStatsMessage } from '../src/entrypoints/background';
import { ChromeStatsPort } from '../src/platform';
import { mockBrowser } from './setup';

describe('Background Stats Service (LeetCode & GitHub)', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    __resetStatsInFlightForTests();
    await mockBrowser.storage.local.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Username validation', () => {
    it('accepts valid usernames and rejects empty or malformed usernames without network calls', async () => {
      expect(isValidStatsUsername('tourist')).toBe(true);
      expect(isValidStatsUsername('dhruv_rathi-11')).toBe(true);
      expect(isValidStatsUsername('')).toBe(false);
      expect(isValidStatsUsername('bad user')).toBe(false);
      expect(isValidStatsUsername('../admin')).toBe(false);
      expect(isValidStatsUsername('a'.repeat(41))).toBe(false);

      const mockFetch = vi.fn();
      const emptyRes = await fetchLeetCode('   ', { fetchImpl: mockFetch as any });
      expect(emptyRes).toEqual({ ok: false, error: 'no_username' });

      const invalidRes = await fetchLeetCode('bad/user?x=1', { fetchImpl: mockFetch as any });
      expect(invalidRes).toEqual({ ok: false, error: 'invalid_username' });

      const ghInvalid = await fetchGitHub('invalid user!', { fetchImpl: mockFetch as any });
      expect(ghInvalid).toEqual({ ok: false, error: 'invalid_username' });

      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('LeetCode parsing & fetching', () => {
    it('parses valid matchedUser payload accurately', () => {
      const parsed = parseLeetCodeGraphQLResponse('alice', {
        data: {
          matchedUser: {
            submitStatsGlobal: {
              acSubmissionNum: [
                { difficulty: 'All', count: 150 },
                { difficulty: 'Easy', count: 70 },
                { difficulty: 'Medium', count: 60 },
                { difficulty: 'Hard', count: 20 },
              ],
            },
            userCalendar: {
              streak: 14,
              totalActiveDays: 95,
            },
          },
        },
      }, 1000);

      expect(parsed).toEqual({
        ok: true,
        data: {
          username: 'alice',
          solved: 150,
          easy: 70,
          medium: 60,
          hard: 20,
          streak: 14,
          totalActiveDays: 95,
          fetchedAt: 1000,
        },
      });
    });

    it('returns not_found when matchedUser is null', () => {
      const parsed = parseLeetCodeGraphQLResponse('nobody', {
        data: { matchedUser: null },
      });
      expect(parsed).toEqual({ ok: false, error: 'not_found' });
    });

    it('returns bad_shape when payload fields are missing or malformed', () => {
      expect(parseLeetCodeGraphQLResponse('alice', null)).toEqual({ ok: false, error: 'bad_shape' });
      expect(parseLeetCodeGraphQLResponse('alice', {})).toEqual({ ok: false, error: 'bad_shape' });
      expect(
        parseLeetCodeGraphQLResponse('alice', {
          data: { matchedUser: { submitStatsGlobal: {} } },
        }),
      ).toEqual({ ok: false, error: 'bad_shape' });
      expect(
        parseLeetCodeGraphQLResponse('alice', {
          data: { matchedUser: { submitStatsGlobal: { acSubmissionNum: [] } } },
        }),
      ).toEqual({ ok: false, error: 'bad_shape' });
    });

    it('caches successful results and returns cache hits without calling fetch', async () => {
      let currentTime = 1_000_000;
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              matchedUser: {
                submitStatsGlobal: {
                  acSubmissionNum: [
                    { difficulty: 'All', count: 45 },
                    { difficulty: 'Easy', count: 20 },
                    { difficulty: 'Medium', count: 20 },
                    { difficulty: 'Hard', count: 5 },
                  ],
                },
                userCalendar: { streak: 4, totalActiveDays: 12 },
              },
            },
          }),
          { status: 200 },
        ),
      );

      const first = await fetchLeetCode('alice', {
        now: () => currentTime,
        fetchImpl: mockFetch as any,
      });
      expect(first.ok).toBe(true);
      if (first.ok) {
        expect(first.data.solved).toBe(45);
        expect(first.cached).toBeUndefined();
      }
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Within 30m TTL -> cache hit, 0 extra fetch calls
      currentTime += STATS_CACHE_TTL_MS - 10_000;
      const second = await fetchLeetCode('alice', {
        now: () => currentTime,
        fetchImpl: mockFetch as any,
      });
      expect(second.ok).toBe(true);
      if (second.ok) {
        expect(second.cached).toBe(true);
        expect(second.data.solved).toBe(45);
      }
      expect(mockFetch).toHaveBeenCalledTimes(1);

      // Past 30m TTL -> refreshes
      currentTime += 20_000;
      await fetchLeetCode('alice', {
        now: () => currentTime,
        fetchImpl: mockFetch as any,
      });
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('returns stale cache on transient network failure, but never stale cache on not_found', async () => {
      const warnSpy = vi.spyOn(console, 'warn');
      const errorSpy = vi.spyOn(console, 'error');
      let currentTime = 2_000_000;

      const okFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: {
              matchedUser: {
                submitStatsGlobal: {
                  acSubmissionNum: [{ difficulty: 'All', count: 88 }],
                },
                userCalendar: { streak: 7 },
              },
            },
          }),
          { status: 200 },
        ),
      );

      await fetchLeetCode('alice', { now: () => currentTime, fetchImpl: okFetch as any });

      // Advance past TTL and simulate network error
      currentTime += STATS_CACHE_TTL_MS + 1000;
      const failFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
      const staleRes = await fetchLeetCode('alice', {
        now: () => currentTime,
        fetchImpl: failFetch as any,
      });

      expect(staleRes.ok).toBe(true);
      if (staleRes.ok) {
        expect(staleRes.stale).toBe(true);
        expect(staleRes.cached).toBe(true);
        expect(staleRes.data.solved).toBe(88);
      }

      // Immediate retry while in 5-min backoff skips fetch and still serves stale cache
      currentTime += 60_000;
      const skippedRes = await fetchLeetCode('alice', {
        now: () => currentTime,
        fetchImpl: failFetch as any,
      });
      expect(skippedRes.ok).toBe(true);
      if (skippedRes.ok) {
        expect(skippedRes.stale).toBe(true);
      }
      expect(failFetch).toHaveBeenCalledTimes(1);

      // Past backoff window, not_found returns error instead of stale cache
      currentTime += STATS_FAILURE_BACKOFF_MS + 1000;
      const notFoundFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ data: { matchedUser: null } }), { status: 200 }),
      );
      const nfRes = await fetchLeetCode('alice', {
        now: () => currentTime,
        fetchImpl: notFoundFetch as any,
      });
      expect(nfRes).toEqual({ ok: false, error: 'not_found' });
      expect(warnSpy).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('deduplicates concurrent in-flight requests for the same user', async () => {
      let resolveFetch!: (res: Response) => void;
      const pendingFetch = vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
      );

      const p1 = fetchLeetCode('concurrentUser', { fetchImpl: pendingFetch as any });
      const p2 = fetchLeetCode('concurrentUser', { fetchImpl: pendingFetch as any });

      await vi.waitFor(() => {
        expect(pendingFetch).toHaveBeenCalledTimes(1);
      });

      resolveFetch(
        new Response(
          JSON.stringify({
            data: {
              matchedUser: {
                submitStatsGlobal: {
                  acSubmissionNum: [{ difficulty: 'All', count: 12 }],
                },
              },
            },
          }),
          { status: 200 },
        ),
      );

      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toEqual(r2);
      expect(r1.ok).toBe(true);
    });
  });

  describe('GitHub fetching & rate-limit backoff', () => {
    it('fetches public REST events, caches result, and enforces escalated backoff on 429', async () => {
      const warnSpy = vi.spyOn(console, 'warn');
      const errorSpy = vi.spyOn(console, 'error');
      let currentTime = 5_000_000;
      const todayIso = new Date().toISOString();

      const okFetch = vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([
            {
              type: 'PushEvent',
              created_at: todayIso,
              payload: { size: 3 },
            },
          ]),
          { status: 200 },
        ),
      );

      const first = await fetchGitHub('octocat', {
        now: () => currentTime,
        fetchImpl: okFetch as any,
      });
      expect(first.ok).toBe(true);
      if (first.ok) {
        expect(first.data.username).toBe('octocat');
        expect(first.data.totalContributions).toBe(3);
        expect(first.data.currentStreak).toBeGreaterThanOrEqual(1);
      }

      // Fresh hit uses cache
      const cachedHit = await fetchGitHub('octocat', {
        now: () => currentTime + 1000,
        fetchImpl: okFetch as any,
      });
      expect(cachedHit.ok).toBe(true);
      if (cachedHit.ok) expect(cachedHit.cached).toBe(true);
      expect(okFetch).toHaveBeenCalledTimes(1);

      // Rate-limited (429) on new user without cache enters persistent backoff
      const rateLimitFetch = vi.fn().mockResolvedValue(
        new Response('rate limit', { status: 429 }),
      );

      const rl1 = await fetchGitHub('limitedUser', {
        now: () => currentTime,
        fetchImpl: rateLimitFetch as any,
      });
      expect(rl1).toEqual({ ok: false, error: 'rate_limited' });

      // Retry within 5 min does NOT invoke fetch
      const rl2 = await fetchGitHub('limitedUser', {
        now: () => currentTime + STATS_FAILURE_BACKOFF_MS - 5000,
        fetchImpl: rateLimitFetch as any,
      });
      expect(rl2).toEqual({ ok: false, error: 'rate_limited' });
      expect(rateLimitFetch).toHaveBeenCalledTimes(1);

      // 2nd failure after first backoff expires triggers escalated (2x = 10m) backoff
      currentTime += STATS_FAILURE_BACKOFF_MS + 1000;
      await fetchGitHub('limitedUser', {
        now: () => currentTime,
        fetchImpl: rateLimitFetch as any,
      });
      expect(rateLimitFetch).toHaveBeenCalledTimes(2);

      // 6 minutes later (> 5m, < 10m) should still be backed off
      currentTime += STATS_FAILURE_BACKOFF_MS + 60_000;
      await fetchGitHub('limitedUser', {
        now: () => currentTime,
        fetchImpl: rateLimitFetch as any,
      });
      expect(rateLimitFetch).toHaveBeenCalledTimes(2);

      expect(warnSpy).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();
    });
  });

  describe('Background message validation & ChromeStatsPort', () => {
    it('rejects untrusted senders missing or mismatching chrome.runtime.id', async () => {
      const noSender = await handleStatsMessage(
        { type: 'SLIMBAR_GET_LEETCODE', username: 'alice' },
        undefined,
      );
      expect(noSender.handled).toBe(false);

      const wrongSender = await handleStatsMessage(
        { type: 'SLIMBAR_GET_GITHUB', username: 'octocat' },
        { id: 'untrusted-extension-id' },
      );
      expect(wrongSender.handled).toBe(false);
    });

    it('accepts trusted extension sender and validates username in handler', async () => {
      const invalidRes = await handleStatsMessage(
        { type: 'SLIMBAR_GET_LEETCODE', username: 'bad/username' },
        { id: 'test-extension-id' },
      );
      expect(invalidRes).toEqual({
        handled: true,
        response: { ok: false, error: 'invalid_username' },
      });
    });

    it('ChromeStatsPort routes requests via runtime.sendMessage and handles lastError cleanly', async () => {
      mockBrowser.runtime.sendMessage.mockImplementationOnce((msg: any, cb?: (res: any) => void) => {
        expect(msg).toEqual({
          type: 'SLIMBAR_GET_LEETCODE',
          username: 'alice',
          forceRefresh: true,
        });
        cb?.({
          ok: true,
          data: { username: 'alice', solved: 10, easy: 5, medium: 3, hard: 2, fetchedAt: 123 },
        });
      });

      const port = new ChromeStatsPort();
      const lcRes = await port.getLeetCodeStats('alice', { forceRefresh: true });
      expect(lcRes.ok).toBe(true);

      mockBrowser.runtime.sendMessage.mockImplementationOnce((_msg: any, cb?: (res: any) => void) => {
        mockBrowser.runtime.lastError = { message: 'Could not establish connection' };
        cb?.(undefined);
        mockBrowser.runtime.lastError = null;
      });

      const errRes = await port.getGitHubStats('octocat');
      expect(errRes).toEqual({ ok: false, error: 'network' });
    });
  });
});
