import { importSPKI, jwtVerify } from 'jose';
import { API_BASE_URL, FREE_LIMITS, LICENSE_GRACE_DAYS, LicenseLocal } from '@slimbar/shared';
import { getLicense, setLicense } from './storage';

/**
 * Embedded ES256 Public Key (SPKI PEM format).
 * Cryptographically verifies tokens issued by the SlimBar Cloudflare Worker API.
 * The extension NEVER trusts an unsigned local flag.
 */
export const SLIMBAR_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE00d5H82SotQk70jdvDaEgjJpi9fw
qPAx5llJMytVf0ZWZN92v4UMtR5fzch3RNhSxWMNpzb03BgP4xFNkTjiSg==
-----END PUBLIC KEY-----`;

export interface SlimBarTokenPayload {
  plan: 'monthly' | 'yearly' | 'lifetime';
  features: string[];
  lic: string;
  inst: string;
  exp: number;
  iat: number;
}

/**
 * Verify a token's cryptographic ES256 signature locally using the embedded public key.
 * Allows an offline grace tolerance up to LICENSE_GRACE_DAYS.
 * Returns the decoded payload if valid, or null if tampered/invalid/expired beyond grace.
 */
export async function verifyTokenSignature(
  token: string,
  currentTimeMs?: number
): Promise<SlimBarTokenPayload | null> {
  if (!token || typeof token !== 'string') return null;

  try {
    const publicKey = await importSPKI(SLIMBAR_PUBLIC_KEY_PEM, 'ES256');
    const { payload } = await jwtVerify(token, publicKey, {
      currentDate: currentTimeMs !== undefined ? new Date(currentTimeMs) : new Date(),
      clockTolerance: LICENSE_GRACE_DAYS * 24 * 60 * 60,
    });
    return payload as unknown as SlimBarTokenPayload;
  } catch {
    return null;
  }
}

/**
 * Checks whether the current instance has an active Pro license.
 * Verifies token signature and applies the LICENSE_GRACE_DAYS offline grace window.
 * NEVER trusts an unsigned local flag.
 *
 * @param feature Optional specific Pro feature to check
 * @param currentTimeMs Optional clock injection for testing
 */
export async function isPro(feature?: string, currentTimeMs?: number): Promise<boolean> {
  const current = await getLicense();
  if (!current?.token) {
    return false;
  }

  // Cryptographic signature check with grace period
  const payload = await verifyTokenSignature(current.token, currentTimeMs);
  if (!payload) {
    return false;
  }

  // Offline grace check: valid until exp + LICENSE_GRACE_DAYS
  const expMs = (payload.exp || 0) * 1000;
  const graceMs = LICENSE_GRACE_DAYS * 24 * 60 * 60 * 1000;
  const now = currentTimeMs !== undefined ? currentTimeMs : Date.now();

  if (now > expMs + graceMs) {
    return false;
  }

  // Feature-specific check
  if (feature && Array.isArray(payload.features)) {
    return payload.features.includes(feature);
  }

  return true;
}

/**
 * Activate a license key on this browser device.
 * Posts to the API, cryptographically verifies the returned token, and stores it locally.
 */
export async function activateLicense(
  key: string,
  instanceName?: string
): Promise<{ ok: boolean; plan?: string; expiresAt?: number | null; error?: string }> {
  const trimmedKey = key.trim();
  if (!trimmedKey) {
    return { ok: false, error: 'License key is required' };
  }

  const current = await getLicense();
  const instanceId = current?.instanceId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'inst_' + Math.random().toString(36).slice(2));

  try {
    const res = await fetch(`${API_BASE_URL}/license/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: trimmedKey,
        instanceId,
        instanceName: instanceName || (typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 50) : 'Browser'),
      }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return { ok: false, error: data.error || 'Invalid license' };
    }

    // Verify token locally with public key before storing
    const verified = await verifyTokenSignature(data.token);
    if (!verified) {
      return { ok: false, error: 'Cryptographic token verification failed' };
    }

    const updated: LicenseLocal = {
      token: data.token,
      key: trimmedKey,
      plan: data.plan,
      checkedAt: Date.now(),
      instanceId,
    };

    await setLicense(updated);
    return { ok: true, plan: data.plan, expiresAt: data.expiresAt };
  } catch (err: any) {
    return { ok: false, error: 'Network error connecting to license server' };
  }
}

/**
 * Periodic validation / refresh of the license token.
 * Calls /v1/license/validate:
 * - On definitive invalid answer (401/403): downgrades locally.
 * - On network/server failure: preserves the cached token (offline tolerance).
 */
export async function refreshLicense(): Promise<{ ok: boolean; downgraded?: boolean; reason?: string }> {
  const current = await getLicense();
  if (!current?.key || !current?.token) {
    return { ok: false, reason: 'no_active_license' };
  }

  try {
    const res = await fetch(`${API_BASE_URL}/license/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: current.key,
        instanceId: current.instanceId,
      }),
    });

    // Definitive invalid response -> downgrade
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      await setLicense({
        ...current,
        token: null,
        plan: null,
        checkedAt: Date.now(),
      });
      return { ok: false, downgraded: true, reason: 'license_revoked' };
    }

    if (res.ok) {
      const data = await res.json();
      const verified = await verifyTokenSignature(data.token);
      if (verified) {
        await setLicense({
          ...current,
          token: data.token,
          plan: data.plan,
          checkedAt: Date.now(),
        });
        return { ok: true, reason: 'refreshed' };
      }
    }

    // Server error (5xx) -> keep cached token
    return { ok: true, reason: 'server_error_cached_token_kept' };
  } catch {
    // Network failure (offline / timeout) -> keep cached token
    return { ok: true, reason: 'network_failure_cached_token_kept' };
  }
}

/**
 * Deactivates this browser instance, freeing an activation slot on the server.
 */
export async function deactivateLicense(): Promise<{ ok: boolean }> {
  const current = await getLicense();
  if (current?.key) {
    try {
      await fetch(`${API_BASE_URL}/license/deactivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: current.key,
          instanceId: current.instanceId,
        }),
      });
    } catch {
      // Ignore network errors during deactivation
    }
  }

  // Clear local license state while preserving instanceId
  await setLicense({
    token: null,
    key: null,
    plan: null,
    checkedAt: 0,
    instanceId: current?.instanceId || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'inst_' + Math.random().toString(36).slice(2)),
  });

  return { ok: true };
}

/**
 * Enforce free limits on collection sizes or features without deleting user data.
 */
export function checkFreeLimits(type: keyof typeof FREE_LIMITS, count: number): boolean {
  const limit = FREE_LIMITS[type];
  return count <= limit;
}
