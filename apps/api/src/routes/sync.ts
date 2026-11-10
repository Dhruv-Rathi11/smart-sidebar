import { Hono } from 'hono';
import { SyncPutReq } from '@slimbar/shared';
import { requireAuth } from '../middleware/auth';

export const syncRoute = new Hono<{
  Bindings: any;
  Variables: { licenseId: string; email: string; plan: string; instanceId: string };
}>();

// All sync routes require valid JWT bearer authentication
syncRoute.use('*', requireAuth);

// GET /sync/layout
syncRoute.get('/layout', async (c) => {
  const licenseId = c.get('licenseId');
  const db = c.env.DB as D1Database;

  const row = await db
    .prepare('SELECT ciphertext, iv, salt, version, updated_at FROM sync_blobs WHERE license_id = ?')
    .bind(licenseId)
    .first<any>();

  if (!row) {
    return c.json({ blob: null });
  }

  return c.json({
    blob: {
      ciphertext: row.ciphertext,
      iv: row.iv,
      salt: row.salt,
      version: row.version,
      updatedAt: row.updated_at,
    },
  });
});

// PUT /sync/layout
syncRoute.put('/layout', async (c) => {
  const licenseId = c.get('licenseId');
  const body = await c.req.json().catch(() => null);

  const parsed = SyncPutReq.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid encrypted payload', details: parsed.error.issues }, 400);
  }

  const { ciphertext, iv, salt, baseVersion } = parsed.data;
  const db = c.env.DB as D1Database;
  const now = Date.now();

  await db
    .prepare(
      `INSERT INTO sync_blobs (license_id, ciphertext, iv, salt, version, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(license_id) DO UPDATE SET
         ciphertext = excluded.ciphertext,
         iv = excluded.iv,
         salt = excluded.salt,
         version = excluded.version,
         updated_at = excluded.updated_at`
    )
    .bind(licenseId, ciphertext, iv, salt, baseVersion + 1, now)
    .run();

  return c.json({ success: true, updatedAt: now });
});


