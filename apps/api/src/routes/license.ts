import { Hono } from 'hono';
import {
  LicenseActivateRequestSchema,
  LicenseDeactivateRequestSchema,
  LicenseValidateRequestSchema,
} from '@slimbar/shared';
import { importPKCS8, importSPKI, jwtVerify, SignJWT } from 'jose';
import { sha256Hex } from '../lib/crypto';
import { rateLimit } from '../middleware/rateLimit';

export const licenseRoute = new Hono<{ Bindings: any }>();

const ALL_PRO_FEATURES = [
  'multi_calendar',
  'cloud_sync',
  'unlimited_profiles',
  'pomodoro_stats',
  'custom_sounds',
  'integrations',
];

/**
 * Sign an ES256 client token valid for 7 days.
 */
async function signClientToken(
  payload: {
    plan: string;
    features: string[];
    lic: string;
    inst: string;
  },
  privateKeyPem: string
): Promise<string> {
  const pk = await importPKCS8(privateKeyPem, 'ES256');
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'ES256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(pk);
}

// 1. POST /v1/license/activate {key, instanceId, instanceName}
licenseRoute.post('/activate', rateLimit(20, 60), async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = LicenseActivateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid license' }, 400);
  }

  const { key, instanceId, instanceName } = parsed.data;
  const keyHash = await sha256Hex(key);
  const db = c.env.DB as D1Database;
  const now = Date.now();

  // Find license in database
  const license = await db
    .prepare('SELECT * FROM licenses WHERE key_hash = ?')
    .bind(keyHash)
    .first<any>();

  // Uniform vague error for missing, refunded, or expired licenses
  if (!license) {
    return c.json({ error: 'Invalid license' }, 401);
  }

  const isCancelledGrace =
    license.status === 'cancelled' &&
    license.expires_at != null &&
    license.expires_at >= now;

  if (
    license.status === 'refunded' ||
    license.status === 'expired' ||
    (license.status !== 'active' && !isCancelledGrace) ||
    (license.expires_at != null && license.expires_at < now)
  ) {
    return c.json({ error: 'Invalid license' }, 401);
  }

  // Check device activations & enforce max_devices
  const activationsResult = await db
    .prepare('SELECT id, instance_id FROM activations WHERE license_id = ?')
    .bind(license.id)
    .all<any>();

  const activeList: any[] = activationsResult.results || [];
  const existingActivation = activeList.find((a: any) => a.instance_id === instanceId);

  if (!existingActivation && activeList.length >= license.max_devices) {
    return c.json({ error: 'Device limit reached' }, 403);
  }

  // Insert or update activation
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

  // Sign ES256 token (7 days)
  const privateKeyPem = c.env.JWT_PRIVATE_KEY;
  if (!privateKeyPem) {
    return c.json({ error: 'Server key misconfiguration' }, 500);
  }

  const token = await signClientToken(
    {
      plan: license.plan,
      features: ALL_PRO_FEATURES,
      lic: license.id,
      inst: instanceId,
    },
    privateKeyPem
  );

  return c.json({
    token,
    plan: license.plan,
    expiresAt: license.expires_at,
  });
});

// 2. POST /v1/license/validate {key, instanceId}
licenseRoute.post('/validate', rateLimit(20, 60), async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = LicenseValidateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid license' }, 400);
  }

  const db = c.env.DB as D1Database;
  const now = Date.now();
  const privateKeyPem = c.env.JWT_PRIVATE_KEY;
  if (!privateKeyPem) {
    return c.json({ error: 'Server key misconfiguration' }, 500);
  }

  const { key, instanceId, token: passedToken } = parsed.data;

  // Path A: Validate via key and instanceId (primary specification)
  if (key && instanceId) {
    const keyHash = await sha256Hex(key);
    const license = await db
      .prepare('SELECT * FROM licenses WHERE key_hash = ?')
      .bind(keyHash)
      .first<any>();

    if (!license) {
      return c.json({ error: 'Invalid license' }, 401);
    }

    const isCancelledGrace =
      license.status === 'cancelled' &&
      license.expires_at != null &&
      license.expires_at >= now;

    if (
      license.status === 'refunded' ||
      license.status === 'expired' ||
      (license.status !== 'active' && !isCancelledGrace) ||
      (license.expires_at != null && license.expires_at < now)
    ) {
      return c.json({ error: 'Invalid license' }, 401);
    }

    // Verify activation exists for this device
    const activation = await db
      .prepare('SELECT id FROM activations WHERE license_id = ? AND instance_id = ?')
      .bind(license.id, instanceId)
      .first<any>();

    if (!activation) {
      return c.json({ error: 'Invalid license' }, 401);
    }

    // Update last_seen_at
    await db
      .prepare('UPDATE activations SET last_seen_at = ? WHERE id = ?')
      .bind(now, activation.id)
      .run();

    // Issue fresh token
    const token = await signClientToken(
      {
        plan: license.plan,
        features: ALL_PRO_FEATURES,
        lic: license.id,
        inst: instanceId,
      },
      privateKeyPem
    );

    return c.json({
      token,
      plan: license.plan,
      expiresAt: license.expires_at,
    });
  }

  // Path B: Fallback verification via JWT token
  if (passedToken) {
    const publicKeyPem = c.env.JWT_PUBLIC_KEY;
    if (!publicKeyPem) {
      return c.json({ error: 'Public key missing' }, 500);
    }

    try {
      const publicKey = await importSPKI(publicKeyPem, 'ES256');
      const { payload } = await jwtVerify(passedToken, publicKey);
      const licId = (payload as any).lic || payload.sub;

      const license = await db
        .prepare('SELECT * FROM licenses WHERE id = ?')
        .bind(licId)
        .first<any>();

      const isCancelledGrace =
        license?.status === 'cancelled' &&
        license?.expires_at != null &&
        license.expires_at >= now;

      if (
        !license ||
        license.status === 'refunded' ||
        license.status === 'expired' ||
        (license.status !== 'active' && !isCancelledGrace) ||
        (license.expires_at != null && license.expires_at < now)
      ) {
        return c.json({ error: 'Invalid license' }, 401);
      }

      const inst = (payload as any).inst || instanceId || '';
      const token = await signClientToken(
        {
          plan: license.plan,
          features: ALL_PRO_FEATURES,
          lic: license.id,
          inst,
        },
        privateKeyPem
      );

      return c.json({
        token,
        plan: license.plan,
        expiresAt: license.expires_at,
      });
    } catch {
      return c.json({ error: 'Invalid license' }, 401);
    }
  }

  return c.json({ error: 'Invalid license' }, 400);
});

// 3. POST /v1/license/deactivate {key, instanceId}
licenseRoute.post('/deactivate', rateLimit(20, 60), async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = LicenseDeactivateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid license' }, 400);
  }

  const { key, instanceId, token: passedToken } = parsed.data;
  const db = c.env.DB as D1Database;

  // Deactivate using key
  if (key) {
    const keyHash = await sha256Hex(key);
    const license = await db
      .prepare('SELECT id FROM licenses WHERE key_hash = ?')
      .bind(keyHash)
      .first<any>();

    if (license) {
      await db
        .prepare('DELETE FROM activations WHERE license_id = ? AND instance_id = ?')
        .bind(license.id, instanceId)
        .run();
    }
    return c.json({ ok: true, message: 'Device deactivated' });
  }

  // Deactivate using token fallback
  if (passedToken) {
    const publicKeyPem = c.env.JWT_PUBLIC_KEY;
    if (publicKeyPem) {
      try {
        const publicKey = await importSPKI(publicKeyPem, 'ES256');
        const { payload } = await jwtVerify(passedToken, publicKey);
        const licId = (payload as any).lic || payload.sub;

        await db
          .prepare('DELETE FROM activations WHERE license_id = ? AND instance_id = ?')
          .bind(licId, instanceId)
          .run();
      } catch {
        // Silently complete
      }
    }
    return c.json({ ok: true, message: 'Device deactivated' });
  }

  return c.json({ error: 'Invalid license' }, 400);
});
