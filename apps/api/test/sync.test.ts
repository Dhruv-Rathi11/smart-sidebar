import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { SignJWT, importPKCS8 } from 'jose';

const PRIVATE_KEY_PEM = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgc/m67K+Ah4WqzBrg
Xx9rxl37yom8QAGLC9NejDFDcSmhRANCAATTR3kfzZKi1CTvSN28NoSCMmmL1/Co
8DHmWUkzK1V/RlZk33a/hQy1Hl/NyHdE2FLFYw2nNvTcGA/jEU2ROOJK
-----END PRIVATE KEY-----`;

async function createTestJwt(
  options: {
    licenseId?: string;
    plan?: string;
    features?: string[];
  } = {}
) {
  const pk = await importPKCS8(PRIVATE_KEY_PEM, 'ES256');
  return await new SignJWT({
    lic: options.licenseId || 'lic_test_123',
    plan: options.plan || 'lifetime',
    features: options.features || ['multi_calendar', 'cloud_sync', 'unlimited_profiles'],
    inst: 'inst_test_uuid',
  })
    .setProtectedHeader({ alg: 'ES256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(pk);
}

function createMockD1() {
  const sync_blobs: any[] = [];

  return {
    sync_blobs,
    prepare(sql: string) {
      let params: any[] = [];
      return {
        bind(...args: any[]) {

          params = args;
          return this;
        },
        async first<T = any>(): Promise<T | null> {
          const s = sql.trim().toLowerCase();
          if (s.includes('from sync_blobs where license_id = ?')) {
            const licenseId = params[0];
            const found = sync_blobs.find((b) => b.license_id === licenseId);
            return (found as unknown as T) || null;
          }
          return null;
        },
        async run() {
          const s = sql.trim().toLowerCase();

          // INSERT INTO sync_blobs
          if (s.startsWith('insert into sync_blobs')) {
            const [license_id, ciphertext, iv, salt, updated_at] = params;
            sync_blobs.push({
              license_id,
              ciphertext,
              iv,
              salt,
              version: 1,
              updated_at,
            });
            return { success: true, meta: { changes: 1 } };
          }

          // UPDATE sync_blobs ... WHERE license_id = ? AND version = ?
          if (s.startsWith('update sync_blobs') && s.includes('where license_id = ? and version = ?')) {
            const [ciphertext, iv, salt, updated_at, license_id, expectedVersion] = params;
            const existing = sync_blobs.find(
              (b) => b.license_id === license_id && b.version === expectedVersion
            );

            if (existing) {
              existing.ciphertext = ciphertext;
              existing.iv = iv;
              existing.salt = salt;
              existing.version = existing.version + 1;
              existing.updated_at = updated_at;
              return { success: true, meta: { changes: 1 } };
            }

            return { success: true, meta: { changes: 0 } };
          }

          return { success: true, meta: { changes: 0 } };
        },
      };
    },
  };
}

describe('API Cloud Sync Routes (/v1/sync/layout)', () => {
  let mockDb: ReturnType<typeof createMockD1>;
  let mockEnv: any;
  let proToken: string;

  beforeEach(async () => {
    mockDb = createMockD1();
    mockEnv = {
      DB: mockDb,
      ALLOWED_ORIGINS: 'https://slimbar.dev',
      PUBLIC_WEB_URL: 'https://slimbar.dev',
    };
    proToken = await createTestJwt();
  });

  describe('Authentication & Authorization', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await app.request('/v1/sync/layout', { method: 'GET' }, mockEnv);
      expect(res.status).toBe(401);
      const json = (await res.json()) as any;
      expect(json.error).toContain('Unauthorized');
    });

    it('rejects free-plan users without cloud_sync feature with 403', async () => {
      // Free plan token without cloud_sync
      const freeToken = await createTestJwt({
        plan: 'free',
        features: ['multi_calendar'], // lacks cloud_sync
      });

      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${freeToken}` },
        },
        mockEnv
      );

      expect(res.status).toBe(403);
      const json = (await res.json()) as any;
      expect(json.error).toContain('Forbidden');
    });

    it('rejects tampered or malformed tokens with 401', async () => {
      const parts = proToken.split('.');
      const tampered = `${parts[0]}.${parts[1]}bad.${parts[2]}`;

      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${tampered}` },
        },
        mockEnv
      );

      expect(res.status).toBe(401);
    });
  });

  describe('GET & PUT /v1/sync/layout', () => {
    it('returns blob: null when no cloud backup exists yet', async () => {
      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${proToken}` },
        },
        mockEnv
      );

      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(json.blob).toBeNull();
      expect(json.version).toBe(0);
    });

    it('initial upload (baseVersion: 0) succeeds and stores version 1', async () => {
      const payload = {
        ciphertext: Buffer.from('encrypted-layout-payload').toString('base64'),
        iv: Buffer.alloc(12, 1).toString('base64'),
        salt: Buffer.alloc(16, 2).toString('base64'),
        baseVersion: 0,
      };

      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${proToken}`,
          },
          body: JSON.stringify(payload),
        },
        mockEnv
      );

      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(json.success).toBe(true);
      expect(json.version).toBe(1);

      // Verify stored row
      expect(mockDb.sync_blobs.length).toBe(1);
      expect(mockDb.sync_blobs[0].version).toBe(1);
      expect(mockDb.sync_blobs[0].ciphertext).toBe(payload.ciphertext);
      expect(mockDb.sync_blobs[0].iv).toBe(payload.iv);
      expect(mockDb.sync_blobs[0].salt).toBe(payload.salt);
    });

    it('rejects initial upload when baseVersion !== 0 with 409 Conflict', async () => {
      const payload = {
        ciphertext: Buffer.from('encrypted-data').toString('base64'),
        iv: Buffer.alloc(12, 1).toString('base64'),
        salt: Buffer.alloc(16, 2).toString('base64'),
        baseVersion: 5, // Cloud has 0, but client claimed 5
      };

      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${proToken}`,
          },
          body: JSON.stringify(payload),
        },
        mockEnv
      );

      expect(res.status).toBe(409);
      const json = (await res.json()) as any;
      expect(json.error).toContain('Conflict');
    });

    it('optimistic concurrency: subsequent upload with matching baseVersion advances version', async () => {
      // 1. Initial upload
      mockDb.sync_blobs.push({
        license_id: 'lic_test_123',
        ciphertext: Buffer.from('version-1-blob').toString('base64'),
        iv: Buffer.alloc(12, 1).toString('base64'),
        salt: Buffer.alloc(16, 2).toString('base64'),
        version: 1,
        updated_at: Date.now() - 5000,
      });

      // 2. Client updates with baseVersion = 1
      const updatePayload = {
        ciphertext: Buffer.from('version-2-blob').toString('base64'),
        iv: Buffer.alloc(12, 3).toString('base64'),
        salt: Buffer.alloc(16, 4).toString('base64'),
        baseVersion: 1,
      };

      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${proToken}`,
          },
          body: JSON.stringify(updatePayload),
        },
        mockEnv
      );

      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(json.success).toBe(true);
      expect(json.version).toBe(2);

      // Verify D1 updated to version 2
      expect(mockDb.sync_blobs[0].version).toBe(2);
      expect(mockDb.sync_blobs[0].ciphertext).toBe(updatePayload.ciphertext);
    });

    it('optimistic concurrency: returns 409 Conflict when baseVersion is stale', async () => {
      // Server is at version 3
      mockDb.sync_blobs.push({
        license_id: 'lic_test_123',
        ciphertext: Buffer.from('version-3-blob').toString('base64'),
        iv: Buffer.alloc(12, 1).toString('base64'),
        salt: Buffer.alloc(16, 2).toString('base64'),
        version: 3,
        updated_at: Date.now() - 1000,
      });

      // Stale client tries to push with baseVersion 1
      const stalePayload = {
        ciphertext: Buffer.from('stale-blob').toString('base64'),
        iv: Buffer.alloc(12, 1).toString('base64'),
        salt: Buffer.alloc(16, 2).toString('base64'),
        baseVersion: 1,
      };

      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${proToken}`,
          },
          body: JSON.stringify(stalePayload),
        },
        mockEnv
      );

      expect(res.status).toBe(409);
      const json = (await res.json()) as any;
      expect(json.error).toContain('Conflict');
      expect(json.currentVersion).toBe(3);
    });

    it('rejects invalid non-base64 inputs with 400', async () => {
      const invalidPayload = {
        ciphertext: 'not!base!64',
        iv: 'also!not!base64',
        salt: 'nope',
        baseVersion: 0,
      };

      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${proToken}`,
          },
          body: JSON.stringify(invalidPayload),
        },
        mockEnv
      );

      expect(res.status).toBe(400);
      const json = (await res.json()) as any;
      expect(json.error).toContain('Invalid encrypted payload');
    });

    it('enforces 512KB payload limit', async () => {
      // 520KB ciphertext exceeds 512KB limit
      const oversizedB64 = Buffer.alloc(520 * 1024, 'A').toString('base64');
      const payload = {
        ciphertext: oversizedB64,
        iv: Buffer.alloc(12, 1).toString('base64'),
        salt: Buffer.alloc(16, 2).toString('base64'),
        baseVersion: 0,
      };

      const res = await app.request(
        '/v1/sync/layout',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${proToken}`,
          },
          body: JSON.stringify(payload),
        },
        mockEnv
      );

      expect(res.status).toBe(413);
      const json = (await res.json()) as any;
      expect(json.error).toBe('Payload Too Large');
    });
  });
});

