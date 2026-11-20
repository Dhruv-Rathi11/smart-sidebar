import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { MetricsPayloadSchema } from '@slimbar/shared';
import type { Env } from '../index';

export const metricsRoute = new Hono<Env>();

/**
 * POST /v1/metrics
 * Anonymous, aggregate-only telemetry endpoint.
 *
 * Privacy Guarantees:
 * 1. IP is stripped at the edge (no IP logging, no IP storage).
 * 2. No user ID, machine ID, session ID, or cookie is accepted or stored.
 * 3. No visited website URLs or page content are accepted or stored.
 * 4. Only batched counter deltas per UTC day bucket are stored.
 */
metricsRoute.post(
  '/',
  zValidator('json', MetricsPayloadSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Invalid metrics payload', details: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const data = c.req.valid('json');
    const db = c.env.DB;

    try {
      const statements: D1PreparedStatement[] = [];

      // 1. Record bar_expands aggregate
      if (data.bar_expands > 0) {
        statements.push(
          db
            .prepare(
              `INSERT INTO daily_metrics (day_bucket, version, metric_name, count)
               VALUES (?, ?, 'bar_expands', ?)
               ON CONFLICT(day_bucket, version, metric_name)
               DO UPDATE SET count = count + excluded.count`
            )
            .bind(data.dayBucket, data.version, data.bar_expands)
        );
      }

      // 2. Record widget usage aggregates
      if (data.widget_usage && typeof data.widget_usage === 'object') {
        for (const [widgetId, count] of Object.entries(data.widget_usage)) {
          if (typeof count === 'number' && count > 0) {
            const cleanWidgetName = widgetId.slice(0, 50);
            statements.push(
              db
                .prepare(
                  `INSERT INTO daily_metrics (day_bucket, version, metric_name, count)
                   VALUES (?, ?, ?, ?)
                   ON CONFLICT(day_bucket, version, metric_name)
                   DO UPDATE SET count = count + excluded.count`
                )
                .bind(data.dayBucket, data.version, `widget:${cleanWidgetName}`, count)
            );
          }
        }
      }

      if (statements.length > 0) {
        await db.batch(statements);
      }

      return c.json({ ok: true });
    } catch (err: any) {
      console.error('[Metrics Error]', err);
      return c.json({ error: 'Failed to record metrics' }, 500);
    }
  }
);

