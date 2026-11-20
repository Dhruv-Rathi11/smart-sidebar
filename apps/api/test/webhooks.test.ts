import { describe, it, expect, vi, beforeEach } from 'vitest';
import app from '../src/index';
import { computeHmacSha256Hex } from '../src/lib/crypto';
import { buildLicenseEmailHtml } from '../src/lib/email';

// Helper to create an in-memory mock D1 database matching 0001_init.sql schema
function createMockD1() {
  const tables = {
    licenses: [] as Array<{
      id: string;
      key_hash: string;
      email: string;
      plan: string;
      status: string;
      ls_order_id: string | null;
      ls_subscription_id: string | null;
      expires_at: number | null;
      max_devices: number;
      created_at: number;
    }>,
    webhook_events: [] as Array<{
      id: string;
      received_at: number;
    }>,
  };

  return {
    tables,
    prepare(sql: string) {
      let params: any[] = [];
      return {
        bind(...args: any[]) {
          params = args;
          return this;
        },
        async run() {
          const s = sql.trim().toLowerCase();

          // 1. INSERT INTO webhook_events
          if (s.startsWith('insert into webhook_events')) {
            const [id, received_at] = params;
            if (tables.webhook_events.some((e) => e.id === id)) {
              throw new Error('UNIQUE constraint failed: webhook_events.id');
            }
            tables.webhook_events.push({ id, received_at });
            return { success: true, meta: { changes: 1 } };
          }

          // 2. INSERT INTO licenses
          if (s.startsWith('insert into licenses')) {
            const [id, key_hash, email, plan, status, ls_order_id, ls_subscription_id, expires_at, created_at] = params;
            if (tables.licenses.some((l) => l.key_hash === key_hash)) {
              throw new Error('UNIQUE constraint failed: licenses.key_hash');
            }
            tables.licenses.push({
              id,
              key_hash,
              email,
              plan,
              status,
              ls_order_id: ls_order_id || null,
              ls_subscription_id: ls_subscription_id || null,
              expires_at: expires_at != null ? expires_at : null,
              max_devices: 3,
              created_at,
            });
            return { success: true, meta: { changes: 1 } };
          }

          // 3. UPDATE licenses (subscription_created / subscription_updated)
          if (s.includes('update licenses') && s.includes('set plan =')) {
            const [plan, status, expires_at, subId, orderId, licId] = params;
            const item = tables.licenses.find((l) => l.id === licId);
            if (item) {
              item.plan = plan;
              item.status = status;
              item.expires_at = expires_at;
              if (subId) item.ls_subscription_id = subId;
              if (orderId) item.ls_order_id = orderId;
            }
            return { success: true, meta: { changes: 1 } };
          }

          // 4. UPDATE licenses (subscription_cancelled with expires_at)
          if (s.includes("set status = 'cancelled', expires_at = ?")) {
            const [endsAt, subId, orderId] = params;
            const item = tables.licenses.find(
              (l) => (subId && l.ls_subscription_id === subId) || (orderId && l.ls_order_id === orderId)
            );
            if (item) {
              item.status = 'cancelled';
              item.expires_at = endsAt;
            }
            return { success: true, meta: { changes: 1 } };
          }

          // 5. UPDATE licenses (subscription_cancelled without expires_at)
          if (s.includes("set status = 'cancelled'")) {
            const [subId, orderId] = params;
            const item = tables.licenses.find(
              (l) => (subId && l.ls_subscription_id === subId) || (orderId && l.ls_order_id === orderId)
            );
            if (item) {
              item.status = 'cancelled';
            }
            return { success: true, meta: { changes: 1 } };
          }

          // 6. UPDATE licenses (subscription_expired)
          if (s.includes("set status = 'expired'")) {
            const [subId, orderId] = params;
            const item = tables.licenses.find(
              (l) => (subId && l.ls_subscription_id === subId) || (orderId && l.ls_order_id === orderId)
            );
            if (item) {
              item.status = 'expired';
            }
            return { success: true, meta: { changes: 1 } };
          }

          // 7. UPDATE licenses (order_refunded)
          if (s.includes("set status = 'refunded'")) {
            const [orderId, subId] = params;
            const item = tables.licenses.find(
              (l) => (orderId && l.ls_order_id === orderId) || (subId && l.ls_subscription_id === subId)
            );
            if (item) {
              item.status = 'refunded';
            }
            return { success: true, meta: { changes: 1 } };
          }

          return { success: true, meta: { changes: 0 } };
        },
        async first<T = any>() {
          const s = sql.trim().toLowerCase();
          if (s.startsWith('select id from licenses')) {
            const [subId, orderId] = params;
            const item = tables.licenses.find(
              (l) => (subId && l.ls_subscription_id === subId) || (orderId && l.ls_order_id === orderId)
            );
            return (item ? { id: item.id } : null) as T;
          }
          if (s.startsWith('select * from licenses')) {
            return (tables.licenses[0] || null) as T;
          }
          return null as T;
        },
        async all<T = any>() {
          return { results: tables.licenses as unknown as T[], success: true };
        },
      };
    },
  };
}

describe('Lemon Squeezy Webhooks (/v1/webhooks/lemonsqueezy)', () => {
  const SECRET = 'test_webhook_secret_key_12345';
  let mockDb: ReturnType<typeof createMockD1>;
  let env: any;

  beforeEach(() => {
    mockDb = createMockD1();
    env = {
      DB: mockDb,
      LS_WEBHOOK_SECRET: SECRET,
      RESEND_API_KEY: 're_test_key_abc',
      ALLOWED_ORIGINS: 'http://localhost:4321',
      PUBLIC_WEB_URL: 'http://localhost:4321',
    };
    vi.restoreAllMocks();
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'email_test_123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as any;
  });

  async function postWebhook(payload: Record<string, any>, signature?: string, customEnv?: any) {
    const rawBody = JSON.stringify(payload);
    const sig = signature !== undefined ? signature : await computeHmacSha256Hex(rawBody, SECRET);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (sig) {
      headers['X-Signature'] = sig;
    }

    return await app.request(
      '/v1/webhooks/lemonsqueezy',
      {
        method: 'POST',
        headers,
        body: rawBody,
      },
      customEnv || env
    );
  }

  it('rejects requests missing X-Signature or secret with 401', async () => {
    const payload = { meta: { event_name: 'order_created' }, data: { id: '1', type: 'orders', attributes: {} } };

    // Missing signature header
    const resNoSig = await postWebhook(payload, '');
    expect(resNoSig.status).toBe(401);
    const body1 = (await resNoSig.json()) as any;
    expect(body1.error).toContain('Missing webhook signature');

    // Missing server secret
    const resNoSecret = await postWebhook(payload, 'valid_looking_hex', { ...env, LS_WEBHOOK_SECRET: '' });
    expect(resNoSecret.status).toBe(401);
  });

  it('rejects requests with invalid signatures with 401', async () => {
    const payload = { meta: { event_name: 'order_created' }, data: { id: '1', type: 'orders', attributes: {} } };
    const res = await postWebhook(payload, 'deadbeef1234567890abcdef1234567890abcdef1234567890abcdef1234567890ab');
    expect(res.status).toBe(401);
    const body = (await res.json()) as any;
    expect(body.error).toContain('Invalid webhook signature');
  });

  it('accepts valid signatures and processes order_created for Lifetime purchases', async () => {
    const emailMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'email_123' }), { status: 200 }));
    global.fetch = emailMock as any;

    const payload = {
      meta: {
        event_name: 'order_created',
        event_id: 'evt_order_1001',
      },
      data: {
        id: 'ord_1001',
        type: 'orders',
        attributes: {
          user_email: 'customer@example.com',
          order_id: 1001,
          first_order_item: {
            variant_id: 'variant_lifetime',
            product_name: 'SlimBar Pro Lifetime License',
          },
        },
      },
    };

    const res = await postWebhook(payload);
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json.ok).toBe(true);

    // Verify DB row
    expect(mockDb.tables.licenses).toHaveLength(1);
    const lic = mockDb.tables.licenses[0]!;
    expect(lic.email).toBe('customer@example.com');
    expect(lic.plan).toBe('lifetime');
    expect(lic.status).toBe('active');
    expect(lic.expires_at).toBeNull(); // Lifetime has no expiry
    expect(lic.ls_order_id).toBe('1001');
    expect(lic.key_hash).toHaveLength(64);

    // Verify email was sent via Resend
    expect(emailMock).toHaveBeenCalledTimes(1);
    const fetchArgs = emailMock.mock.calls[0]!;
    expect(fetchArgs[0]).toBe('https://api.resend.com/emails');
    const sentBody = JSON.parse(fetchArgs[1].body);
    expect(sentBody.to).toEqual(['customer@example.com']);
    expect(sentBody.subject).toBe('Your SlimBar Pro license key');
    expect(sentBody.html).toContain('SlimBar Pro');
    expect(sentBody.html).toContain('Activation Steps');
  });

  it('processes order_created for Monthly subscription purchases', async () => {
    const payload = {
      meta: {
        event_name: 'order_created',
        event_id: 'evt_order_1002',
      },
      data: {
        id: 'ord_1002',
        type: 'orders',
        attributes: {
          user_email: 'monthly@example.com',
          order_id: 1002,
          subscription_id: 5001,
          renews_at: '2026-12-16T12:00:00Z',
          first_order_item: {
            variant_id: 'variant_monthly',
            product_name: 'SlimBar Pro Monthly',
          },
        },
      },
    };

    const res = await postWebhook(payload);
    expect(res.status).toBe(200);

    const lic = mockDb.tables.licenses[0]!;
    expect(lic.email).toBe('monthly@example.com');
    expect(lic.plan).toBe('monthly');
    expect(lic.status).toBe('active');
    expect(lic.expires_at).toBe(new Date('2026-12-16T12:00:00Z').getTime());
    expect(lic.ls_subscription_id).toBe('5001');
  });

  it('idempotency: ignores duplicate webhook replay without reprocessing', async () => {
    const emailMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'msg_1' }), { status: 200 }));
    global.fetch = emailMock as any;

    const payload = {
      meta: {
        event_name: 'order_created',
        event_id: 'evt_duplicate_test_1',
      },
      data: {
        id: 'ord_9999',
        type: 'orders',
        attributes: {
          user_email: 'repeat@example.com',
          first_order_item: { product_name: 'SlimBar Pro Yearly' },
        },
      },
    };

    // First call: succeeds and creates license
    const res1 = await postWebhook(payload);
    expect(res1.status).toBe(200);
    expect(mockDb.tables.licenses).toHaveLength(1);
    expect(mockDb.tables.webhook_events).toHaveLength(1);
    expect(emailMock).toHaveBeenCalledTimes(1);

    // Replay call: should be ignored idempotently with 200
    const res2 = await postWebhook(payload);
    expect(res2.status).toBe(200);
    const body2 = (await res2.json()) as any;
    expect(body2.message).toBe('Event already processed');

    // Licenses count and email count must NOT increase
    expect(mockDb.tables.licenses).toHaveLength(1);
    expect(emailMock).toHaveBeenCalledTimes(1);
  });

  it('updates license on subscription_updated and subscription_cancelled', async () => {
    // 1. Initial order creation
    await postWebhook({
      meta: { event_name: 'order_created', event_id: 'evt_init' },
      data: {
        id: 'ord_sub_1',
        type: 'orders',
        attributes: {
          user_email: 'sub@example.com',
          order_id: 2001,
          subscription_id: 3001,
          first_order_item: { product_name: 'SlimBar Monthly' },
        },
      },
    });

    expect(mockDb.tables.licenses[0]!.plan).toBe('monthly');
    expect(mockDb.tables.licenses[0]!.status).toBe('active');

    // 2. subscription_updated (upgrade to Yearly)
    await postWebhook({
      meta: { event_name: 'subscription_updated', event_id: 'evt_upd' },
      data: {
        id: '3001',
        type: 'subscriptions',
        attributes: {
          user_email: 'sub@example.com',
          order_id: 2001,
          status: 'active',
          renews_at: '2027-11-16T12:00:00Z',
          variant_name: 'Yearly Plan',
        },
      },
    });

    expect(mockDb.tables.licenses[0]!.plan).toBe('yearly');
    expect(mockDb.tables.licenses[0]!.expires_at).toBe(new Date('2027-11-16T12:00:00Z').getTime());

    // 3. subscription_cancelled (user cancels auto-renew; remains valid until ends_at)
    await postWebhook({
      meta: { event_name: 'subscription_cancelled', event_id: 'evt_canc' },
      data: {
        id: '3001',
        type: 'subscriptions',
        attributes: {
          ends_at: '2027-11-16T12:00:00Z',
        },
      },
    });

    expect(mockDb.tables.licenses[0]!.status).toBe('cancelled');
    expect(mockDb.tables.licenses[0]!.expires_at).toBe(new Date('2027-11-16T12:00:00Z').getTime());

    // 4. subscription_expired (end of cycle reached)
    await postWebhook({
      meta: { event_name: 'subscription_expired', event_id: 'evt_exp' },
      data: {
        id: '3001',
        type: 'subscriptions',
        attributes: {},
      },
    });

    expect(mockDb.tables.licenses[0]!.status).toBe('expired');
  });

  it('revokes license on order_refunded', async () => {
    // 1. Initial purchase
    await postWebhook({
      meta: { event_name: 'order_created', event_id: 'evt_refund_test' },
      data: {
        id: 'ord_ref_1',
        type: 'orders',
        attributes: {
          user_email: 'refundee@example.com',
          order_id: 7777,
          first_order_item: { product_name: 'Lifetime' },
        },
      },
    });

    expect(mockDb.tables.licenses[0]!.status).toBe('active');

    // 2. Refund issued
    const resRefund = await postWebhook({
      meta: { event_name: 'order_refunded', event_id: 'evt_refund_done' },
      data: {
        id: 'ord_ref_1',
        type: 'orders',
        attributes: {
          order_id: 7777,
        },
      },
    });

    expect(resRefund.status).toBe(200);
    expect(mockDb.tables.licenses[0]!.status).toBe('refunded');
  });

  it('renders complete license email HTML template correctly', () => {
    const key = 'SLIM-4K8P-9M2N-7T5V-3W6X';
    const html = buildLicenseEmailHtml(key, {
      supportEmail: 'custom-help@slimbar.dev',
      refundPolicyUrl: 'https://slimbar.dev/terms#refund',
    });

    expect(html).toContain('SLIM-4K8P-9M2N-7T5V-3W6X');
    expect(html).toContain('Options page');
    expect(html).toContain('License');
    expect(html).toContain('Activate');
    expect(html).toContain('custom-help@slimbar.dev');
    expect(html).toContain('https://slimbar.dev/terms#refund');
  });
});
