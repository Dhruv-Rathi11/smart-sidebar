import { Hono } from 'hono';
import { SyncPutReq } from '@slimbar/shared';
import { requireAuth } from '../middleware/auth';

export const syncRoute = new Hono<{
  Bindings: any;
  Variables: {
    licenseId: string;
    email: string;
    plan: string;
    instanceId: string;
    features: string[];
  };
}>();

// All sync routes require valid JWT bearer authentication with 'cloud_sync' feature
syncRoute.use('*', requireAuth);

/**
 * GET /v1/sync/layout
 * Returns the encrypted blob stored for this license.
 * The server only stores and returns ciphertext, iv, salt, version, and updatedAt.
 */
syncRoute.get('/layout', async (c) => {
  const licenseId = c.get('licenseId');
  const db = c.env.DB as D1Database;

  const row = await db
    .prepare(
      'SELECT ciphertext, iv, salt, version, updated_at FROM sync_blobs WHERE license_id = ?'
    )
    .bind(licenseId)
    .first<any>();

  if (!row) {
    return c.json({ blob: null, version: 0 });
  }

  return c.json({
    blob: {
      ciphertext: row.ciphertext,
      iv: row.iv,
      salt: row.salt,
      version: row.version,
      updatedAt: row.updated_at,
    },
    version: row.version,
  });
});

/**
 * PUT /v1/sync/layout
 * Stores the encrypted blob with optimistic concurrency check.
 * - 512KB payload size limit.
 * - Validates base64 fields.
 * - Verifies baseVersion matches current version; returns 409 Conflict on mismatch.
 */
syncRoute.put('/layout', async (c) => {
  const licenseId = c.get('licenseId');
  const body = await c.req.json().catch(() => null);

  const parsed = SyncPutReq.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid encrypted payload', details: parsed.error.issues }, 400);
  }

  const { ciphertext, iv, salt, baseVersion } = parsed.data;

  // Strict 512KB size check on encrypted fields
  const totalBytes = ciphertext.length + iv.length + salt.length;
  if (totalBytes > 512 * 1024) {
    return c.json({ error: 'Payload Too Large' }, 413);
  }

  const db = c.env.DB as D1Database;
  const now = Date.now();

  // Optimistic concurrency check: check existing version
  const existing = await db
    .prepare('SELECT version FROM sync_blobs WHERE license_id = ?')
    .bind(licenseId)
    .first<any>();

  if (!existing) {
    // Initial sync requires baseVersion === 0
    if (baseVersion !== 0) {
      return c.json(
        {
          error: 'Conflict: Version mismatch. No cloud backup exists (expected baseVersion: 0)',
          currentVersion: 0,
        },
        409
      );
    }

    await db
      .prepare(
        `INSERT INTO sync_blobs (license_id, ciphertext, iv, salt, version, updated_at)
         VALUES (?, ?, ?, ?, 1, ?)`
      )
      .bind(licenseId, ciphertext, iv, salt, now)
      .run();

    return c.json({ success: true, version: 1, updatedAt: now });
  }

  // Version mismatch -> 409 Conflict
  if (existing.version !== baseVersion) {
    return c.json(
      {
        error: `Conflict: Version mismatch. Expected baseVersion ${existing.version}, received ${baseVersion}`,
        currentVersion: existing.version,
      },
      409
    );
  }

  // Execute conditional update to guarantee concurrency safety
  const res = await db
    .prepare(
      `UPDATE sync_blobs
       SET ciphertext = ?, iv = ?, salt = ?, version = version + 1, updated_at = ?
       WHERE license_id = ? AND version = ?`
    )
    .bind(ciphertext, iv, salt, now, licenseId, baseVersion)
    .run();

  const changes = res.meta?.changes ?? (res as any).changes ?? 0;
  if (changes === 0) {
    // Another concurrent request updated the row in between
    return c.json(
      {
        error: 'Conflict: Concurrent update detected',
        currentVersion: existing.version + 1,
      },
      409
    );
  }

  return c.json({ success: true, version: baseVersion + 1, updatedAt: now });
});
