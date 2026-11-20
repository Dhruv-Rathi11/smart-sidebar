import { Hono } from 'hono';

export const healthRoute = new Hono();

healthRoute.get('/', (c) => {
  return c.json({
    ok: true,
    status: 'ok',
    service: 'slimbar-api',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
  });
});

