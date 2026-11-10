import { Hono } from 'hono';
import { LemonSqueezyWebhookSchema } from '@slimbar/shared';
import { hashLicenseKey, verifyLemonSqueezySignature } from '../lib/crypto';
import { sendEmail } from '../lib/resend';

export const webhooksRoute = new Hono<{ Bindings: any }>();

function generateLicenseKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const segment = () => {
    let s = '';
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 4; i++) {
      const b = bytes[i] ?? 0;
      s += chars[b % chars.length] ?? '';
    }
    return s;
  };
  return `SLIM-${segment()}-${segment()}-${segment()}`;
}

webhooksRoute.post('/lemonsqueezy', async (c) => {
  const signature = c.req.header('x-signature');
  const secret = c.env.LS_WEBHOOK_SECRET || '';

  if (!signature || !secret) {
    return c.json({ error: 'Missing webhook signature or server secret' }, 401);
  }

  const rawBody = await c.req.text();

  // 1. Verify HMAC signature in constant time
  const isValid = await verifyLemonSqueezySignature(rawBody, signature, secret);
  if (!isValid) {
    return c.json({ error: 'Invalid webhook signature' }, 401);
  }

  let jsonPayload: any;
  try {
    jsonPayload = JSON.parse(rawBody);
  } catch {
    return c.json({ error: 'Malformed JSON payload' }, 400);
  }

  const parsed = LemonSqueezyWebhookSchema.safeParse(jsonPayload);
  if (!parsed.success) {
    return c.json({ error: 'Invalid Lemon Squeezy webhook schema' }, 400);
  }

  const eventId = String(parsed.data.data.id || jsonPayload.meta?.event_id || crypto.randomUUID());
  const db = c.env.DB as D1Database;
  const now = Date.now();

  // 2. Idempotency Check via webhook_events table
  try {
    await db
      .prepare('INSERT INTO webhook_events (id, received_at) VALUES (?, ?)')
      .bind(eventId, now)
      .run();
  } catch (err: any) {
    if (err?.message?.includes('UNIQUE') || err?.message?.includes('PRIMARY')) {
      // Event was already processed
      return c.json({ message: 'Event already processed' }, 200);
    }
  }

  const eventName = parsed.data.meta.event_name;
  const attr = parsed.data.data.attributes;
  const email = attr.user_email?.toLowerCase();

  if (!email) {
    return c.json({ message: 'No customer email found in webhook' }, 200);
  }

  // 3. Process Events
  if (eventName === 'order_created') {
    const rawKey = generateLicenseKey();
    const keyHash = await hashLicenseKey(rawKey);
    const licenseId = crypto.randomUUID();

    // Determine plan type from product name or variant
    let plan: 'monthly' | 'yearly' | 'lifetime' = 'yearly';
    const prodName = (attr.first_order_item?.product_name || '').toLowerCase();
    if (prodName.includes('month')) plan = 'monthly';
    else if (prodName.includes('life')) plan = 'lifetime';

    const orderId = attr.order_id ? String(attr.order_id) : null;
    const subId = attr.subscription_id ? String(attr.subscription_id) : null;
    const expiresAt = plan === 'lifetime' ? null : now + (plan === 'monthly' ? 31 : 366) * 86400000;

    await db
      .prepare(
        `INSERT INTO licenses (id, key_hash, email, plan, status, ls_order_id, ls_subscription_id, expires_at, max_devices, created_at)
         VALUES (?, ?, ?, ?, 'active', ?, ?, ?, 3, ?)`
      )
      .bind(licenseId, keyHash, email, plan, orderId, subId, expiresAt, now)
      .run();

    // Email license key to customer
    const resendApiKey = c.env.RESEND_API_KEY;
    if (resendApiKey) {
      await sendEmail({
        apiKey: resendApiKey,
        to: email,
        subject: 'Your SlimBar Pro License Key ⚡',
        html: `
          <div style="font-family: sans-serif; line-height: 1.6; color: #0f172a;">
            <h2>Thank you for supporting SlimBar Pro! ⚡</h2>
            <p>Your license key is ready to activate on up to 3 browsers:</p>
            <div style="background: #f1f5f9; padding: 16px; border-radius: 8px; font-family: monospace; font-size: 18px; font-weight: bold; letter-spacing: 1px; color: #2563eb;">
              ${rawKey}
            </div>
            <p style="margin-top: 16px;">
              <strong>How to activate:</strong><br/>
              1. Open SlimBar in your browser.<br/>
              2. Click the Settings icon ⚙️.<br/>
              3. Go to the <strong>License</strong> tab, paste your key, and click <strong>Activate Key</strong>.
            </p>
          </div>
        `,
      });
    }
  } else if (eventName === 'subscription_cancelled' || eventName === 'subscription_expired') {
    const subId = attr.subscription_id ? String(attr.subscription_id) : null;
    if (subId) {
      await db
        .prepare('UPDATE licenses SET status = ? WHERE ls_subscription_id = ?')
        .bind(eventName === 'subscription_cancelled' ? 'cancelled' : 'expired', subId)
        .run();
    }
  }

  return c.json({ success: true, event: eventName });
});

