import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import {
  generateLicenseKey,
  hashLicenseKey,
  sha256Hex,
  timingSafeEqual,
  timingSafeEqualString,
} from '../src/lib/crypto';
import app, { errorHandler, isAllowedOrigin } from '../src/index';
import { WaitlistRequestSchema, LicenseActivateRequestSchema } from '@slimbar/shared';
import { isValidEmail, escapeSql } from '../scripts/waitlist';

describe('API Crypto & Safety Checks', () => {
  it('generates license keys matching SLIM-XXXX-XXXX-XXXX-XXXX in Crockford base32', () => {
    const crockfordRegex = /^SLIM-[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/;
    const keys = new Set<string>();

    for (let i = 0; i < 50; i++) {
      const key = generateLicenseKey();
      expect(key).toMatch(crockfordRegex);
      // Crockford alphabet must not include I, L, O, U in generated random payload
      const randomPart = key.replace(/^SLIM-/, '').replace(/-/g, '');
      expect(randomPart).not.toMatch(/[ILOUilou]/);
      keys.add(key);
    }

    // All keys generated should be distinct
    expect(keys.size).toBe(50);
  });

  it('performs constant-time string and buffer equality safely', () => {
    expect(timingSafeEqual('secret_signature_123', 'secret_signature_123')).toBe(true);
    expect(timingSafeEqual('secret_signature_123', 'wrong_signature_456')).toBe(false);
    expect(timingSafeEqual('short', 'much_longer_string')).toBe(false);

    // Buffers
    const bufA = new TextEncoder().encode('same-buffer-content');
    const bufB = new TextEncoder().encode('same-buffer-content');
    const bufC = new TextEncoder().encode('diff-buffer-content');
    expect(timingSafeEqual(bufA, bufB)).toBe(true);
    expect(timingSafeEqual(bufA, bufC)).toBe(false);

    // Alias
    expect(timingSafeEqualString('test', 'test')).toBe(true);
    expect(timingSafeEqualString('test', 'fail')).toBe(false);
  });

  it('hashes license keys into 64-character SHA-256 hex strings', async () => {
    const rawKey = 'SLIM-ABCD-EFGH-JKLM';
    const hash = await sha256Hex(rawKey);
    expect(hash).toHaveLength(64);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);

    // Idempotent & matches hashLicenseKey alias
    const hash2 = await hashLicenseKey(rawKey);
    expect(hash).toBe(hash2);

    // Known SHA-256 test vector
    const emptyHash = await sha256Hex('');
    expect(emptyHash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('signs and verifies license JWTs with ES256', async () => {
    const { generateKeyPair, exportPKCS8, exportSPKI } = await import('jose');
    const { privateKey, publicKey } = await generateKeyPair('ES256');
    const privPem = await exportPKCS8(privateKey);
    const pubPem = await exportSPKI(publicKey);

    const { signLicenseJwt, verifyClientJwt } = await import('../src/lib/crypto');
    const payload = { sub: 'lic_123', email: 'user@example.com', plan: 'lifetime', instanceId: 'inst_abc' };
    const token = await signLicenseJwt(payload, privPem);
    expect(typeof token).toBe('string');

    const verified = await verifyClientJwt(token, pubPem);
    expect(verified.sub).toBe('lic_123');
    expect(verified.email).toBe('user@example.com');
    expect(verified.plan).toBe('lifetime');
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

  it('validates email addresses properly in CLI helper', () => {
    expect(isValidEmail('valid@example.com')).toBe(true);
    expect(isValidEmail('student+test@college.edu')).toBe(true);
    expect(isValidEmail('invalid-email')).toBe(false);
    expect(isValidEmail('@domain.com')).toBe(false);
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail('a'.repeat(250) + '@example.com')).toBe(false);
  });

  it('escapes SQL strings safely in CLI helper', () => {
    expect(escapeSql("O'Reilly")).toBe("O''Reilly");
    expect(escapeSql("test@example.com")).toBe("test@example.com");
  });
});

describe('API Routes & Middleware', () => {
  const mockEnv: any = {
    ALLOWED_ORIGINS: 'http://localhost:4321,https://slimbar.dev',
    PUBLIC_WEB_URL: 'http://localhost:4321',
    EXTENSION_ID: 'abcdefghijklmnop1234567890abcdef',
  };

  it('serves GET /health returning { ok: true }', async () => {
    const res = await app.request('/health', { method: 'GET' }, mockEnv);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ ok: true });
  });

  it('applies standard security headers to responses', async () => {
    const res = await app.request('/health', { method: 'GET' }, mockEnv);
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
    expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('Permissions-Policy')).toBe('interest-cohort=()');
    expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');
  });

  it('allows authorized CORS origins and chrome extension origin', async () => {
    // 1. Allowed origin in ALLOWED_ORIGINS
    const res1 = await app.request(
      '/health',
      {
        method: 'GET',
        headers: { Origin: 'http://localhost:4321' },
      },
      mockEnv
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:4321');

    // 2. Allowed extension origin
    const extOrigin = 'chrome-extension://abcdefghijklmnop1234567890abcdef';
    const res2 = await app.request(
      '/health',
      {
        method: 'GET',
        headers: { Origin: extOrigin },
      },
      mockEnv
    );
    expect(res2.status).toBe(200);
    expect(res2.headers.get('Access-Control-Allow-Origin')).toBe(extOrigin);

    // 3. Preflight OPTIONS on allowed origin
    const resPreflight = await app.request(
      '/v1/license/activate',
      {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:4321' },
      },
      mockEnv
    );
    expect(resPreflight.status).toBe(204);
    expect(resPreflight.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:4321');
  });

  it('rejects unknown origins with 403 Forbidden', async () => {
    // Unknown origin on GET
    const res = await app.request(
      '/health',
      {
        method: 'GET',
        headers: { Origin: 'https://evil-attacker-site.com' },
      },
      mockEnv
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({ error: 'Origin not allowed' });

    // Unknown origin on preflight OPTIONS
    const resOpt = await app.request(
      '/v1/license/activate',
      {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil-attacker-site.com' },
      },
      mockEnv
    );
    expect(resOpt.status).toBe(403);
  });

  it('isAllowedOrigin helper correctly matches origins', () => {
    expect(isAllowedOrigin('http://localhost:4321', mockEnv)).toBe(true);
    expect(isAllowedOrigin('https://slimbar.dev', mockEnv)).toBe(true);
    expect(isAllowedOrigin('chrome-extension://abcdefghijklmnop1234567890abcdef', mockEnv)).toBe(true);
    expect(isAllowedOrigin('chrome-extension://other-extension-id', mockEnv)).toBe(false);
    expect(isAllowedOrigin('https://attacker.com', mockEnv)).toBe(false);
    expect(isAllowedOrigin('', mockEnv)).toBe(false);
    expect(isAllowedOrigin(undefined, mockEnv)).toBe(false);
  });

  it('enforces request body size limit (16KB for general routes, 512KB for sync)', async () => {
    // 17KB body on /v1/waitlist exceeds 16KB limit -> 413
    const largeBody = JSON.stringify({ data: 'A'.repeat(17 * 1024) });
    const resLarge = await app.request(
      '/v1/waitlist',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: largeBody,
      },
      mockEnv
    );
    expect(resLarge.status).toBe(413);
    const resLargeJson = await resLarge.json();
    expect(resLargeJson).toEqual({ error: 'Payload Too Large' });

    // Small body on /v1/waitlist passes body size limit (fails later at schema validation -> 400, not 413)
    const smallBody = JSON.stringify({ email: 'test@example.com' });
    const resSmall = await app.request(
      '/v1/waitlist',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: smallBody,
      },
      mockEnv
    );
    expect(resSmall.status).not.toBe(413);
  });

  it('rate limits requests when KV limit is reached', async () => {
    const store = new Map<string, string>();
    const mockKv = {
      get: async (key: string) => store.get(key) || null,
      put: async (key: string, val: string) => {
        store.set(key, val);
      },
    };

    const envWithKv: any = {
      ...mockEnv,
      RL: mockKv,
    };

    // Make 5 requests to waitlist (limit is 5/min)
    for (let i = 0; i < 5; i++) {
      const res = await app.request(
        '/v1/waitlist',
        {
          method: 'POST',
          headers: {
            'cf-connecting-ip': '1.2.3.4',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email: 'user@test.com' }),
        },
        envWithKv
      );
      expect(res.status).not.toBe(429);
    }

    // 6th request should hit 429 Too Many Requests
    const resRateLimited = await app.request(
      '/v1/waitlist',
      {
        method: 'POST',
        headers: {
          'cf-connecting-ip': '1.2.3.4',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'user@test.com' }),
      },
      envWithKv
    );
    expect(resRateLimited.status).toBe(429);
    const rlJson = await resRateLimited.json();
    expect(rlJson).toEqual({ error: 'Too many requests' });
  });

  it('returns clean error JSON without leaking stack traces on unhandled exceptions', async () => {
    // Create an isolated instance with errorHandler attached
    const testApp = new Hono();
    testApp.onError(errorHandler);
    testApp.get('/test-error', () => {
      throw new Error('Sensitive database credentials or file paths');
    });

    const res = await testApp.request('/test-error', { method: 'GET' }, mockEnv);
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json).toEqual({ error: 'Internal Server Error' });
    expect(JSON.stringify(json)).not.toContain('Sensitive database credentials');
    expect(JSON.stringify(json)).not.toContain('stack');
  });
});
