import { LeetCodeProvider, LeetCodeProviderResult } from './types';

export const LEETCODE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Experimental LeetCode Provider using public/unofficial endpoints.
 * Note: LeetCode does not host a documented public API. This provider is labelled
 * experimental, operates strictly read-only, and is designed to fail silently
 * back to manual counter mode if the endpoint is rate-limited or blocked by anti-bot checks.
 */
export class ExperimentalLeetCodeProvider implements LeetCodeProvider {
  name = 'Experimental Community API';
  isExperimental = true;

  async getStats(username: string): Promise<LeetCodeProviderResult> {
    const cleanUser = username.trim();
    if (!cleanUser) {
      throw new Error('Username required');
    }

    // Check online status before attempting fetch
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      throw new Error('Offline');
    }

    try {
      // Use unofficial community wrapper endpoint
      const res = await fetch(`https://leetcode-stats-api.herokuapp.com/${encodeURIComponent(cleanUser)}`, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP error ${res.status}`);
      }

      const data = await res.json();
      if (data.status === 'error' || typeof data.totalSolved !== 'number') {
        throw new Error(data.message || 'Unable to parse LeetCode statistics');
      }

      return {
        solved: data.totalSolved,
        easy: data.easySolved ?? 0,
        medium: data.mediumSolved ?? 0,
        hard: data.hardSolved ?? 0,
        streak: typeof data.streak === 'number' ? data.streak : undefined,
      };
    } catch (err) {
      // Fail silently back to manual counter as specified
      console.warn('[SlimBar] Experimental LeetCode fetch failed, falling back to manual mode:', err);
      throw err;
    }
  }
}

export const defaultLeetCodeProvider = new ExperimentalLeetCodeProvider();

