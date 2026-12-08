import type {
  GitHubStatsData,
  LeetCodeStatsData,
  StatsErrorCode,
  StatsResult,
} from '@slimbar/shared';

export const STATS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const STATS_FAILURE_BACKOFF_MS = 5 * 60 * 1000; // 5 minutes
export const STATS_RATE_LIMIT_MAX_BACKOFF_MS = 60 * 60 * 1000; // 60 minutes cap
export const STATS_FETCH_TIMEOUT_MS = 10_000; // 10 seconds

const CACHE_KEY_PREFIX = 'slimbar:stats_cache:v1';
const BACKOFF_KEY_PREFIX = 'slimbar:stats_backoff:v1';
const USERNAME_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;

const LEETCODE_GRAPHQL_QUERY = `
  query slimbarUserProfile($username: String!) {
    matchedUser(username: $username) {
      submitStatsGlobal {
        acSubmissionNum {
          difficulty
          count
        }
      }
      userCalendar {
        streak
        totalActiveDays
      }
    }
  }
`.trim();

const GITHUB_GRAPHQL_QUERY = `
  query slimbarContributions($login: String!) {
    user(login: $login) {
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
    }
  }
`.trim();

interface CachedStatsEntry<T> {
  data: T;
  fetchedAt: number;
}

interface BackoffEntry {
  nextAllowedAt: number;
  failures: number;
  lastError: StatsErrorCode;
}

export interface FetchLeetCodeOptions {
  forceRefresh?: boolean;
  now?: () => number;
  fetchImpl?: typeof fetch;
}

export interface FetchGitHubOptions {
  token?: string;
  forceRefresh?: boolean;
  now?: () => number;
  fetchImpl?: typeof fetch;
}

type StatsService = 'leetcode' | 'github';

const inFlightRequests = new Map<string, Promise<StatsResult<LeetCodeStatsData | GitHubStatsData>>>();

function isDevLoggingEnabled(): boolean {
  try {
    return Boolean((import.meta as { env?: { DEV?: boolean } })?.env?.DEV);
  } catch {
    return false;
  }
}

function debugLog(message: string): void {
  if (isDevLoggingEnabled()) {
    console.debug(`[SlimBar] ${message}`);
  }
}

export function isValidStatsUsername(username: unknown): username is string {
  return typeof username === 'string' && USERNAME_PATTERN.test(username.trim());
}

function normalizeUsername(username: string): string {
  return username.trim();
}

function cacheStorageKey(service: StatsService, username: string): string {
  return `${CACHE_KEY_PREFIX}:${service}:${username.toLowerCase()}`;
}

function backoffStorageKey(service: StatsService, username: string): string {
  return `${BACKOFF_KEY_PREFIX}:${service}:${username.toLowerCase()}`;
}

async function storageGet<T>(key: string): Promise<T | undefined> {
  const local = globalThis.chrome?.storage?.local;
  if (!local) return undefined;
  try {
    const result = await local.get(key);
    return result?.[key] as T | undefined;
  } catch {
    return undefined;
  }
}

async function storageSet(key: string, value: unknown): Promise<void> {
  const local = globalThis.chrome?.storage?.local;
  if (!local) return;
  try {
    await local.set({ [key]: value });
  } catch {
    // Ignore storage quota or transient errors
  }
}

async function storageRemove(key: string): Promise<void> {
  const local = globalThis.chrome?.storage?.local;
  if (!local) return;
  try {
    await local.remove(key);
  } catch {
    // Ignore storage errors
  }
}

function computeBackoffDurationMs(
  error: StatsErrorCode,
  previousFailures: number,
  retryAfterHeader?: string | null,
): number {
  if (error === 'rate_limited') {
    if (retryAfterHeader) {
      const seconds = Number(retryAfterHeader);
      if (Number.isFinite(seconds) && seconds > 0) {
        return Math.min(Math.max(seconds * 1000, STATS_FAILURE_BACKOFF_MS), STATS_RATE_LIMIT_MAX_BACKOFF_MS);
      }
    }
    const exponent = Math.min(Math.max(previousFailures, 0), 4);
    return Math.min(STATS_FAILURE_BACKOFF_MS * Math.pow(2, exponent), STATS_RATE_LIMIT_MAX_BACKOFF_MS);
  }
  return STATS_FAILURE_BACKOFF_MS;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  timeoutMs: number = STATS_FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export function parseLeetCodeGraphQLResponse(
  username: string,
  payload: unknown,
  fetchedAt: number = Date.now(),
): StatsResult<LeetCodeStatsData> {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'bad_shape' };
  }
  const root = payload as Record<string, unknown>;
  const data = root.data;
  if (!data || typeof data !== 'object') {
    if (Array.isArray(root.errors) && root.errors.length > 0) {
      return { ok: false, error: 'bad_shape' };
    }
    return { ok: false, error: 'bad_shape' };
  }

  const matchedUser = (data as Record<string, unknown>).matchedUser;
  if (matchedUser === null) {
    return { ok: false, error: 'not_found' };
  }
  if (!matchedUser || typeof matchedUser !== 'object') {
    return { ok: false, error: 'bad_shape' };
  }

  const userObj = matchedUser as Record<string, unknown>;
  const submitStats = userObj.submitStatsGlobal;
  if (!submitStats || typeof submitStats !== 'object') {
    return { ok: false, error: 'bad_shape' };
  }

  const acList = (submitStats as Record<string, unknown>).acSubmissionNum;
  if (!Array.isArray(acList)) {
    return { ok: false, error: 'bad_shape' };
  }

  let easy = 0;
  let medium = 0;
  let hard = 0;
  let totalAll: number | null = null;
  let sawValidEntry = false;

  for (const item of acList) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const diff = typeof entry.difficulty === 'string' ? entry.difficulty.toLowerCase() : '';
    const count = typeof entry.count === 'number' && Number.isFinite(entry.count) && entry.count >= 0
      ? Math.floor(entry.count)
      : null;
    if (count === null) continue;
    sawValidEntry = true;

    if (diff === 'all') totalAll = count;
    else if (diff === 'easy') easy = count;
    else if (diff === 'medium') medium = count;
    else if (diff === 'hard') hard = count;
  }

  if (!sawValidEntry) {
    return { ok: false, error: 'bad_shape' };
  }

  const solved = totalAll !== null ? totalAll : easy + medium + hard;

  let streak: number | undefined;
  let totalActiveDays: number | undefined;
  const calendar = userObj.userCalendar;
  if (calendar && typeof calendar === 'object') {
    const cal = calendar as Record<string, unknown>;
    if (typeof cal.streak === 'number' && Number.isFinite(cal.streak) && cal.streak >= 0) {
      streak = Math.floor(cal.streak);
    }
    if (
      typeof cal.totalActiveDays === 'number' &&
      Number.isFinite(cal.totalActiveDays) &&
      cal.totalActiveDays >= 0
    ) {
      totalActiveDays = Math.floor(cal.totalActiveDays);
    }
  }

  return {
    ok: true,
    data: {
      username,
      solved,
      easy,
      medium,
      hard,
      ...(streak !== undefined ? { streak } : {}),
      ...(totalActiveDays !== undefined ? { totalActiveDays } : {}),
      fetchedAt,
    },
  };
}

interface ContributionDay {
  date: string;
  count: number;
}

function getDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function calculateContributionStreaks(days: ContributionDay[]): {
  currentStreak: number;
  longestStreak: number;
  totalContributions: number;
} {
  if (days.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalContributions: 0 };
  }

  const map = new Map<string, number>();
  let totalContributions = 0;

  for (const day of days) {
    const count = Math.max(0, day.count);
    map.set(day.date, (map.get(day.date) || 0) + count);
    totalContributions += count;
  }

  const sortedDates = Array.from(map.keys()).sort();
  if (sortedDates.length === 0) {
    return { currentStreak: 0, longestStreak: 0, totalContributions: 0 };
  }

  const todayStr = getDateKey(new Date());
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = getDateKey(yesterdayDate);

  let currentStreak = 0;
  const checkDateStr = map.get(todayStr) ? todayStr : map.get(yesterdayStr) ? yesterdayStr : null;

  if (checkDateStr) {
    const checkDate = new Date(`${checkDateStr}T00:00:00Z`);
    while (true) {
      const key = getDateKey(checkDate);
      if ((map.get(key) || 0) > 0) {
        currentStreak += 1;
        checkDate.setUTCDate(checkDate.getUTCDate() - 1);
      } else {
        break;
      }
    }
  }

  const firstDateStr = sortedDates[0];
  const lastDateStr = sortedDates[sortedDates.length - 1];
  if (!firstDateStr || !lastDateStr) {
    return { currentStreak: 0, longestStreak: 0, totalContributions };
  }

  let longestStreak = 0;
  let running = 0;
  const cursor = new Date(`${firstDateStr}T00:00:00Z`);
  const lastDate = new Date(`${lastDateStr}T00:00:00Z`);

  while (cursor <= lastDate) {
    const key = getDateKey(cursor);
    if ((map.get(key) || 0) > 0) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { currentStreak, longestStreak, totalContributions };
}

function parseGitHubRestEvents(events: unknown): ContributionDay[] | null {
  if (!Array.isArray(events)) return null;
  const countByDay = new Map<string, number>();
  for (const ev of events) {
    if (!ev || typeof ev !== 'object') continue;
    const item = ev as Record<string, unknown>;
    if (typeof item.created_at !== 'string') continue;
    const dateKey = item.created_at.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;

    let increment = 1;
    if (item.type === 'PushEvent' && item.payload && typeof item.payload === 'object') {
      const payload = item.payload as Record<string, unknown>;
      if (typeof payload.size === 'number' && payload.size > 0) {
        increment = Math.floor(payload.size);
      } else if (Array.isArray(payload.commits) && payload.commits.length > 0) {
        increment = payload.commits.length;
      }
    }
    countByDay.set(dateKey, (countByDay.get(dateKey) || 0) + increment);
  }

  return Array.from(countByDay.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function parseGitHubGraphQLResponse(
  username: string,
  payload: unknown,
  fetchedAt: number,
): StatsResult<GitHubStatsData> {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'bad_shape' };
  }
  const root = payload as Record<string, unknown>;
  const data = root.data;
  if (!data || typeof data !== 'object') {
    return { ok: false, error: 'bad_shape' };
  }

  const user = (data as Record<string, unknown>).user;
  if (user === null) {
    return { ok: false, error: 'not_found' };
  }
  if (!user || typeof user !== 'object') {
    return { ok: false, error: 'bad_shape' };
  }

  const contribCollection = (user as Record<string, unknown>).contributionsCollection;
  const calendar = contribCollection && typeof contribCollection === 'object'
    ? (contribCollection as Record<string, unknown>).contributionCalendar
    : null;
  if (!calendar || typeof calendar !== 'object') {
    return { ok: false, error: 'bad_shape' };
  }

  const calObj = calendar as Record<string, unknown>;
  const weeks = calObj.weeks;
  if (!Array.isArray(weeks)) {
    return { ok: false, error: 'bad_shape' };
  }

  const days: ContributionDay[] = [];
  for (const week of weeks) {
    if (!week || typeof week !== 'object') continue;
    const contributionDays = (week as Record<string, unknown>).contributionDays;
    if (!Array.isArray(contributionDays)) continue;
    for (const day of contributionDays) {
      if (!day || typeof day !== 'object') continue;
      const d = day as Record<string, unknown>;
      if (typeof d.date === 'string' && typeof d.contributionCount === 'number') {
        days.push({ date: d.date, count: Math.max(0, Math.floor(d.contributionCount)) });
      }
    }
  }

  const streaks = calculateContributionStreaks(days);
  const totalContributions =
    typeof calObj.totalContributions === 'number' && Number.isFinite(calObj.totalContributions)
      ? Math.max(0, Math.floor(calObj.totalContributions))
      : streaks.totalContributions;

  return {
    ok: true,
    data: {
      username,
      currentStreak: streaks.currentStreak,
      longestStreak: streaks.longestStreak,
      totalContributions,
      fetchedAt,
    },
  };
}

function mapHttpStatusToError(status: number): StatsErrorCode {
  if (status === 404) return 'not_found';
  if (status === 429 || status === 403) return 'rate_limited';
  return `http_${status}`;
}

async function runWithCacheAndBackoff<T extends LeetCodeStatsData | GitHubStatsData>(
  service: StatsService,
  username: unknown,
  dedupeSuffix: string,
  options: { forceRefresh?: boolean; now?: () => number },
  performNetworkFetch: (normalizedUsername: string, nowMs: number) => Promise<{
    result: StatsResult<T>;
    retryAfterHeader?: string | null;
  }>,
): Promise<StatsResult<T>> {
  if (typeof username !== 'string' || username.trim().length === 0) {
    return { ok: false, error: 'no_username' };
  }
  const normalized = normalizeUsername(username);
  if (!isValidStatsUsername(normalized)) {
    return { ok: false, error: 'invalid_username' };
  }

  const flightKey = `${service}:${normalized.toLowerCase()}:${dedupeSuffix}:${options.forceRefresh ? 'force' : 'auto'}`;
  const existingFlight = inFlightRequests.get(flightKey);
  if (existingFlight) {
    return existingFlight as Promise<StatsResult<T>>;
  }

  const now = options.now ?? (() => Date.now());
  const cKey = cacheStorageKey(service, normalized);
  const bKey = backoffStorageKey(service, normalized);

  const promise = (async (): Promise<StatsResult<T>> => {
    try {
      const initialNowMs = now();
      const cached = await storageGet<CachedStatsEntry<T>>(cKey);
      if (!options.forceRefresh && cached?.data && typeof cached.fetchedAt === 'number') {
        if (initialNowMs - cached.fetchedAt < STATS_CACHE_TTL_MS) {
          return { ok: true, data: cached.data, cached: true };
        }
      }

      const backoff = await storageGet<BackoffEntry>(bKey);
      if (backoff && typeof backoff.nextAllowedAt === 'number' && initialNowMs < backoff.nextAllowedAt) {
        if (backoff.lastError !== 'not_found' && cached?.data) {
          return { ok: true, data: cached.data, cached: true, stale: true };
        }
        return { ok: false, error: backoff.lastError || 'rate_limited' };
      }

      const currentNow = now();
      const { result, retryAfterHeader } = await performNetworkFetch(normalized, currentNow);
      if (result.ok) {
        await storageSet(cKey, { data: result.data, fetchedAt: currentNow } satisfies CachedStatsEntry<T>);
        await storageRemove(bKey);
        return result;
      }

      if (result.error === 'not_found') {
        await storageRemove(cKey);
        await storageSet(bKey, {
          nextAllowedAt: currentNow + STATS_FAILURE_BACKOFF_MS,
          failures: (backoff?.failures ?? 0) + 1,
          lastError: 'not_found',
        } satisfies BackoffEntry);
        return result;
      }

      const prevFailures = backoff?.failures ?? 0;
      const delayMs = computeBackoffDurationMs(result.error, prevFailures, retryAfterHeader);
      await storageSet(bKey, {
        nextAllowedAt: currentNow + delayMs,
        failures: prevFailures + 1,
        lastError: result.error,
      } satisfies BackoffEntry);

      if (cached?.data) {
        return { ok: true, data: cached.data, cached: true, stale: true };
      }
      return result;
    } catch {
      const currentNow = now();
      const backoff = await storageGet<BackoffEntry>(bKey);
      const cached = await storageGet<CachedStatsEntry<T>>(cKey);
      const prevFailures = backoff?.failures ?? 0;
      const delayMs = computeBackoffDurationMs('network', prevFailures);
      await storageSet(bKey, {
        nextAllowedAt: currentNow + delayMs,
        failures: prevFailures + 1,
        lastError: 'network',
      } satisfies BackoffEntry);

      if (cached?.data) {
        return { ok: true, data: cached.data, cached: true, stale: true };
      }
      return { ok: false, error: 'network' };
    } finally {
      inFlightRequests.delete(flightKey);
    }
  })();

  inFlightRequests.set(flightKey, promise);
  return promise;
}

export async function fetchLeetCode(
  username: unknown,
  options: FetchLeetCodeOptions = {},
): Promise<StatsResult<LeetCodeStatsData>> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { ok: false, error: 'network' };
  }

  return runWithCacheAndBackoff<LeetCodeStatsData>(
    'leetcode',
    username,
    'public',
    options,
    async (normalized, nowMs) => {
      try {
        const res = await fetchWithTimeout(
          'https://leetcode.com/graphql',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              query: LEETCODE_GRAPHQL_QUERY,
              variables: { username: normalized },
            }),
          },
          fetchImpl,
        );

        if (!res.ok) {
          const error = mapHttpStatusToError(res.status);
          debugLog(`LeetCode request returned status ${res.status}`);
          return {
            result: { ok: false, error },
            retryAfterHeader: res.headers?.get?.('retry-after'),
          };
        }

        let json: unknown;
        try {
          json = await res.json();
        } catch {
          return { result: { ok: false, error: 'bad_shape' } };
        }

        return { result: parseLeetCodeGraphQLResponse(normalized, json, nowMs) };
      } catch {
        debugLog('LeetCode request failed due to network or timeout');
        return { result: { ok: false, error: 'network' } };
      }
    },
  );
}

export async function fetchGitHub(
  username: unknown,
  options: FetchGitHubOptions = {},
): Promise<StatsResult<GitHubStatsData>> {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { ok: false, error: 'network' };
  }

  const trimmedToken = typeof options.token === 'string' && options.token.trim().length > 0
    ? options.token.trim()
    : undefined;

  return runWithCacheAndBackoff<GitHubStatsData>(
    'github',
    username,
    trimmedToken ? 'auth' : 'anon',
    options,
    async (normalized, nowMs) => {
      if (trimmedToken) {
        try {
          const gqlRes = await fetchWithTimeout(
            'https://api.github.com/graphql',
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                Authorization: `Bearer ${trimmedToken}`,
              },
              body: JSON.stringify({
                query: GITHUB_GRAPHQL_QUERY,
                variables: { login: normalized },
              }),
            },
            fetchImpl,
          );

          if (!gqlRes.ok) {
            const error = mapHttpStatusToError(gqlRes.status);
            debugLog(`GitHub GraphQL returned status ${gqlRes.status}`);
            return {
              result: { ok: false, error },
              retryAfterHeader: gqlRes.headers?.get?.('retry-after'),
            };
          }

          let json: unknown;
          try {
            json = await gqlRes.json();
          } catch {
            return { result: { ok: false, error: 'bad_shape' } };
          }
          return { result: parseGitHubGraphQLResponse(normalized, json, nowMs) };
        } catch {
          debugLog('GitHub GraphQL request failed due to network or timeout');
          return { result: { ok: false, error: 'network' } };
        }
      }

      try {
        const res = await fetchWithTimeout(
          `https://api.github.com/users/${encodeURIComponent(normalized)}/events/public?per_page=100`,
          {
            method: 'GET',
            headers: {
              Accept: 'application/vnd.github+json',
            },
          },
          fetchImpl,
        );

        if (!res.ok) {
          const error = mapHttpStatusToError(res.status);
          debugLog(`GitHub REST returned status ${res.status}`);
          return {
            result: { ok: false, error },
            retryAfterHeader: res.headers?.get?.('retry-after'),
          };
        }

        let json: unknown;
        try {
          json = await res.json();
        } catch {
          return { result: { ok: false, error: 'bad_shape' } };
        }

        const days = parseGitHubRestEvents(json);
        if (!days) {
          return { result: { ok: false, error: 'bad_shape' } };
        }

        const streaks = calculateContributionStreaks(days);
        return {
          result: {
            ok: true,
            data: {
              username: normalized,
              currentStreak: streaks.currentStreak,
              longestStreak: streaks.longestStreak,
              totalContributions: streaks.totalContributions,
              fetchedAt: nowMs,
            },
          },
        };
      } catch {
        debugLog('GitHub REST request failed due to network or timeout');
        return { result: { ok: false, error: 'network' } };
      }
    },
  );
}

export function __resetStatsInFlightForTests(): void {
  inFlightRequests.clear();
}
