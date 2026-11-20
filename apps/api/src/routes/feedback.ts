import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { FeedbackPayloadSchema } from '@slimbar/shared';
import type { Env } from '../index';

export const feedbackRoute = new Hono<Env>();

/**
 * POST /v1/feedback
 * Privacy-respecting feedback submission.
 *
 * Privacy Guarantees:
 * 1. IP is stripped at the edge.
 * 2. Zero page data or visited URLs collected.
 * 3. Email is strictly optional.
 */
feedbackRoute.post(
  '/',
  zValidator('json', FeedbackPayloadSchema, (result, c) => {
    if (!result.success) {
      return c.json({ error: 'Invalid feedback payload', details: result.error.flatten() }, 400);
    }
  }),
  async (c) => {
    const data = c.req.valid('json');
    const db = c.env.DB;

    try {
      const id = crypto.randomUUID();
      const now = Date.now();

      await db
        .prepare(
          `INSERT INTO feedback (id, what_worked, what_broke, most_used_widget, pricing_willingness, email, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          data.whatWorked || '',
          data.whatBroke || '',
          data.mostUsedWidget || '',
          data.pricingWillingness || '',
          data.email || null,
          now
        )
        .run();

      return c.json({ ok: true });
    } catch (err: any) {
      console.error('[Feedback Error]', err);
      return c.json({ error: 'Failed to record feedback' }, 500);
    }
  }
);

