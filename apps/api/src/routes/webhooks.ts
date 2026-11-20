import { Hono } from 'hono';
import { LemonSqueezyWebhookSchema, resolvePlanFromVariant } from '@slimbar/shared';
import { generateLicenseKey, sha256Hex, verifyLemonSqueezySignature } from '../lib/crypto';
import { sendLicenseEmail } from '../lib/email';

export const webhooksRoute = new Hono<{ Bindings: any }>();

webhooksRoute.post('/lemonsqueezy', async (c) => {
  const signature = c.req.header('x-signature');
  const secret = c.env.LS_WEBHOOK_SECRET || '';

  if (!signature || !secret) {
    return c.json({ error: 'Missing webhook signature or server secret' }, 401);
  }

  // 1. Read raw body and verify HMAC-SHA256 in constant time
  const rawBody = await c.req.text();
  const isValid = await verifyLemonSqueezySignature(rawBody, signature, secret);
  if (!isValid) {
    return c.json({ error: 'Invalid webhook signature' }, 401);
  }

  // Parse JSON after signature validation
  let jsonPayload: unknown;
  try {
    jsonPayload = JSON.parse(rawBody);
  } catch {
    return c.json({ error: 'Malformed JSON payload' }, 400);
  }

  const parsed = LemonSqueezyWebhookSchema.safeParse(jsonPayload);
  if (!parsed.success) {
    return c.json({ error: 'Invalid Lemon Squeezy webhook schema', details: parsed.error.issues }, 400);
  }

  const eventName = parsed.data.meta.event_name;
  const data = parsed.data.data;
  const attr = data.attributes;
  const db = c.env.DB as D1Database;
  const now = Date.now();

  // 2. Idempotency Check using event ID (header, meta, or composite) in webhook_events
  const eventId =
    c.req.header('x-event-id') ||
    parsed.data.meta.event_id ||
    `${eventName}:${data.id}`;

  try {
    await db
      .prepare('INSERT INTO webhook_events (id, received_at) VALUES (?, ?)')
      .bind(eventId, now)
      .run();
  } catch (err: any) {
    if (err?.message?.includes('UNIQUE') || err?.message?.includes('PRIMARY')) {
      // Event already processed, return 200 without reprocessing
      return c.json({ ok: true, message: 'Event already processed' }, 200);
    }
    console.error('[Webhook Event Idempotency Error]', err);
    return c.json({ error: 'Database idempotency check failed' }, 500);
  }

  const email = attr.user_email?.toLowerCase().trim();
  const orderId = attr.order_id
    ? String(attr.order_id)
    : data.type === 'orders'
    ? String(data.id)
    : null;
  const subId = attr.subscription_id
    ? String(attr.subscription_id)
    : data.type === 'subscriptions'
    ? String(data.id)
    : null;

  // 3. Process Events
  if (eventName === 'order_created') {
    if (!email) {
      return c.json({ ok: true, message: 'Order created without user email' }, 200);
    }

    const variantId = attr.first_order_item?.variant_id ?? attr.variant_id;
    const prodName = attr.first_order_item?.product_name ?? attr.product_name;
    const plan = resolvePlanFromVariant(variantId, prodName);

    // Calculate expiration: lifetime = null; otherwise renews_at, ends_at, or standard duration
    let expiresAt: number | null = null;
    if (plan !== 'lifetime') {
      const renewsOrEnds = attr.renews_at || attr.ends_at;
      expiresAt = renewsOrEnds
        ? new Date(renewsOrEnds).getTime()
        : now + (plan === 'monthly' ? 31 : 366) * 86400000;
    }

    // Generate license key: store ONLY key_hash, never the plain key
    const plainKey = generateLicenseKey();
    const keyHash = await sha256Hex(plainKey);
    const licenseId = crypto.randomUUID();

    await db
      .prepare(
        `INSERT INTO licenses (id, key_hash, email, plan, status, ls_order_id, ls_subscription_id, expires_at, max_devices, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 3, ?)`
      )
      .bind(licenseId, keyHash, email, plan, 'active', orderId, subId, expiresAt, now)
      .run();

    // Send email once with the plaintext key in background via waitUntil
    if (c.env.RESEND_API_KEY) {
      const emailPromise = sendLicenseEmail({
        apiKey: c.env.RESEND_API_KEY,
        to: email,
        licenseKey: plainKey,
      });

      try {
        c.executionCtx.waitUntil(emailPromise);
      } catch {
        await emailPromise.catch((e) => console.error('[Resend Background Error]', e));
      }
    }
  } else if (eventName === 'subscription_created' || eventName === 'subscription_updated') {
    const variantId = attr.variant_id ?? attr.first_order_item?.variant_id;
    const prodName = attr.product_name ?? attr.first_order_item?.product_name;
    const plan = resolvePlanFromVariant(variantId, prodName);

    // Map Lemon Squeezy subscription status
    const lsStatus = (attr.status || '').toLowerCase();
    let status: 'active' | 'cancelled' | 'expired' = 'active';
    if (lsStatus === 'cancelled') {
      status = 'cancelled';
    } else if (lsStatus === 'expired' || lsStatus === 'past_due' || lsStatus === 'unpaid') {
      status = 'expired';
    } else {
      status = 'active';
    }

    const renewsOrEnds = attr.renews_at || attr.ends_at;
    const expiresAt = renewsOrEnds
      ? new Date(renewsOrEnds).getTime()
      : now + (plan === 'monthly' ? 31 : 366) * 86400000;

    // Check if license exists for this subscription or order
    const existing = await db
      .prepare(
        `SELECT id FROM licenses
         WHERE (ls_subscription_id IS NOT NULL AND ls_subscription_id = ?)
            OR (ls_order_id IS NOT NULL AND ls_order_id = ?)`
      )
      .bind(subId, orderId)
      .first<any>();

    if (existing) {
      await db
        .prepare(
          `UPDATE licenses
           SET plan = ?, status = ?, expires_at = ?,
               ls_subscription_id = COALESCE(?, ls_subscription_id),
               ls_order_id = COALESCE(?, ls_order_id)
           WHERE id = ?`
        )
        .bind(plan, status, expiresAt, subId, orderId, existing.id)
        .run();
    } else if (email) {
      // First-time subscription event without prior order_created
      const plainKey = generateLicenseKey();
      const keyHash = await sha256Hex(plainKey);
      const licenseId = crypto.randomUUID();

      await db
        .prepare(
          `INSERT INTO licenses (id, key_hash, email, plan, status, ls_order_id, ls_subscription_id, expires_at, max_devices, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 3, ?)`
        )
        .bind(licenseId, keyHash, email, plan, status, orderId, subId, expiresAt, now)
        .run();

      if (c.env.RESEND_API_KEY) {
        const emailPromise = sendLicenseEmail({
          apiKey: c.env.RESEND_API_KEY,
          to: email,
          licenseKey: plainKey,
        });

        try {
          c.executionCtx.waitUntil(emailPromise);
        } catch {
          await emailPromise.catch((e) => console.error('[Resend Background Error]', e));
        }
      }
    }
  } else if (eventName === 'subscription_cancelled') {
    // Subscription cancelled: status 'cancelled', but still valid until ends_at
    const endsAt = attr.ends_at
      ? new Date(attr.ends_at).getTime()
      : attr.renews_at
      ? new Date(attr.renews_at).getTime()
      : null;

    if (endsAt) {
      await db
        .prepare(
          `UPDATE licenses
           SET status = 'cancelled', expires_at = ?
           WHERE (ls_subscription_id IS NOT NULL AND ls_subscription_id = ?)
              OR (ls_order_id IS NOT NULL AND ls_order_id = ?)`
        )
        .bind(endsAt, subId, orderId)
        .run();
    } else {
      await db
        .prepare(
          `UPDATE licenses
           SET status = 'cancelled'
           WHERE (ls_subscription_id IS NOT NULL AND ls_subscription_id = ?)
              OR (ls_order_id IS NOT NULL AND ls_order_id = ?)`
        )
        .bind(subId, orderId)
        .run();
    }
  } else if (eventName === 'subscription_expired') {
    // Subscription expired
    await db
      .prepare(
        `UPDATE licenses
         SET status = 'expired'
         WHERE (ls_subscription_id IS NOT NULL AND ls_subscription_id = ?)
            OR (ls_order_id IS NOT NULL AND ls_order_id = ?)`
      )
      .bind(subId, orderId)
      .run();
  } else if (eventName === 'order_refunded') {
    // Order refunded: status 'refunded' (revokes license)
    await db
      .prepare(
        `UPDATE licenses
         SET status = 'refunded'
         WHERE (ls_order_id IS NOT NULL AND ls_order_id = ?)
            OR (ls_subscription_id IS NOT NULL AND ls_subscription_id = ?)`
      )
      .bind(orderId, subId)
      .run();
  }

  return c.json({ ok: true, event: eventName }, 200);
});
