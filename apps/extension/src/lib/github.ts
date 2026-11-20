import { GitHubCache } from '@slimbar/shared';
import { getPreviousDayKey, toDayKey } from './counters';
import { getGitHubCache, setGitHubCache } from './storage';

export const GITHUB_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface ContributionDay {
  date: string; // YYYY-MM-DD
  count: number;
}

export interface GitHubStreakResult {
  username: string;
  currentStreak: number;
  longestStreak: number;
  totalContributions: number;
  fetchedAt: number;
  isOffline?: boolean;
  rateLimited?: boolean;
  error?: string;
}

/**
 * Checks if the extension has permission to contact api.github.com.
 */
export async function hasGitHubPermission(): Promise<boolean> {
  if (typeof chrome !== 'undefined' && chrome.permissions?.contains) {
    try {
      return await chrome.permissions.contains({
        origins: ['https://api.github.com/*'],
      });
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Requests user approval for the optional api.github.com permission.
 */
export async function requestGitHubPermission(): Promise<boolean> {
  if (typeof chrome !== 'undefined' && chrome.permissions?.request) {
    try {
      return await chrome.permissions.request({
        origins: ['https://api.github.com/*'],
      });
    } catch (err) {
      console.warn('[SlimBar] Failed to request GitHub permission:', err);
      return false;
    }
  }
  return true;
}

/**
 * Pure function: calculates current streak, longest streak, and total contributions
 * from a list of contribution days (sorted or unsorted).
 */
export function calculateStreakFromDays(
  days: ContributionDay[],
  referenceDate: Date = new Date()
): { currentStreak: number; longestStreak: number; totalContributions: number } {
  if (!days || days.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalContributions: 0 };
  }

  // Create date -> count map
  const dayMap = new Map<string, number>();
  let totalContributions = 0;

  for (const item of days) {
    const prev = dayMap.get(item.date) || 0;
    dayMap.set(item.date, prev + item.count);
    totalContributions += item.count;
  }

  const todayKey = toDayKey(referenceDate);
  const yesterdayKey = getPreviousDayKey(todayKey);

  // 1. Calculate Current Streak
  let currentStreak = 0;
  let checkKey: string | null = null;

  const todayCount = dayMap.get(todayKey) || 0;
  const yesterdayCount = dayMap.get(yesterdayKey) || 0;

  if (todayCount > 0) {
    currentStreak = 1;
    checkKey = yesterdayKey;
  } else if (yesterdayCount > 0) {
    currentStreak = 1;
    checkKey = getPreviousDayKey(yesterdayKey);
  }

  while (checkKey) {
    const cnt = dayMap.get(checkKey) || 0;
    if (cnt > 0) {
      currentStreak++;
      checkKey = getPreviousDayKey(checkKey);
    } else {
      break;
    }
  }

  // 2. Calculate Longest Streak across all recorded days
  const sortedDates = Array.from(dayMap.keys()).sort();
  let longestStreak = 0;
  let tempStreak = 0;
  let prevDateKey: string | null = null;

  for (const dKey of sortedDates) {
    const cnt = dayMap.get(dKey) || 0;
    if (cnt > 0) {
      if (prevDateKey && getPreviousDayKey(dKey) === prevDateKey) {
        tempStreak++;
      } else {
        tempStreak = 1;
      }
      prevDateKey = dKey;
      if (tempStreak > longestStreak) {
        longestStreak = tempStreak;
      }
    } else {
      tempStreak = 0;
      prevDateKey = null;
    }
  }

  if (currentStreak > longestStreak) {
    longestStreak = currentStreak;
  }

  return {
    currentStreak,
    longestStreak,
    totalContributions,
  };
}

/**
 * Parses public events from the GitHub REST API into contribution days.
 */
export function parseEventsToContributionDays(events: any[]): ContributionDay[] {
  if (!Array.isArray(events)) return [];

  const dayMap: Record<string, number> = {};

  for (const ev of events) {
    if (!ev || !ev.created_at) continue;
    const dateKey = ev.created_at.slice(0, 10); // YYYY-MM-DD

    // Count contribution-eligible events: PushEvent, CreateEvent, PullRequestEvent, IssuesEvent
    if (ev.type === 'PushEvent') {
      const commits = ev.payload?.commits?.length || 1;
      dayMap[dateKey] = (dayMap[dateKey] || 0) + commits;
    } else if (
      ev.type === 'PullRequestEvent' ||
      ev.type === 'IssuesEvent' ||
      ev.type === 'CreateEvent' ||
      ev.type === 'PullRequestReviewEvent'
    ) {
      dayMap[dateKey] = (dayMap[dateKey] || 0) + 1;
    }
  }

  return Object.entries(dayMap).map(([date, count]) => ({ date, count }));
}

/**
 * Fetches contribution calendar via GitHub's official GraphQL API (requires user token).
 */
async function fetchGraphQLContributions(
  username: string,
  token: string
): Promise<{ days: ContributionDay[]; total: number } | null> {
  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                contributionCount
                date
              }
            }
          }
        }
      }
    }
  `;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token.trim()}`,
      'Content-Type': 'application/json',
      'User-Agent': 'SlimBar-Smart-Sidebar',
    },
    body: JSON.stringify({ query, variables: { login: username.trim() } }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    console.warn('[SlimBar] GitHub GraphQL error:', res.status, errorText);
    return null;
  }

  const json = await res.json();
  const calendar = json?.data?.user?.contributionsCollection?.contributionCalendar;
  if (!calendar) return null;

  const days: ContributionDay[] = [];
  if (Array.isArray(calendar.weeks)) {
    for (const week of calendar.weeks) {
      if (Array.isArray(week.contributionDays)) {
        for (const day of week.contributionDays) {
          days.push({
            date: day.date,
            count: Number(day.contributionCount) || 0,
          });
        }
      }
    }
  }

  return { days, total: Number(calendar.totalContributions) || days.reduce((a, b) => a + b.count, 0) };
}

/**
 * Fetches public events via GitHub REST API with rate-limit tracking (when no token provided).
 */
async function fetchRestContributions(
  username: string
): Promise<{ days: ContributionDay[]; rateLimited?: boolean; resetTime?: number } | null> {
  const res = await fetch(`https://api.github.com/users/${encodeURIComponent(username.trim())}/events/public?per_page=100`, {
    headers: {
      Accept: 'application/vnd.github.v3+json',
      'User-Agent': 'SlimBar-Smart-Sidebar',
    },
  });

  // Rate limit tracking
  const remaining = res.headers.get('x-ratelimit-remaining');
  const reset = res.headers.get('x-ratelimit-reset');
  const resetTime = reset ? Number(reset) * 1000 : Date.now() + 60 * 60 * 1000;

  if (res.status === 403 || remaining === '0') {
    console.warn('[SlimBar] GitHub REST rate limit reached. Reset at:', new Date(resetTime).toLocaleTimeString());
    return { days: [], rateLimited: true, resetTime };
  }

  if (!res.ok) {
    console.warn('[SlimBar] GitHub REST error:', res.status);
    return null;
  }

  const events = await res.json();
  const days = parseEventsToContributionDays(events);
  return { days, rateLimited: false };
}

/**
 * Retrieves GitHub streak stats with 1h local cache, GraphQL preference, and silent offline fallback.
 */
export async function getGitHubStats(
  username: string,
  token?: string,
  forceRefresh: boolean = false
): Promise<GitHubStreakResult> {
  const cleanUsername = username.trim();
  if (!cleanUsername) {
    return {
      username: '',
      currentStreak: 0,
      longestStreak: 0,
      totalContributions: 0,
      fetchedAt: 0,
      error: 'Username not configured',
    };
  }

  const cached = await getGitHubCache();

  // Return cached result if fresh and not forcing refresh
  if (
    !forceRefresh &&
    cached &&
    cached.username.toLowerCase() === cleanUsername.toLowerCase() &&
    cached.fetchedAt > 0 &&
    Date.now() - cached.fetchedAt < GITHUB_CACHE_TTL_MS
  ) {
    return {
      username: cached.username,
      currentStreak: cached.currentStreak,
      longestStreak: cached.longestStreak,
      totalContributions: cached.totalContributions,
      fetchedAt: cached.fetchedAt,
    };
  }

  // Check optional permission before network call
  const hasPerm = await hasGitHubPermission();
  if (!hasPerm) {
    // Return cache if available, else permission error
    if (cached && cached.username.toLowerCase() === cleanUsername.toLowerCase()) {
      return {
        ...cached,
        isOffline: true,
      };
    }
    return {
      username: cleanUsername,
      currentStreak: 0,
      longestStreak: 0,
      totalContributions: 0,
      fetchedAt: 0,
      error: 'Permission required for api.github.com',
    };
  }

  try {
    let days: ContributionDay[] = [];
    let totalOverride: number | undefined;

    // 1. Try GraphQL if user provided a token
    if (token && token.trim()) {
      const gqlRes = await fetchGraphQLContributions(cleanUsername, token);
      if (gqlRes) {
        days = gqlRes.days;
        totalOverride = gqlRes.total;
      }
    }

    // 2. If no token or GraphQL failed, use REST API
    if (days.length === 0) {
      const restRes = await fetchRestContributions(cleanUsername);
      if (restRes?.rateLimited) {
        // Respect X-RateLimit-Remaining and back off to cache
        if (cached && cached.username.toLowerCase() === cleanUsername.toLowerCase()) {
          return {
            ...cached,
            isOffline: true,
            rateLimited: true,
          };
        }
        return {
          username: cleanUsername,
          currentStreak: 0,
          longestStreak: 0,
          totalContributions: 0,
          fetchedAt: 0,
          rateLimited: true,
          error: 'GitHub API rate limit reached. Add a personal access token in widget settings for unlimited access.',
        };
      }
      if (restRes && Array.isArray(restRes.days)) {
        days = restRes.days;
      }
    }

    if (days.length > 0) {
      const stats = calculateStreakFromDays(days);
      const total = totalOverride !== undefined ? totalOverride : stats.totalContributions;

      const newCache: GitHubCache = {
        username: cleanUsername,
        currentStreak: stats.currentStreak,
        longestStreak: stats.longestStreak,
        totalContributions: total,
        fetchedAt: Date.now(),
        token: token ? token.trim() : undefined,
      };

      await setGitHubCache(newCache);

      return {
        ...newCache,
      };
    }

    // If no days retrieved but cached data exists, fall back to cache
    if (cached && cached.username.toLowerCase() === cleanUsername.toLowerCase()) {
      return {
        ...cached,
        isOffline: true,
      };
    }

    return {
      username: cleanUsername,
      currentStreak: 0,
      longestStreak: 0,
      totalContributions: 0,
      fetchedAt: Date.now(),
    };
  } catch (err) {
    console.warn('[SlimBar] Network error fetching GitHub stats, using cache fallback:', err);
    if (cached && cached.username.toLowerCase() === cleanUsername.toLowerCase()) {
      return {
        ...cached,
        isOffline: true,
      };
    }

    return {
      username: cleanUsername,
      currentStreak: 0,
      longestStreak: 0,
      totalContributions: 0,
      fetchedAt: 0,
      isOffline: true,
      error: 'Network error. Please check your internet connection.',
    };
  }
}

