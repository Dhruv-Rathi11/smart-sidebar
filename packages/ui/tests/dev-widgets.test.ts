import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  calculateStreakFromDays,
  parseEventsToContributionDays,
  getGitHubStats,
  ContributionDay,
} from '../src/lib/github';
import {
  incrementLeetCodeSolved,
  decrementLeetCodeSolved,
  getEffectiveLeetCodeStreak,
  setLeetCodeDailyTarget,
} from '../src/lib/leetcode/manual';
import {
  defaultLeetCodeProvider,
  ExperimentalLeetCodeProvider,
} from '../src/lib/leetcode/provider';
import {
  setGitHubCache,
  getGitHubCache,
  setLeetCodeState,
  getLeetCodeState,
} from '../src/lib/storage';
import { LeetCodeState } from '@slimbar/shared';

describe('Optional Dev Widgets', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await setGitHubCache({
      username: '',
      currentStreak: 0,
      longestStreak: 0,
      totalContributions: 0,
      fetchedAt: 0,
    });
    await setLeetCodeState({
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
  });

  describe('GitHub Streak Logic & Event Parsing', () => {
    const refDate = new Date('2026-11-14T12:00:00'); // Saturday, Nov 14 2026

    it('computes current streak when user contributed today', () => {
      const days: ContributionDay[] = [
        { date: '2026-11-14', count: 4 }, // Today
        { date: '2026-11-13', count: 2 }, // Yesterday
        { date: '2026-11-12', count: 1 }, // 2 days ago
        { date: '2026-11-10', count: 3 }, // Gap on Nov 11
      ];

      const res = calculateStreakFromDays(days, refDate);
      expect(res.currentStreak).toBe(3);
      expect(res.totalContributions).toBe(10);
      expect(res.longestStreak).toBe(3);
    });

    it('computes active streak when user contributed yesterday but not yet today', () => {
      const days: ContributionDay[] = [
        { date: '2026-11-14', count: 0 }, // No commits today yet
        { date: '2026-11-13', count: 5 }, // Yesterday
        { date: '2026-11-12', count: 3 }, // 2 days ago
        { date: '2026-11-11', count: 2 }, // 3 days ago
      ];

      const res = calculateStreakFromDays(days, refDate);
      expect(res.currentStreak).toBe(3); // Streak is preserved from yesterday
      expect(res.totalContributions).toBe(10);
      expect(res.longestStreak).toBe(3);
    });

    it('resets current streak to 0 when yesterday and today both have 0 contributions', () => {
      const days: ContributionDay[] = [
        { date: '2026-11-14', count: 0 },
        { date: '2026-11-13', count: 0 },
        { date: '2026-11-12', count: 10 },
        { date: '2026-11-11', count: 5 },
      ];

      const res = calculateStreakFromDays(days, refDate);
      expect(res.currentStreak).toBe(0);
      expect(res.longestStreak).toBe(2);
      expect(res.totalContributions).toBe(15);
    });

    it('correctly calculates longer historic streaks', () => {
      const days: ContributionDay[] = [
        { date: '2026-10-01', count: 1 },
        { date: '2026-10-02', count: 2 },
        { date: '2026-10-03', count: 3 },
        { date: '2026-10-04', count: 1 },
        { date: '2026-10-05', count: 2 }, // 5-day historic streak
        { date: '2026-11-14', count: 1 }, // 1-day current streak
      ];

      const res = calculateStreakFromDays(days, refDate);
      expect(res.currentStreak).toBe(1);
      expect(res.longestStreak).toBe(5);
      expect(res.totalContributions).toBe(10);
    });

    it('parses public events from GitHub REST API into contribution days', () => {
      const mockEvents = [
        {
          type: 'PushEvent',
          created_at: '2026-11-14T08:30:00Z',
          payload: { commits: [{}, {}] }, // 2 commits
        },
        {
          type: 'PullRequestEvent',
          created_at: '2026-11-14T10:00:00Z',
        },
        {
          type: 'IssuesEvent',
          created_at: '2026-11-13T15:00:00Z',
        },
        {
          type: 'WatchEvent', // Not a contribution event
          created_at: '2026-11-13T12:00:00Z',
        },
      ];

      const parsed = parseEventsToContributionDays(mockEvents);
      expect(parsed).toEqual(
        expect.arrayContaining([
          { date: '2026-11-14', count: 3 },
          { date: '2026-11-13', count: 1 },
        ])
      );
    });
  });

  describe('GitHub API Error & Rate Limit Handling', () => {
    it('returns friendly error for invalid/not-found username (404)', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockResolvedValue({
        status: 404,
        ok: false,
        headers: new Headers(),
      });

      try {
        const stats = await getGitHubStats('definitely_invalid_user_xyz', undefined, true);
        expect(stats.error).toContain('not found');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('returns friendly error for non-200 HTTP response and unexpected JSON shape', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        status: 502,
        ok: false,
        headers: new Headers(),
      });

      try {
        const errStats = await getGitHubStats('octocat', undefined, true);
        expect(errStats.error).toContain('HTTP 502');

        globalThis.fetch = vi.fn().mockResolvedValueOnce({
          status: 200,
          ok: true,
          headers: new Headers(),
          json: async () => ({ unexpected: 'object-not-array' }),
        });

        const shapeStats = await getGitHubStats('octocat', undefined, true);
        expect(shapeStats.error).toContain('Unexpected response format');
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('backs off and returns cached data when rate limited', async () => {
      // Setup existing cache
      await setGitHubCache({
        username: 'octocat',
        currentStreak: 12,
        longestStreak: 25,
        totalContributions: 300,
        fetchedAt: Date.now() - 30 * 60 * 1000, // 30 min ago
      });

      // Mock rate limit 403 response
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockResolvedValue({
        status: 403,
        ok: false,
        headers: new Headers({
          'x-ratelimit-remaining': '0',
          'x-ratelimit-reset': String(Math.floor((Date.now() + 3600000) / 1000)),
        }),
      });

      try {
        const stats = await getGitHubStats('octocat', undefined, true);
        expect(stats.rateLimited).toBe(true);
        expect(stats.isOffline).toBe(true);
        expect(stats.currentStreak).toBe(12);
        expect(stats.totalContributions).toBe(300);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('serves from 1h cache without hitting network if cache is fresh', async () => {
      await setGitHubCache({
        username: 'torvalds',
        currentStreak: 45,
        longestStreak: 90,
        totalContributions: 1200,
        fetchedAt: Date.now() - 10 * 60 * 1000, // 10 min ago
      });

      const fetchSpy = vi.fn();
      const originalFetch = globalThis.fetch;
      globalThis.fetch = fetchSpy;

      try {
        const stats = await getGitHubStats('torvalds', undefined, false);
        expect(stats.currentStreak).toBe(45);
        expect(stats.longestStreak).toBe(90);
        expect(fetchSpy).not.toHaveBeenCalled();
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  describe('LeetCode Manual Mode (100% Local / Offline)', () => {
    const today = '2026-11-14';
    const yesterday = '2026-11-13';
    const twoDaysAgo = '2026-11-12';

    const baseState: LeetCodeState = {
      username: '',
      mode: 'manual',
      dailyTarget: 3,
      solvedToday: 0,
      totalSolved: 50,
      easySolved: 20,
      mediumSolved: 25,
      hardSolved: 5,
      streak: 0,
      fetchedAt: 0,
    };

    it('increments solved problems and difficulty breakdown with zero network', () => {
      let state = incrementLeetCodeSolved(baseState, 'easy', today);
      expect(state.totalSolved).toBe(51);
      expect(state.solvedToday).toBe(1);
      expect(state.easySolved).toBe(21);
      expect(state.streak).toBe(0); // Daily target of 3 not yet met

      state = incrementLeetCodeSolved(state, 'medium', today);
      expect(state.totalSolved).toBe(52);
      expect(state.solvedToday).toBe(2);
      expect(state.mediumSolved).toBe(26);
      expect(state.streak).toBe(0);

      // 3rd problem reaches daily target!
      state = incrementLeetCodeSolved(state, 'hard', today);
      expect(state.totalSolved).toBe(53);
      expect(state.solvedToday).toBe(3);
      expect(state.hardSolved).toBe(6);
      expect(state.streak).toBe(1); // Target met, streak begins
    });

    it('advances streak consecutively when target met on successive days', () => {
      const stateYesterday: LeetCodeState = {
        ...baseState,
        solvedToday: 3,
        totalSolved: 53,
        streak: 4,
        lastDoneDay: yesterday,
      };

      expect(getEffectiveLeetCodeStreak(stateYesterday, today)).toBe(4);

      // Today solve 1 and 2
      let stateToday = incrementLeetCodeSolved(stateYesterday, 'easy', today);
      stateToday = incrementLeetCodeSolved(stateToday, 'medium', today);
      expect(stateToday.streak).toBe(4); // Not reached 3 yet

      // Reach target of 3 today
      stateToday = incrementLeetCodeSolved(stateToday, 'hard', today);
      expect(stateToday.streak).toBe(5); // Consecutive day advanced
      expect(stateToday.lastDoneDay).toBe(today);
      expect(getEffectiveLeetCodeStreak(stateToday, today)).toBe(5);
    });

    it('does not increment streak twice on the same day when solving beyond target', () => {
      const metState: LeetCodeState = {
        ...baseState,
        solvedToday: 3,
        totalSolved: 53,
        streak: 5,
        lastDoneDay: today,
      };

      const extraProblem = incrementLeetCodeSolved(metState, 'easy', today);
      expect(extraProblem.solvedToday).toBe(4);
      expect(extraProblem.totalSolved).toBe(54);
      expect(extraProblem.streak).toBe(5); // Streak remains 5
    });

    it('resets streak to 1 after a missed day once target is achieved again', () => {
      const missedState: LeetCodeState = {
        ...baseState,
        solvedToday: 0,
        totalSolved: 50,
        streak: 10,
        lastDoneDay: twoDaysAgo, // Missed yesterday
      };

      expect(getEffectiveLeetCodeStreak(missedState, today)).toBe(0);

      // Solve 3 problems today
      let current = incrementLeetCodeSolved(missedState, 'easy', today);
      current = incrementLeetCodeSolved(current, 'easy', today);
      current = incrementLeetCodeSolved(current, 'easy', today);

      expect(current.solvedToday).toBe(3);
      expect(current.streak).toBe(1); // Reset to 1 after missed day
      expect(getEffectiveLeetCodeStreak(current, today)).toBe(1);
    });

    it('decrements problem count and clamps at 0', () => {
      const stateWithSolved: LeetCodeState = {
        ...baseState,
        totalSolved: 1,
        solvedToday: 1,
        easySolved: 1,
      };

      const decremented = decrementLeetCodeSolved(stateWithSolved, 'easy');
      expect(decremented.totalSolved).toBe(0);
      expect(decremented.solvedToday).toBe(0);
      expect(decremented.easySolved).toBe(0);

      const clamped = decrementLeetCodeSolved(decremented, 'easy');
      expect(clamped.totalSolved).toBe(0);
      expect(clamped.solvedToday).toBe(0);
      expect(clamped.easySolved).toBe(0);
    });

    it('updates daily target configuration', () => {
      const updated = setLeetCodeDailyTarget(baseState, 5);
      expect(updated.dailyTarget).toBe(5);
    });
  });

  describe('LeetCode Experimental Provider & Error Handling', () => {
    it('implements LeetCodeProvider interface and is marked experimental', () => {
      const provider = new ExperimentalLeetCodeProvider();
      expect(provider.isExperimental).toBe(true);
      expect(typeof provider.getStats).toBe('function');
    });

    it('parses valid LeetCode GraphQL stats cleanly', async () => {
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: {
            matchedUser: {
              username: 'neetcode',
              submitStatsGlobal: {
                acSubmissionNum: [
                  { difficulty: 'All', count: 450 },
                  { difficulty: 'Easy', count: 150 },
                  { difficulty: 'Medium', count: 230 },
                  { difficulty: 'Hard', count: 70 },
                ],
              },
              userCalendar: { streak: 19 },
            },
          },
        }),
      });

      try {
        const res = await defaultLeetCodeProvider.getStats('neetcode');
        expect(res).toEqual({
          solved: 450,
          easy: 150,
          medium: 230,
          hard: 70,
          streak: 19,
        });
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    it('handles invalid username, rate limits, bad JSON shape, and offline errors gracefully', async () => {
      const originalFetch = globalThis.fetch;
      try {
        // 1. User not found (matchedUser === null)
        globalThis.fetch = vi.fn().mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ data: { matchedUser: null } }),
        });
        await expect(defaultLeetCodeProvider.getStats('no_such_user')).rejects.toThrow(/not found/i);

        // 2. Rate limited (429)
        globalThis.fetch = vi.fn().mockResolvedValueOnce({
          ok: false,
          status: 429,
        });
        await expect(defaultLeetCodeProvider.getStats('testuser')).rejects.toThrow(/rate limited/i);

        // 3. Unexpected JSON shape
        globalThis.fetch = vi.fn().mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ unexpected: true }),
        });
        await expect(defaultLeetCodeProvider.getStats('testuser')).rejects.toThrow(/Unexpected response/i);

        // 4. Network error
        globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('Failed to fetch'));
        await expect(defaultLeetCodeProvider.getStats('testuser')).rejects.toThrow(/Network error/i);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});

