import {
  API_BASE_URL,
  FREE_LIMITS,
  LICENSE_GRACE_DAYS,
  LicenseLocal,
} from '@slimbar/shared';
import {
  SLIMBAR_PUBLIC_KEY_PEM,
  SlimBarTokenPayload,
  verifyTokenSignature,
  checkFreeLimits,
} from '@slimbar/ui';
import { getLicense, setLicense } from './storage';

export { SLIMBAR_PUBLIC_KEY_PEM, verifyTokenSignature, checkFreeLimits };
export type { SlimBarTokenPayload };

export async function isPro(feature?: string, currentTimeMs?: number): Promise<boolean> {
  const current = await getLicense();
  if (!current?.token) {
    return false;
  }

  const payload = await verifyTokenSignature(current.token, currentTimeMs);
  if (!payload) {
    return false;
  }

  const expMs = (payload.exp || 0) * 1000;
  const graceMs = LICENSE_GRACE_DAYS * 24 * 60 * 60 * 1000;
  const now = currentTimeMs !== undefined ? currentTimeMs : Date.now();

  if (now > expMs + graceMs) {
    return false;
  }

  if (feature && Array.isArray(payload.features)) {
    return payload.features.includes(feature);
  }

  return true;
}

export async function activateLicense(
  key: string,
  instanceName?: string
): Promise<{ ok: boolean; plan?: string; expiresAt?: number | null; error?: string }> {
  const trimmedKey = key.trim();
  if (!trimmedKey) {
    return { ok: false, error: 'License key is required' };
  }

  const current = await getLicense();
  const instanceId =
    current?.instanceId ||
    (typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'inst_' + Math.random().toString(36).slice(2));

  try {
    const res = await fetch(`${API_BASE_URL}/license/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: trimmedKey,
        instanceId,
        instanceName:
          instanceName ||
          (typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 50) : 'Browser'),
      }),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return { ok: false, error: data.error || 'Invalid license' };
    }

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
  } catch {
    return { ok: false, error: 'Network error connecting to license server' };
  }
}

export async function refreshLicense(): Promise<{
  ok: boolean;
  downgraded?: boolean;
  reason?: string;
}> {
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

    return { ok: true, reason: 'server_error_cached_token_kept' };
  } catch {
    return { ok: true, reason: 'network_failure_cached_token_kept' };
  }
}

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
    } catch {}
  }

  await setLicense({
    token: null,
    key: null,
    plan: null,
    checkedAt: 0,
    instanceId:
      current?.instanceId ||
      (typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'inst_' + Math.random().toString(36).slice(2)),
  });

  return { ok: true };
}
