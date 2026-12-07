import { getActiveHttpPort } from '../http';
import { LeetCodeProvider, LeetCodeProviderResult } from './types';

export const LEETCODE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

const LEETCODE_GRAPHQL_QUERY =
  'query getUserProfile($username: String!) { matchedUser(username: $username) { username submitStatsGlobal { acSubmissionNum { difficulty count } } userCalendar { streak } } }';

/**
 * Experimental LeetCode Provider using LeetCode's public GraphQL endpoint via background service worker.
 * Designed to fail gracefully back to manual counter mode with clear error messages if the endpoint
 * is offline, rate-limited, returns invalid JSON, or the username does not exist.
 */
export class ExperimentalLeetCodeProvider implements LeetCodeProvider {
  name = 'LeetCode Public GraphQL';
  isExperimental = true;

  async getStats(username: string): Promise<LeetCodeProviderResult> {
    const cleanUser = username.trim();
    if (!cleanUser) {
      throw new Error('Please enter a LeetCode username.');
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Offline — using manual counter.');
    }

    let res: Response;
    try {
      res = await getActiveHttpPort().fetch('https://leetcode.com/graphql', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          query: LEETCODE_GRAPHQL_QUERY,
          variables: { username: cleanUser },
        }),
      });
    } catch (err) {
      console.warn('[SlimBar] Experimental LeetCode fetch failed, falling back to manual mode:', err);
      throw new Error('Network error reaching LeetCode. Using manual mode.');
    }

    if (res.status === 429 || res.status === 403) {
      throw new Error('LeetCode API rate limited. Using manual counter.');
    }

    if (!res.ok) {
      throw new Error(`LeetCode returned HTTP ${res.status}. Using manual counter.`);
    }

    let payload: any;
    try {
      payload = await res.json();
    } catch {
      throw new Error('Unexpected response format from LeetCode.');
    }

    if (!payload || typeof payload !== 'object' || !('data' in payload)) {
      throw new Error('Unexpected response format from LeetCode.');
    }

    const matchedUser = payload.data?.matchedUser;
    if (matchedUser === null) {
      throw new Error(`LeetCode user "${cleanUser}" not found.`);
    }

    const acList = matchedUser?.submitStatsGlobal?.acSubmissionNum;
    if (!Array.isArray(acList)) {
      throw new Error('Unexpected LeetCode statistics shape.');
    }

    let allSolved: number | null = null;
    let easy = 0;
    let medium = 0;
    let hard = 0;

    for (const item of acList) {
      if (!item || typeof item.count !== 'number') continue;
      if (item.difficulty === 'All') allSolved = item.count;
      else if (item.difficulty === 'Easy') easy = item.count;
      else if (item.difficulty === 'Medium') medium = item.count;
      else if (item.difficulty === 'Hard') hard = item.count;
    }

    if (allSolved === null) {
      throw new Error('Unexpected LeetCode statistics shape.');
    }

    const streak =
      typeof matchedUser?.userCalendar?.streak === 'number'
        ? matchedUser.userCalendar.streak
        : undefined;

    return {
      solved: allSolved,
      easy,
      medium,
      hard,
      streak,
    };
  }
}

export const defaultLeetCodeProvider = new ExperimentalLeetCodeProvider();
