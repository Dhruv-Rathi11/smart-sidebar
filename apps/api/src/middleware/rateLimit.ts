import { Context, Next } from 'hono';

export function rateLimit(limit: number, windowSeconds: number) {
  return async (c: Context, next: Next) => {
    const kv = (c.env as any).RATE_LIMIT_KV as KVNamespace;
    if (!kv) {
      // If KV not bound (e.g. testing), proceed
      return await next();
    }

    const ip = c.req.header('cf-connecting-ip') || 'unknown-ip';
    const key = `ratelimit:${c.req.path}:${ip}`;

    const currentCountStr = await kv.get(key);
    const count = currentCountStr ? parseInt(currentCountStr, 10) : 0;

    if (count >= limit) {
      return c.json(
        { success: false, error: 'Too many requests. Please slow down.' },
        429
      );
    }

    await kv.put(key, (count + 1).toString(), {
      expirationTtl: windowSeconds,
    });

    await next();
  };
}

