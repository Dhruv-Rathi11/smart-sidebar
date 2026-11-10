import { Hono } from 'hono';
import {
  LicenseActivateRequestSchema,
  LicenseDeactivateRequestSchema,
  LicenseValidateRequestSchema,
} from '@slimbar/shared';
import { hashLicenseKey, signLicenseJwt, verifyClientJwt } from '../lib/crypto';
import { rateLimit } from '../middleware/rateLimit';

export const licenseRoute = new Hono<{ Bindings: any }>();

// Activate License on Device
licenseRoute.post('/activate', rateLimit(10, 60), async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = LicenseActivateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid activation payload', details: parsed.error.issues }, 400);
  }

  const { key, instanceId, instanceName } = parsed.data;
  const keyHash = await hashLicenseKey(key);
  const db = c.env.DB as D1Database;
  const now = Date.now();

  // 1. Fetch license
  const license = await db
    .prepare('SELECT * FROM licenses WHERE key_hash = ?')
    .bind(keyHash)
    .first<any>();

  if (!license) {
    return c.json({ error: 'License key not found' }, 404);
  }

  if (license.status !== 'active') {
    return c.json({ error: `License is currently ${license.status}` }, 403);
  }

  if (license.expires_at && license.expires_at < now) {
    return c.json({ error: 'License has expired' }, 403);
  }

  // 2. Check Device Activations
  const activations = await db
    .prepare('SELECT * FROM activations WHERE license_id = ?')
    .bind(license.id)
    .all<any>();

  const activeList: any[] = activations.results || [];
  const existingActivation = activeList.find((a: any) => a.instance_id === instanceId);

  if (!existingActivation && activeList.length >= license.max_devices) {
    return c.json(
      {
        error: `Activation limit reached (${license.max_devices} devices max). Deactivate an existing device first.`,
      },
      409
    );
  }

  // 3. Upsert activation
  if (existingActivation) {
    await db
      .prepare('UPDATE activations SET last_seen_at = ?, name = ? WHERE id = ?')
      .bind(now, instanceName, existingActivation.id)
      .run();
  } else {
    const activationId = crypto.randomUUID();
    await db
      .prepare(
        'INSERT INTO activations (id, license_id, instance_id, name, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(activationId, license.id, instanceId, instanceName, now, now)
      .run();
  }

  // 4. Issue ES256 JWT
  const privateKeyPem = c.env.JWT_PRIVATE_KEY;
  if (!privateKeyPem) {
    return c.json({ error: 'Server key misconfiguration' }, 500);
  }

  const token = await signLicenseJwt(
    {
      sub: license.id,
      email: license.email,
      plan: license.plan,
      instanceId,
    },
    privateKeyPem
  );

  return c.json({
    token,
    plan: license.plan,
    expiresAt: license.expires_at,
    maxDevices: license.max_devices,
    activeDevices: existingActivation ? activeList.length : activeList.length + 1,
  });
});

// Validate License Token
licenseRoute.post('/validate', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = LicenseValidateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid validation request' }, 400);
  }

  const publicKeyPem = c.env.JWT_PUBLIC_KEY;
  if (!publicKeyPem) {
    return c.json({ error: 'Public key missing' }, 500);
  }

  try {
    const payload = await verifyClientJwt(parsed.data.token, publicKeyPem);
    const db = c.env.DB as D1Database;

    const license = await db
      .prepare('SELECT status, expires_at FROM licenses WHERE id = ?')
      .bind(payload.sub)
      .first<any>();

    if (!license || license.status !== 'active') {
      return c.json({ valid: false, reason: 'License revoked' });
    }

    return c.json({
      valid: true,
      plan: payload.plan,
      expiresAt: license.expires_at,
    });
  } catch {
    return c.json({ valid: false, reason: 'Invalid or expired token' }, 401);
  }
});

// Deactivate Device
licenseRoute.post('/deactivate', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = LicenseDeactivateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid payload' }, 400);
  }

  const publicKeyPem = c.env.JWT_PUBLIC_KEY;
  try {
    const payload = await verifyClientJwt(parsed.data.token, publicKeyPem);
    const db = c.env.DB as D1Database;

    await db
      .prepare('DELETE FROM activations WHERE license_id = ? AND instance_id = ?')
      .bind(payload.sub, parsed.data.instanceId)
      .run();

    return c.json({ success: true, message: 'Device deactivated successfully' });
  } catch {
    return c.json({ error: 'Invalid token' }, 401);
  }
});

