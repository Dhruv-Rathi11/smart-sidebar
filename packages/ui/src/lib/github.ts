import { GitHubCache } from '@slimbar/shared';
import { getPreviousDayKey, toDayKey } from './counters';
import { getActiveHttpPort } from './http';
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
    if (!ev || typeof ev !== 'object' || typeof ev.created_at !== 'string') continue;
    const dateKey = ev.created_at.slice(0, 10); // YYYY-MM-DD

    // Count contribution-eligible events: PushEvent, CreateEvent, PullRequestEvent, IssuesEvent
    if (ev.type === 'PushEvent') {
      const commits = Array.isArray(ev.payload?.commits) && ev.payload.commits.length > 0
        ? ev.payload.commits.length
        : 1;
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

interface FetchContributionsResult {
  days: ContributionDay[];
  total?: number;
  rateLimited?: boolean;
  resetTime?: number;
  error?: string;
  userNotFound?: boolean;
}

/**
 * Fetches contribution calendar via GitHub's official GraphQL API (requires user token).
 */
async function fetchGraphQLContributions(
  username: string,
  token: string
): Promise<FetchContributionsResult> {
  const query =
    'query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { contributionCount date } } } } } }';

  const res = await getActiveHttpPort().fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `bearer ${token.trim()}`,
      'Content-Type': 'application/json',
      'User-Agent': 'SlimBar-Smart-Sidebar',
    },
    body: JSON.stringify({ query, variables: { login: username.trim() } }),
  });

  if (res.status === 401) {
    return { days: [], error: 'GitHub token is invalid or expired.' };
  }
  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers?.get?.('x-ratelimit-remaining');
    if (remaining === '0' || res.status === 429) {
      return { days: [], rateLimited: true, error: 'GitHub API rate limit reached.' };
    }
    return { days: [], error: 'GitHub token lacks permission or access was denied.' };
  }
  if (!res.ok) {
    return { days: [], error: `GitHub GraphQL error (HTTP ${res.status}).` };
  }

  let json: any;
  try {
    json = await res.json();
  } catch {
    return { days: [], error: 'Unexpected response format from GitHub API.' };
  }

  if (Array.isArray(json?.errors) && json.errors.length > 0) {
    const notFound = json.errors.some((e: any) => e?.type === 'NOT_FOUND');
    if (notFound) {
      return { days: [], userNotFound: true, error: `GitHub user "${username}" not found.` };
    }
    return { days: [], error: json.errors[0]?.message || 'GitHub GraphQL returned an error.' };
  }

  const calendar = json?.data?.user?.contributionsCollection?.contributionCalendar;
  if (!calendar || !Array.isArray(calendar.weeks)) {
    return { days: [], error: 'Unexpected response format from GitHub API.' };
  }

  const days: ContributionDay[] = [];
  for (const week of calendar.weeks) {
    if (Array.isArray(week?.contributionDays)) {
      for (const day of week.contributionDays) {
        if (day && typeof day.date === 'string') {
          days.push({
            date: day.date,
            count: Number(day.contributionCount) || 0,
          });
        }
      }
    }
  }

  return {
    days,
    total: Number(calendar.totalContributions) || days.reduce((a, b) => a + b.count, 0),
  };
}

/**
 * Fetches public events via GitHub REST API with rate-limit tracking (when no token provided).
 */
async function fetchRestContributions(username: string): Promise<FetchContributionsResult> {
  const res = await getActiveHttpPort().fetch(
    `https://api.github.com/users/${encodeURIComponent(username.trim())}/events/public?per_page=100`,
    {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'SlimBar-Smart-Sidebar',
      },
    }
  );

  // Rate limit tracking
  const remaining = res.headers?.get?.('x-ratelimit-remaining');
  const reset = res.headers?.get?.('x-ratelimit-reset');
  const resetTime = reset ? Number(reset) * 1000 : Date.now() + 60 * 60 * 1000;

  if (res.status === 403 || res.status === 429 || remaining === '0') {
    console.warn('[SlimBar] GitHub REST rate limit reached. Reset at:', new Date(resetTime).toLocaleTimeString());
    return {
      days: [],
      rateLimited: true,
      resetTime,
      error: 'GitHub API rate limit reached. Add a Personal Access Token or try again later.',
    };
  }

  if (res.status === 404) {
    return {
      days: [],
      userNotFound: true,
      error: `GitHub user "${username}" not found.`,
    };
  }

  if (!res.ok) {
    console.warn('[SlimBar] GitHub REST error:', res.status);
    return {
      days: [],
      error: `GitHub returned an error (HTTP ${res.status}).`,
    };
  }

  let events: unknown;
  try {
    events = await res.json();
  } catch {
    return {
      days: [],
      error: 'Unexpected response format from GitHub API.',
    };
  }

  if (!Array.isArray(events)) {
    return {
      days: [],
      error: 'Unexpected response format from GitHub API.',
    };
  }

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
  const hasMatchingCache =
    Boolean(cached && cached.username.toLowerCase() === cleanUsername.toLowerCase() && cached.fetchedAt > 0);

  // Return cached result if fresh and not forcing refresh
  if (
    !forceRefresh &&
    hasMatchingCache &&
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

  // Offline fast-path
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (hasMatchingCache) {
      return {
        ...cached,
        isOffline: true,
        error: 'Offline mode — showing cached GitHub stats.',
      };
    }
    return {
      username: cleanUsername,
      currentStreak: 0,
      longestStreak: 0,
      totalContributions: 0,
      fetchedAt: 0,
      isOffline: true,
      error: 'You are offline. Check your internet connection.',
    };
  }

  try {
    let days: ContributionDay[] = [];
    let totalOverride: number | undefined;
    let lastError: string | undefined;

    // 1. Try GraphQL if user provided a token
    if (token && token.trim()) {
      const gqlRes = await fetchGraphQLContributions(cleanUsername, token);
      if (gqlRes.userNotFound) {
        return {
          username: cleanUsername,
          currentStreak: 0,
          longestStreak: 0,
          totalContributions: 0,
          fetchedAt: 0,
          error: gqlRes.error,
        };
      }
      if (gqlRes.rateLimited) {
        if (hasMatchingCache) {
          return {
            ...cached,
            isOffline: true,
            rateLimited: true,
            error: gqlRes.error,
          };
        }
        return {
          username: cleanUsername,
          currentStreak: 0,
          longestStreak: 0,
          totalContributions: 0,
          fetchedAt: 0,
          rateLimited: true,
          error: gqlRes.error,
        };
      }
      if (!gqlRes.error && gqlRes.days.length > 0) {
        days = gqlRes.days;
        totalOverride = gqlRes.total;
      } else if (gqlRes.error) {
        lastError = gqlRes.error;
      }
    }

    // 2. If no token or GraphQL didn't return data, try REST API
    if (days.length === 0 && !lastError) {
      const restRes = await fetchRestContributions(cleanUsername);
      if (restRes.userNotFound) {
        return {
          username: cleanUsername,
          currentStreak: 0,
          longestStreak: 0,
          totalContributions: 0,
          fetchedAt: 0,
          error: restRes.error,
        };
      }
      if (restRes.rateLimited) {
        if (hasMatchingCache) {
          return {
            ...cached,
            isOffline: true,
            rateLimited: true,
            error: restRes.error,
          };
        }
        return {
          username: cleanUsername,
          currentStreak: 0,
          longestStreak: 0,
          totalContributions: 0,
          fetchedAt: 0,
          rateLimited: true,
          error: restRes.error,
        };
      }
      if (restRes.error) {
        lastError = restRes.error;
      } else {
        days = restRes.days;
      }
    }

    if (lastError) {
      if (hasMatchingCache) {
        return {
          ...cached,
          isOffline: true,
          error: lastError,
        };
      }
      return {
        username: cleanUsername,
        currentStreak: 0,
        longestStreak: 0,
        totalContributions: 0,
        fetchedAt: 0,
        error: lastError,
      };
    }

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
  } catch (err) {
    console.warn('[SlimBar] Network error fetching GitHub stats, using cache fallback:', err);
    if (hasMatchingCache) {
      return {
        ...cached,
        isOffline: true,
        error: 'Network error — showing cached GitHub stats.',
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
