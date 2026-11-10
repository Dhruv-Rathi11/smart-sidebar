import { describe, it, expect } from 'vitest';
import { hashLicenseKey, timingSafeEqualString } from '../src/lib/crypto';
import { WaitlistRequestSchema, LicenseActivateRequestSchema } from '@slimbar/shared';

describe('API Crypto & Safety Checks', () => {
  it('performs constant-time string equality safely', () => {
    expect(timingSafeEqualString('secret_signature_123', 'secret_signature_123')).toBe(true);
    expect(timingSafeEqualString('secret_signature_123', 'wrong_signature_456')).toBe(false);
    expect(timingSafeEqualString('short', 'much_longer_string')).toBe(false);
  });

  it('hashes license keys into 64-character SHA-256 hex strings', async () => {
    const rawKey = 'SLIM-ABCD-EFGH-JKLM';
    const hash = await hashLicenseKey(rawKey);
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);

    // Idempotent
    const hash2 = await hashLicenseKey(rawKey);
    expect(hash).toBe(hash2);
  });

  it('validates waitlist inputs with Zod', () => {
    const valid = { email: 'user@example.com', turnstileToken: 'dummy-token' };
    expect(WaitlistRequestSchema.safeParse(valid).success).toBe(true);

    const invalid = { email: 'not-an-email', turnstileToken: '' };
    expect(WaitlistRequestSchema.safeParse(invalid).success).toBe(false);
  });

  it('validates license activation payload', () => {
    const valid = {
      key: 'SLIM-4K8P-9M2N-7T5V-3W6X',
      instanceId: '123e4567-e89b-12d3-a456-426614174000',
      instanceName: 'Work Laptop',
    };
    expect(LicenseActivateRequestSchema.safeParse(valid).success).toBe(true);

    const invalid = { key: '', instanceId: 'not-a-uuid' };
    expect(LicenseActivateRequestSchema.safeParse(invalid).success).toBe(false);
  });
});

