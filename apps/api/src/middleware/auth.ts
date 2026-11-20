import { Context, Next } from 'hono';
import { SLIMBAR_PUBLIC_KEY_PEM, verifyClientJwt } from '../lib/crypto';

export async function requireAuth(c: Context, next: Next) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized: Missing bearer token' }, 401);
  }

  const token = authHeader.slice(7).trim();
  const publicKeyPem = (c.env as any)?.JWT_PUBLIC_KEY || SLIMBAR_PUBLIC_KEY_PEM;

  try {
    const payload: any = await verifyClientJwt(token, publicKeyPem);
    const licenseId = payload.lic || payload.sub;
    if (!licenseId) {
      return c.json({ error: 'Unauthorized: Invalid token payload' }, 401);
    }

    const features: string[] = Array.isArray(payload.features) ? payload.features : [];
    // Require 'cloud_sync' feature for sync access
    if (!features.includes('cloud_sync')) {
      return c.json({ error: 'Forbidden: Pro license with cloud_sync feature required' }, 403);
    }

    c.set('licenseId', licenseId);
    c.set('email', payload.email || '');
    c.set('plan', payload.plan || 'free');
    c.set('instanceId', payload.inst || payload.instanceId || '');
    c.set('features', features);
    await next();
  } catch {
    return c.json({ error: 'Unauthorized: Invalid or expired token' }, 401);
  }
}


