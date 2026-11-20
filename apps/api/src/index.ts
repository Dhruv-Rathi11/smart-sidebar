import { Hono } from 'hono';
import { waitlistRoute } from './routes/waitlist';
import { webhooksRoute } from './routes/webhooks';
import { licenseRoute } from './routes/license';
import { syncRoute } from './routes/sync';
import { metricsRoute } from './routes/metrics';
import { feedbackRoute } from './routes/feedback';
import { kvRateLimiter } from './middleware/rateLimit';

export type Env = {
  Bindings: {
    DB: D1Database;
    RL: KVNamespace;
    LS_WEBHOOK_SECRET: string;
    RESEND_API_KEY: string;
    JWT_PRIVATE_KEY: string;
    TURNSTILE_SECRET: string;
    ALLOWED_ORIGINS: string;
    PUBLIC_WEB_URL: string;
    EXTENSION_ID?: string;
  };
};

const app = new Hono<Env>();

/**
 * Determine whether a given request origin is authorized.
 * Only allows origins listed in ALLOWED_ORIGINS plus chrome-extension://<EXTENSION_ID>.
 */
export function isAllowedOrigin(origin: string | undefined, env: Env['Bindings']): boolean {
  if (!origin) return false;
  const rawAllowed = env?.ALLOWED_ORIGINS || '';
  const allowedList = rawAllowed
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const lowerOrigin = origin.trim().toLowerCase();

  // Check explicit ALLOWED_ORIGINS
  if (allowedList.includes(lowerOrigin)) {
    return true;
  }

  // Check chrome-extension://<EXTENSION_ID>
  if (env?.EXTENSION_ID) {
    const extOrigin = `chrome-extension://${env.EXTENSION_ID.trim().toLowerCase()}`;
    if (lowerOrigin === extOrigin) {
      return true;
    }
  }

  return false;
}

// 1. CORS Middleware (allows only ALLOWED_ORIGINS and chrome-extension://<EXTENSION_ID>; rejects unknown)
app.use('*', async (c, next) => {
  const origin = c.req.header('Origin');

  // If no Origin header (same-origin, curl, server-to-server), proceed normally
  if (!origin) {
    return await next();
  }

  // Reject unauthorized origins with 403 Forbidden
  if (!isAllowedOrigin(origin, c.env)) {
    return c.json({ error: 'Origin not allowed' }, 403);
  }

  // Handle preflight OPTIONS
  if (c.req.method.toUpperCase() === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Signature',
        'Access-Control-Max-Age': '86400',
        'Vary': 'Origin',
      },
    });
  }

  await next();

  c.res.headers.set('Access-Control-Allow-Origin', origin);
  c.res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  c.res.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Signature');
  c.res.headers.set('Vary', 'Origin');
});

// 2. Security Headers Middleware
app.use('*', async (c, next) => {
  await next();
  c.res.headers.set('X-Content-Type-Options', 'nosniff');
  c.res.headers.set('X-Frame-Options', 'DENY');
  c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.res.headers.set('Permissions-Policy', 'interest-cohort=()');
  c.res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
});

// 3. Request Body Size Limit Middleware (sync: 512KB, others: 16KB; returns 413 on excess)
app.use('*', async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (['POST', 'PUT', 'PATCH'].includes(method)) {
    const isSync = c.req.path.startsWith('/v1/sync');
    const maxBytes = isSync ? 512 * 1024 : 16 * 1024;

    // Check Content-Length header if present
    const cl = c.req.header('content-length');
    if (cl) {
      const length = parseInt(cl, 10);
      if (!Number.isNaN(length) && length > maxBytes) {
        return c.json({ error: 'Payload Too Large' }, 413);
      }
    }

    // Inspect actual body byteLength if body stream is present
    try {
      const cloned = c.req.raw.clone();
      const buf = await cloned.arrayBuffer();
      if (buf.byteLength > maxBytes) {
        return c.json({ error: 'Payload Too Large' }, 413);
      }
    } catch {
      // Body not readable or already consumed, continue
    }
  }

  return await next();
});

// 4. KV Rate Limiter Middleware
app.use('*', kvRateLimiter);

// Direct Health Checks
app.get('/health', (c) => c.json({ ok: true }));
app.get('/v1/health', (c) => c.json({ ok: true }));

// Mount API v1 Routes
app.route('/v1/waitlist', waitlistRoute);
app.route('/v1/webhooks', webhooksRoute); // Handles /v1/webhooks/lemonsqueezy
app.route('/v1/license', licenseRoute);
app.route('/v1/sync', syncRoute);
app.route('/v1/metrics', metricsRoute);
app.route('/v1/feedback', feedbackRoute);

// 5. Global Error Handler (never leaks stack traces)
export function errorHandler(err: Error | any, c: any) {
  console.error('[API Error]', err);
  const status = 'status' in err && typeof err.status === 'number' ? err.status : 500;
  return c.json(
    {
      error: status === 500 ? 'Internal Server Error' : err.message || 'Error',
    },
    status as any
  );
}

app.onError(errorHandler);

export default app;
