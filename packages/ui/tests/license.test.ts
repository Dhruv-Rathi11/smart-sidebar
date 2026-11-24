import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SignJWT, importPKCS8 } from 'jose';
import {
  isPro,
  verifyTokenSignature,
  refreshLicense,
  deactivateLicense,
  checkFreeLimits,
} from '../src/lib/license';
import { getLicense, setLicense } from '../src/lib/storage';

// Private key matching embedded SLIMBAR_PUBLIC_KEY_PEM
const PRIVATE_KEY_PEM = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgc/m67K+Ah4WqzBrg
Xx9rxl37yom8QAGLC9NejDFDcSmhRANCAATTR3kfzZKi1CTvSN28NoSCMmmL1/Co
8DHmWUkzK1V/RlZk33a/hQy1Hl/NyHdE2FLFYw2nNvTcGA/jEU2ROOJK
-----END PRIVATE KEY-----`;

async function signToken(
  payload: {
    plan?: string;
    features?: string[];
    lic?: string;
    inst?: string;
  },
  expiresInSeconds = 7 * 24 * 60 * 60,
  issuedAtSeconds?: number
) {
  const pk = await importPKCS8(PRIVATE_KEY_PEM, 'ES256');
  const now = issuedAtSeconds || Math.floor(Date.now() / 1000);
  const jwt = new SignJWT({
    plan: payload.plan || 'lifetime',
    features: payload.features || ['sync', 'multi_calendar', 'custom_counters'],
    lic: payload.lic || 'lic_123',
    inst: payload.inst || 'inst_abc',
  })
    .setProtectedHeader({ alg: 'ES256' })
    .setIssuedAt(now)
    .setExpirationTime(now + expiresInSeconds);

  return jwt.sign(pk);
}

describe('Extension License & Pro Verification', () => {

  beforeEach(async () => {
    vi.restoreAllMocks();
    // Clear storage
    await setLicense({
      token: null,
      key: null,
      plan: null,
      checkedAt: 0,
      instanceId: 'test-device-uuid',
    });
  });

  describe('verifyTokenSignature', () => {
    it('verifies a genuine signed ES256 token', async () => {
      const token = await signToken({ plan: 'lifetime' });
      const payload = await verifyTokenSignature(token);
      expect(payload).not.toBeNull();
      expect(payload?.plan).toBe('lifetime');
      expect(payload?.features).toContain('sync');
    });

    it('rejects a tampered payload or altered token', async () => {
      const token = await signToken({ plan: 'monthly' });
      // Tamper with the middle of the JWT string (payload part)
      const parts = token.split('.');
      const tampered = `${parts[0]}.${parts[1]}xyz.${parts[2]}`;
      const payload = await verifyTokenSignature(tampered);
      expect(payload).toBeNull();
    });

    it('rejects completely bogus strings or empty input', async () => {
      expect(await verifyTokenSignature('')).toBeNull();
      expect(await verifyTokenSignature('random.jwt.string')).toBeNull();
    });
  });

  describe('isPro & Anti-tampering', () => {
    it('returns false when no license is configured', async () => {
      const pro = await isPro();
      expect(pro).toBe(false);
    });

    it('returns false when attacker sets plan=lifetime in local storage without signed token', async () => {
      // Local storage tampering attack
      await setLicense({
        token: null,
        key: 'SLIM-FAKE-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'test-device-uuid',
      });

      const pro = await isPro();
      expect(pro).toBe(false);
    });

    it('returns false when storage has an unsigned or invalid token', async () => {
      await setLicense({
        token: 'eyJhbGciOiJub25lIn0.eyJwbGFuIjoibGlmZXRpbWUifQ.',
        key: 'SLIM-FAKE-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'test-device-uuid',
      });

      const pro = await isPro();
      expect(pro).toBe(false);
    });

    it('returns true when a valid cryptographic token is present', async () => {
      const token = await signToken({ plan: 'yearly' });
      await setLicense({
        token,
        key: 'SLIM-TEST-KEY',
        plan: 'yearly',
        checkedAt: Date.now(),
        instanceId: 'test-device-uuid',
      });

      const pro = await isPro();
      expect(pro).toBe(true);
    });

    it('checks specific feature availability', async () => {
      const token = await signToken({ features: ['sync', 'multi_calendar'] });
      await setLicense({
        token,
        key: 'SLIM-TEST-KEY',
        plan: 'yearly',
        checkedAt: Date.now(),
        instanceId: 'test-device-uuid',
      });

      expect(await isPro('sync')).toBe(true);
      expect(await isPro('multi_calendar')).toBe(true);
      expect(await isPro('non_existent_feature')).toBe(false);
    });
  });

  describe('Offline Grace Period with Clock Testing', () => {
    it('remains Pro after 3 days offline (within token 7d expiry)', async () => {
      const nowSeconds = 1700000000;
      const baseMs = nowSeconds * 1000;
      const token = await signToken({ plan: 'monthly' }, 7 * 86400, nowSeconds);

      await setLicense({
        token,
        key: 'SLIM-KEY',
        plan: 'monthly',
        checkedAt: baseMs,
        instanceId: 'test-device-uuid',
      });

      // 3 days later
      const day3Ms = baseMs + 3 * 24 * 60 * 60 * 1000;
      expect(await isPro(undefined, day3Ms)).toBe(true);
    });

    it('remains Pro after 9 days offline (token expired at 7d, within 7d grace)', async () => {
      const nowSeconds = 1700000000;
      const baseMs = nowSeconds * 1000;
      const token = await signToken({ plan: 'monthly' }, 7 * 86400, nowSeconds);

      await setLicense({
        token,
        key: 'SLIM-KEY',
        plan: 'monthly',
        checkedAt: baseMs,
        instanceId: 'test-device-uuid',
      });

      // 9 days later (past 7d exp, but within 7 + 7 = 14 days grace window)
      const day9Ms = baseMs + 9 * 24 * 60 * 60 * 1000;
      expect(await isPro(undefined, day9Ms)).toBe(true);
    });

    it('reverts to Free after grace period expires (e.g. 15 days offline)', async () => {
      const nowSeconds = 1700000000;
      const baseMs = nowSeconds * 1000;
      const token = await signToken({ plan: 'monthly' }, 7 * 86400, nowSeconds);

      await setLicense({
        token,
        key: 'SLIM-KEY',
        plan: 'monthly',
        checkedAt: baseMs,
        instanceId: 'test-device-uuid',
      });

      // 15 days later (past 14 days total offline grace)
      const day15Ms = baseMs + 15 * 24 * 60 * 60 * 1000;
      expect(await isPro(undefined, day15Ms)).toBe(false);
    });
  });

  describe('Periodic Refresh & Downgrade Logic', () => {
    it('downgrades locally on definitive invalid responses (401 / 403)', async () => {
      const token = await signToken({ plan: 'monthly' });
      await setLicense({
        token,
        key: 'SLIM-REVOKED-KEY',
        plan: 'monthly',
        checkedAt: Date.now(),
        instanceId: 'test-device-uuid',
      });

      global.fetch = vi.fn().mockResolvedValue({
        status: 401,
        ok: false,
        json: async () => ({ error: 'Invalid license' }),
      } as any);

      const res = await refreshLicense();
      expect(res.downgraded).toBe(true);

      const current = await getLicense();
      expect(current.token).toBeNull();
      expect(current.plan).toBeNull();
      expect(await isPro()).toBe(false);
    });

    it('preserves cached token on network failure (offline tolerance)', async () => {
      const token = await signToken({ plan: 'lifetime' });
      await setLicense({
        token,
        key: 'SLIM-LIFETIME-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'test-device-uuid',
      });

      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

      const res = await refreshLicense();
      expect(res.ok).toBe(true);
      expect(res.downgraded).toBeUndefined();

      const current = await getLicense();
      expect(current.token).toBe(token);
      expect(await isPro()).toBe(true);
    });

    it('preserves cached token on 500 server error', async () => {
      const token = await signToken({ plan: 'lifetime' });
      await setLicense({
        token,
        key: 'SLIM-LIFETIME-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'test-device-uuid',
      });

      global.fetch = vi.fn().mockResolvedValue({
        status: 500,
        ok: false,
        json: async () => ({ error: 'Internal Server Error' }),
      } as any);

      const res = await refreshLicense();
      expect(res.ok).toBe(true);
      const current = await getLicense();
      expect(current.token).toBe(token);
    });

    it('deactivateLicense clears token and plan', async () => {
      const token = await signToken({ plan: 'lifetime' });
      await setLicense({
        token,
        key: 'SLIM-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'test-device-uuid',
      });

      global.fetch = vi.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ ok: true }),
      } as any);

      await deactivateLicense();
      const current = await getLicense();
      expect(current.token).toBeNull();
      expect(current.plan).toBeNull();
      expect(current.key).toBeNull();
    });
  });

  describe('checkFreeLimits', () => {
    it('verifies boundary limits for free tier', () => {
      expect(checkFreeLimits('profiles', 2)).toBe(true);
      expect(checkFreeLimits('profiles', 3)).toBe(false);
      expect(checkFreeLimits('customCounters', 3)).toBe(true);
      expect(checkFreeLimits('customCounters', 4)).toBe(false);
    });
  });
});
