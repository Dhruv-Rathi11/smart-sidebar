export interface LeetCodeProviderResult {
  solved: number;
  streak?: number;
  easy?: number;
  medium?: number;
  hard?: number;
}

/**
 * Isolated interface for experimental external LeetCode stats fetchers.
 * Note: LeetCode does not provide an official public REST API. Unofficial endpoints
 * are subject to rate-limiting and Cloudflare bot protection.
 */
export interface LeetCodeProvider {
  name: string;
  isExperimental: boolean;
  getStats(username: string): Promise<LeetCodeProviderResult>;
}

