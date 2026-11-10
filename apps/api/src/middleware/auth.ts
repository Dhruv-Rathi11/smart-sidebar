import { Context, Next } from 'hono';
import { verifyClientJwt } from '../lib/crypto';

export async function requireAuth(c: Context, next: Next) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return c.json({ error: 'Unauthorized: Missing bearer token' }, 401);
  }

  const token = authHeader.slice(7);
  const publicKeyPem = (c.env as any).JWT_PUBLIC_KEY as string;

  try {
    const payload = await verifyClientJwt(token, publicKeyPem);
    c.set('licenseId', payload.sub);
    c.set('email', payload.email);
    c.set('plan', payload.plan);
    c.set('instanceId', payload.instanceId);
    await next();
  } catch {
    return c.json({ error: 'Unauthorized: Invalid or expired token' }, 401);
  }
}

