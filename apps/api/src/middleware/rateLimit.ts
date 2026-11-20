import { Context, Next } from 'hono';

export interface RouteLimitInfo {
  limit: number;
  routeKey: string;
}

export function getRouteLimits(path: string): RouteLimitInfo {
  const normalized = path.toLowerCase();
  if (normalized.startsWith('/v1/waitlist')) {
    return { limit: 5, routeKey: 'waitlist' };
  }
  if (normalized.startsWith('/v1/license')) {
    return { limit: 20, routeKey: 'license' };
  }
  return { limit: 60, routeKey: 'default' };
}

/**
 * KV-backed rate limiter using a 60-second fixed window.
 * Key format: rl:<ip>+<routeKey>:<windowIndex>
 * 20 req/min for license routes, 5/min for waitlist, 60/min default.
 */
export async function kvRateLimiter(c: Context, next: Next) {
  const kv = (c.env as any)?.RL;
  if (!kv) {
    // Degrade gracefully if KV is not bound (e.g., local tests or preview)
    return await next();
  }

  const { limit, routeKey } = getRouteLimits(c.req.path);
  const ip =
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1';

  const windowIndex = Math.floor(Date.now() / 60000);
  const key = `rl:${ip}+${routeKey}:${windowIndex}`;

  try {
    const currentVal = await kv.get(key);
    const count = currentVal ? parseInt(currentVal, 10) : 0;

    if (count >= limit) {
      c.header('Retry-After', '60');
      return c.json({ error: 'Too many requests' }, 429);
    }

    // Expiration TTL in seconds (120s covers window boundary safely)
    await kv.put(key, (count + 1).toString(), {
      expirationTtl: 120,
    });
  } catch (err) {
    console.warn('[RateLimit] KV operation failed, continuing without limit:', err);
  }

  return await next();
}

/**
 * Route-specific rate limiter factory (backward-compatible)
 */
export function rateLimit(limit: number, windowSeconds: number = 60) {
  return async (c: Context, next: Next) => {
    const kv = (c.env as any)?.RL;
    if (!kv) {
      return await next();
    }

    try {
      const ip =
        c.req.header('cf-connecting-ip') ||
        c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
        '127.0.0.1';
      const windowIndex = Math.floor(Date.now() / (windowSeconds * 1000));
      const key = `rl:${ip}+${c.req.path}:${windowIndex}`;

      const currentCountStr = await kv.get(key);
      const count = currentCountStr ? parseInt(currentCountStr, 10) : 0;

      if (count >= limit) {
        c.header('Retry-After', windowSeconds.toString());
        return c.json({ error: 'Too many requests' }, 429);
      }

      await kv.put(key, (count + 1).toString(), {
        expirationTtl: windowSeconds * 2,
      });
    } catch (err) {
      console.warn('[RateLimit] KV unavailable or failed:', err);
    }

    return await next();
  };
}
