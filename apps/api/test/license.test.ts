import { describe, it, expect, beforeEach } from 'vitest';
import app from '../src/index';
import { generateLicenseKey, sha256Hex } from '../src/lib/crypto';
import { importSPKI, jwtVerify } from 'jose';

const PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgc/m67K+Ah4WqzBrg
Xx9rxl37yom8QAGLC9NejDFDcSmhRANCAATTR3kfzZKi1CTvSN28NoSCMmmL1/Co
8DHmWUkzK1V/RlZk33a/hQy1Hl/NyHdE2FLFYw2nNvTcGA/jEU2ROOJK
-----END PRIVATE KEY-----`;

const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE00d5H82SotQk70jdvDaEgjJpi9fw
qPAx5llJMytVf0ZWZN92v4UMtR5fzch3RNhSxWMNpzb03BgP4xFNkTjiSg==
-----END PUBLIC KEY-----`;

function createMockD1() {
  const tables = {
    licenses: [] as any[],
    activations: [] as any[],
  };

  return {
    tables,
    prepare(sql: string) {
      let params: any[] = [];
      return {
        bind(...args: any[]) {
          params = args;
          return this;
        },
        async run() {
          const s = sql.trim().toLowerCase();

          // INSERT INTO activations
          if (s.startsWith('insert into activations')) {
            const [id, license_id, instance_id, name, created_at, last_seen_at] = params;
            tables.activations.push({
              id,
              license_id,
              instance_id,
              name,
              created_at,
              last_seen_at,
            });
            return { success: true, meta: { changes: 1 } };
          }

          // UPDATE activations
          if (s.startsWith('update activations') && s.includes('last_seen_at')) {
            if (s.includes('name = ?')) {
              const [last_seen_at, name, id] = params;
              const act = tables.activations.find((a) => a.id === id);
              if (act) {
                act.last_seen_at = last_seen_at;
                act.name = name;
              }
            } else {
              const [last_seen_at, id] = params;
              const act = tables.activations.find((a) => a.id === id);
              if (act) {
                act.last_seen_at = last_seen_at;
              }
            }
            return { success: true, meta: { changes: 1 } };
          }

          // DELETE FROM activations
          if (s.startsWith('delete from activations')) {
            const [licId, instId] = params;
            const initialLen = tables.activations.length;
            tables.activations = tables.activations.filter(
              (a) => !(a.license_id === licId && a.instance_id === instId)
            );
            return { success: true, meta: { changes: initialLen - tables.activations.length } };
          }

          return { success: true, meta: { changes: 0 } };
        },
        async first<T = any>() {
          const s = sql.trim().toLowerCase();

          // SELECT * FROM licenses WHERE key_hash = ?
          if (s.includes('from licenses where key_hash = ?')) {
            const [hash] = params;
            return (tables.licenses.find((l) => l.key_hash === hash) || null) as T;
          }

          // SELECT id FROM licenses WHERE key_hash = ?
          if (s.includes('select id from licenses where key_hash = ?')) {
            const [hash] = params;
            const item = tables.licenses.find((l) => l.key_hash === hash);
            return (item ? { id: item.id } : null) as T;
          }

          // SELECT id FROM activations WHERE license_id = ? AND instance_id = ?
          if (s.includes('from activations where license_id = ? and instance_id = ?')) {
            const [licId, instId] = params;
            const item = tables.activations.find(
              (a) => a.license_id === licId && a.instance_id === instId
            );
            return (item || null) as T;
          }

          return null as T;
        },
        async all<T = any>() {
          const s = sql.trim().toLowerCase();

          // SELECT id, instance_id FROM activations WHERE license_id = ?
          if (s.includes('from activations where license_id = ?')) {
            const [licId] = params;
            const matches = tables.activations.filter((a) => a.license_id === licId);
            return { results: matches as unknown as T[], success: true };
          }

          return { results: [] as unknown as T[], success: true };
        },
      };
    },
  };
}

describe('License Routes (/v1/license)', () => {
  let mockDb: ReturnType<typeof createMockD1>;
  let env: any;
  let testKey: string;
  let testHash: string;

  beforeEach(async () => {
    mockDb = createMockD1();
    testKey = generateLicenseKey();
    testHash = await sha256Hex(testKey);

    // Seed an active lifetime license
    mockDb.tables.licenses.push({
      id: 'lic_active_123',
      key_hash: testHash,
      email: 'pro@slimbar.dev',
      plan: 'lifetime',
      status: 'active',
      ls_order_id: 'ord_1',
      ls_subscription_id: null,
      expires_at: null,
      max_devices: 3,
      created_at: Date.now(),
    });

    env = {
      DB: mockDb,
      JWT_PRIVATE_KEY: PRIVATE_KEY,
      JWT_PUBLIC_KEY: PUBLIC_KEY,
      ALLOWED_ORIGINS: 'http://localhost:4321',
      PUBLIC_WEB_URL: 'http://localhost:4321',
    };
  });

  it('activates a license and returns an ES256 JWT verifiable with public key', async () => {
    const instanceId = '123e4567-e89b-12d3-a456-426614174000';
    const res = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: testKey,
          instanceId,
          instanceName: 'MacBook Pro Chrome',
        }),
      },
      env
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    expect(data.plan).toBe('lifetime');
    expect(typeof data.token).toBe('string');

    // Verify token with ES256 public key
    const spki = await importSPKI(PUBLIC_KEY, 'ES256');
    const { payload } = await jwtVerify(data.token, spki);
    expect((payload as any).lic).toBe('lic_active_123');
    expect((payload as any).inst).toBe(instanceId);
    expect((payload as any).plan).toBe('lifetime');
    expect(Array.isArray((payload as any).features)).toBe(true);

    // Verify activation stored in DB
    expect(mockDb.tables.activations).toHaveLength(1);
    expect(mockDb.tables.activations[0]!.instance_id).toBe(instanceId);
  });

  it('enforces max_devices: allows up to 3 devices and rejects the 4th device', async () => {
    const inst1 = '123e4567-e89b-12d3-a456-426614174001';
    const inst2 = '123e4567-e89b-12d3-a456-426614174002';
    const inst3 = '123e4567-e89b-12d3-a456-426614174003';
    const inst4 = '123e4567-e89b-12d3-a456-426614174004';

    // Device 1
    const res1 = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst1, instanceName: 'Device 1' }),
      },
      env
    );
    expect(res1.status).toBe(200);

    // Device 2
    const res2 = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst2, instanceName: 'Device 2' }),
      },
      env
    );
    expect(res2.status).toBe(200);

    // Device 3
    const res3 = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst3, instanceName: 'Device 3' }),
      },
      env
    );
    expect(res3.status).toBe(200);
    expect(mockDb.tables.activations).toHaveLength(3);

    // Device 4 -> rejected!
    const res4 = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst4, instanceName: 'Device 4' }),
      },
      env
    );
    expect(res4.status).toBe(403);
    const err4 = (await res4.json()) as any;
    expect(err4.error).toContain('Device limit reached');
  });

  it('rejects expired, refunded, or non-existent license keys with uniform vague error', async () => {
    const instId = '123e4567-e89b-12d3-a456-426614174000';

    // 1. Non-existent key
    const randomKey = generateLicenseKey();
    const resUnknown = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: randomKey, instanceId: instId, instanceName: 'Test' }),
      },
      env
    );
    expect(resUnknown.status).toBe(401);
    expect(((await resUnknown.json()) as any).error).toBe('Invalid license');

    // 2. Refunded key
    const refundedKey = generateLicenseKey();
    const refundedHash = await sha256Hex(refundedKey);
    mockDb.tables.licenses.push({
      id: 'lic_ref',
      key_hash: refundedHash,
      email: 'ref@test.com',
      plan: 'lifetime',
      status: 'refunded',
      max_devices: 3,
      created_at: Date.now(),
    });

    const resRef = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: refundedKey, instanceId: instId, instanceName: 'Test' }),
      },
      env
    );
    expect(resRef.status).toBe(401);
    expect(((await resRef.json()) as any).error).toBe('Invalid license');

    // 3. Expired key (past expires_at)
    const expiredKey = generateLicenseKey();
    const expiredHash = await sha256Hex(expiredKey);
    mockDb.tables.licenses.push({
      id: 'lic_exp',
      key_hash: expiredHash,
      email: 'exp@test.com',
      plan: 'monthly',
      status: 'active',
      expires_at: Date.now() - 10000, // expired 10s ago
      max_devices: 3,
      created_at: Date.now() - 32 * 86400000,
    });

    const resExp = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: expiredKey, instanceId: instId, instanceName: 'Test' }),
      },
      env
    );
    expect(resExp.status).toBe(401);
    expect(((await resExp.json()) as any).error).toBe('Invalid license');
  });

  it('validates and refreshes token for an activated instance', async () => {
    const instId = '123e4567-e89b-12d3-a456-426614174000';

    // First activate
    await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: instId, instanceName: 'PC' }),
      },
      env
    );

    // Call /v1/license/validate { key, instanceId }
    const resVal = await app.request(
      '/v1/license/validate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: instId }),
      },
      env
    );

    expect(resVal.status).toBe(200);
    const dataVal = (await resVal.json()) as any;
    expect(dataVal.plan).toBe('lifetime');
    expect(typeof dataVal.token).toBe('string');

    // Calling validate with non-activated device fails
    const otherInst = '123e4567-e89b-12d3-a456-426614174999';
    const resFail = await app.request(
      '/v1/license/validate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: otherInst }),
      },
      env
    );
    expect(resFail.status).toBe(401);
    expect(((await resFail.json()) as any).error).toBe('Invalid license');
  });

  it('deactivates an instance and frees up an activation slot', async () => {
    const inst1 = '123e4567-e89b-12d3-a456-426614174001';
    const inst2 = '123e4567-e89b-12d3-a456-426614174002';
    const inst3 = '123e4567-e89b-12d3-a456-426614174003';
    const inst4 = '123e4567-e89b-12d3-a456-426614174004';

    // Fill all 3 slots
    await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst1, instanceName: 'Device 1' }),
      },
      env
    );
    await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst2, instanceName: 'Device 2' }),
      },
      env
    );
    await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst3, instanceName: 'Device 3' }),
      },
      env
    );

    // 4th fails
    const resFail = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst4, instanceName: 'Device 4' }),
      },
      env
    );
    expect(resFail.status).toBe(403);

    // Deactivate Device 1
    const resDeact = await app.request(
      '/v1/license/deactivate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst1 }),
      },
      env
    );
    expect(resDeact.status).toBe(200);
    expect(mockDb.tables.activations).toHaveLength(2);

    // Now Device 4 can activate successfully!
    const resSuccess = await app.request(
      '/v1/license/activate',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: testKey, instanceId: inst4, instanceName: 'Device 4' }),
      },
      env
    );
    expect(resSuccess.status).toBe(200);
    expect(mockDb.tables.activations).toHaveLength(3);
  });
});

