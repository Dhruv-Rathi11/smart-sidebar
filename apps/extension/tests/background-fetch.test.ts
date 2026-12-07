/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { handleBackgroundHttpFetch } from '../src/entrypoints/background';
import { ChromeHttpPort } from '../src/platform';
import { mockBrowser } from './setup';

describe('Background HTTP Fetch Proxy (CORS Bypass & Allowlist)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('executes allowlisted GitHub and LeetCode requests in the background worker', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify([{ type: 'PushEvent' }]), {
          status: 200,
          statusText: 'OK',
          headers: {
            'content-type': 'application/json',
            'x-ratelimit-remaining': '59',
          },
        })
      )
    );

    try {
      const ghRes = await handleBackgroundHttpFetch({
        url: 'https://api.github.com/users/octocat/events/public?per_page=100',
        method: 'GET',
        headers: { Accept: 'application/vnd.github.v3+json' },
      });

      expect(ghRes.ok).toBe(true);
      expect(ghRes.status).toBe(200);
      expect(ghRes.headers?.['x-ratelimit-remaining']).toBe('59');
      expect(JSON.parse(ghRes.body || '[]')).toEqual([{ type: 'PushEvent' }]);

      const lcRes = await handleBackgroundHttpFetch({
        url: 'https://leetcode.com/graphql',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'query {}' }),
      });
      expect(lcRes.ok).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('blocks non-HTTPS or disallowed domains', async () => {
    const httpRes = await handleBackgroundHttpFetch({
      url: 'http://api.github.com/users/octocat',
    });
    expect(httpRes.ok).toBe(false);
    expect(httpRes.networkError).toBe(true);

    const evilRes = await handleBackgroundHttpFetch({
      url: 'https://evil.example.com/steal',
    });
    expect(evilRes.ok).toBe(false);
    expect(evilRes.message).toContain('disallowed host');
  });

  it('handles network errors cleanly in background fetch', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('DNS lookup failed'));

    try {
      const res = await handleBackgroundHttpFetch({
        url: 'https://api.github.com/users/octocat/events/public',
      });
      expect(res.ok).toBe(false);
      expect(res.networkError).toBe(true);
      expect(res.message).toContain('DNS lookup failed');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('routes ChromeHttpPort external API calls through background BG_HTTP_FETCH message', async () => {
    mockBrowser.runtime.sendMessage.mockImplementationOnce((msg: any, cb?: (res: any) => void) => {
      expect(msg.type).toBe('BG_HTTP_FETCH');
      expect(msg.url).toBe('https://api.github.com/users/octocat/events/public');
      cb?.({
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([{ id: '1' }]),
      });
    });

    const httpPort = new ChromeHttpPort();
    const res = await httpPort.fetch('https://api.github.com/users/octocat/events/public');
    expect(res.ok).toBe(true);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([{ id: '1' }]);
  });
});
