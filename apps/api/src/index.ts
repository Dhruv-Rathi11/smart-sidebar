import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { waitlistRoute } from './routes/waitlist';
import { webhooksRoute } from './routes/webhooks';
import { licenseRoute } from './routes/license';
import { syncRoute } from './routes/sync';
import { healthRoute } from './routes/health';

const app = new Hono<{ Bindings: any }>();

// Security & CORS
app.use(
  '*',
  cors({
    origin: (origin) => {
      // Allow Chrome extension origins and website domain
      if (!origin) return '*';
      if (origin.startsWith('chrome-extension://')) return origin;
      if (origin.includes('slimbar.dev')) return origin;
      if (origin.includes('localhost')) return origin;
      return null;
    },
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-Signature'],
  })
);

// Mount API v1 Routes
app.route('/v1/waitlist', waitlistRoute);
app.route('/v1/webhooks', webhooksRoute);
app.route('/v1/license', licenseRoute);
app.route('/v1/sync', syncRoute);
app.route('/v1/health', healthRoute);

// Global Error Handler
app.onError((err, c) => {
  console.error('[API Error]', err);
  return c.json(
    {
      error: 'Internal Server Error',
      message: err.message,
    },
    500
  );
});

export default app;

