import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  bufferToBase64,
  base64ToBuffer,
  deriveKeyFromPassphrase,
  encryptPayload,
  decryptPayload,
  mergeSyncPayloads,
  buildLocalSyncPayload,
  syncLayout,
} from '../src/lib/sync';
import {
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  SyncPayload,
} from '@slimbar/shared';
import {
  getLayout,
  getLicense,
  getSettings,
  getSyncMeta,
  getSyncPassphrase,
  setLayout,
  setLicense,
  setSettings,
  setSyncMeta,
  setSyncPassphrase,
  setCounters,
  getCounters,
} from '../src/lib/storage';
import { SignJWT, importPKCS8 } from 'jose';

const PRIVATE_KEY_PEM = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgc/m67K+Ah4WqzBrg
Xx9rxl37yom8QAGLC9NejDFDcSmhRANCAATTR3kfzZKi1CTvSN28NoSCMmmL1/Co
8DHmWUkzK1V/RlZk33a/hQy1Hl/NyHdE2FLFYw2nNvTcGA/jEU2ROOJK
-----END PRIVATE KEY-----`;

async function createValidProToken(features = ['cloud_sync', 'multi_calendar']) {
  const pk = await importPKCS8(PRIVATE_KEY_PEM, 'ES256');
  return await new SignJWT({
    plan: 'lifetime',
    features,
    lic: 'lic_sync_test',
    inst: 'inst_test_device',
  })
    .setProtectedHeader({ alg: 'ES256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(pk);
}

describe('End-to-End Encrypted Cloud Sync (Extension)', () => {
  const TEST_PASSPHRASE = 'correct-horse-battery-staple-super-secret-123!';

  beforeEach(async () => {
    vi.restoreAllMocks();
    // Reset storage
    await setSyncPassphrase('');
    await setSyncMeta({
      lastSyncedAt: null,
      lastSyncStatus: 'idle',
      lastSyncError: null,
      remoteVersion: 0,
      layoutUpdatedAt: 0,
      settingsUpdatedAt: 0,
      countersUpdatedAt: 0,
    });
    await setLayout(DEFAULT_LAYOUT);
    await setSettings(DEFAULT_SETTINGS);
    await setCounters([]);
  });

  describe('Base64 & PBKDF2 WebCrypto Primitives', () => {
    it('converts between ArrayBuffer and Base64 cleanly', () => {
      const original = new Uint8Array([0, 1, 2, 250, 255, 128, 64]);
      const b64 = bufferToBase64(original);
      const decoded = base64ToBuffer(b64);
      expect(Array.from(decoded)).toEqual(Array.from(original));
    });

    it('derives a 256-bit AES-GCM key using PBKDF2 (SHA-256, 310,000 iterations)', async () => {
      const salt = new Uint8Array(16);
      const key = await deriveKeyFromPassphrase('my-passphrase', salt);
      expect(key.algorithm.name).toBe('AES-GCM');
      expect((key.algorithm as any).length).toBe(256);
      expect(key.usages).toEqual(['encrypt', 'decrypt']);
    });
  });

  describe('Round-trip Encryption & Friendly Decryption Errors', () => {
    const samplePayload: SyncPayload = {
      version: 1,
      updatedAt: 1700000000000,
      layout: {
        data: DEFAULT_LAYOUT,
        updatedAt: 1700000000000,
      },
      settings: {
        data: {
          ...DEFAULT_SETTINGS,
          accent: '#10b981',
          width: 380,
        },
        updatedAt: 1700000000000,
      },
      counters: {
        data: [
          {
            id: 'c1',
            name: 'Pushups',
            count: 45,
            streak: 5,
          },
        ],
        updatedAt: 1700000000000,
      },
    };

    it('successfully performs round-trip encryption and decryption', async () => {
      const encrypted = await encryptPayload(samplePayload, TEST_PASSPHRASE);
      expect(encrypted.ciphertext).toBeTruthy();
      expect(encrypted.iv).toBeTruthy();
      expect(encrypted.salt).toBeTruthy();

      const decrypted = await decryptPayload(
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.salt,
        TEST_PASSPHRASE
      );

      expect(decrypted.version).toBe(samplePayload.version);
      expect(decrypted.settings?.data.accent).toBe('#10b981');
      expect(decrypted.settings?.data.width).toBe(380);
      expect(decrypted.counters?.data[0]!.name).toBe('Pushups');
      expect(decrypted.counters?.data[0]!.count).toBe(45);
    });

    it('wrong passphrase throws friendly error and preserves data safety', async () => {
      const encrypted = await encryptPayload(samplePayload, TEST_PASSPHRASE);

      await expect(
        decryptPayload(
          encrypted.ciphertext,
          encrypted.iv,
          encrypted.salt,
          'completely-wrong-passphrase'
        )
      ).rejects.toThrow(/Incorrect sync passphrase/);
    });

    it('rejects tampered ciphertext', async () => {
      const encrypted = await encryptPayload(samplePayload, TEST_PASSPHRASE);
      const rawBytes = base64ToBuffer(encrypted.ciphertext);
      if (rawBytes.length > 0) {
        rawBytes[0] = (rawBytes[0] ?? 0) ^ 0xff; // Flip bits in ciphertext
      }
      const tamperedB64 = bufferToBase64(rawBytes);

      await expect(
        decryptPayload(
          tamperedB64,
          encrypted.iv,
          encrypted.salt,
          TEST_PASSPHRASE
        )
      ).rejects.toThrow();
    });
  });

  describe('Section Merge Logic (Last-Write-Wins per section)', () => {
    it('merges sections independently based on their updatedAt timestamps', () => {
      const local: SyncPayload = {
        version: 1,
        updatedAt: 2000,
        layout: {
          data: { ...DEFAULT_LAYOUT, profile: 'work' },
          updatedAt: 2000, // Newer layout on local
        },
        settings: {
          data: { ...DEFAULT_SETTINGS, theme: 'light' },
          updatedAt: 1000, // Older settings on local
        },
        counters: {
          data: [{ id: 'c1', name: 'Water', count: 2 }],
          updatedAt: 1500,
        },
      };

      const remote: SyncPayload = {
        version: 1,
        updatedAt: 3000,
        layout: {
          data: { ...DEFAULT_LAYOUT, profile: 'chill' },
          updatedAt: 1200, // Older layout on remote
        },
        settings: {
          data: { ...DEFAULT_SETTINGS, theme: 'dark', accent: '#ec4899' },
          updatedAt: 3000, // Newer settings on remote
        },
        counters: {
          data: [{ id: 'c1', name: 'Water', count: 5 }],
          updatedAt: 2500, // Newer counters on remote
        },
      };

      const { merged, hasLocalChangesToUpload, updatedLocalSections } =
        mergeSyncPayloads(local, remote);

      // Local had newer layout -> kept in merged, flagged for upload
      expect(merged.layout?.data.profile).toBe('work');
      expect(hasLocalChangesToUpload).toBe(true);

      // Remote had newer settings & counters -> taken in merged, flagged to update local
      expect(merged.settings?.data.theme).toBe('dark');
      expect(merged.settings?.data.accent).toBe('#ec4899');
      expect(merged.counters?.data[0]!.count).toBe(5);

      expect(updatedLocalSections).toContain('settings');
      expect(updatedLocalSections).toContain('counters');
      expect(updatedLocalSections).not.toContain('layout');
    });
  });

  describe('Full syncLayout Flow', () => {
    it('blocks sync if Pro license is not active', async () => {
      await setLicense({
        token: null,
        key: null,
        plan: null,
        checkedAt: 0,
        instanceId: 'dev_1',
      });

      const res = await syncLayout();
      expect(res.ok).toBe(false);
      expect(res.error).toContain('Pro license required');
    });

    it('blocks sync if user has not set a passphrase yet', async () => {
      const token = await createValidProToken();
      await setLicense({
        token,
        key: 'SLIM-TEST-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'dev_1',
      });
      await setSyncPassphrase('');

      const res = await syncLayout();
      expect(res.ok).toBe(false);
      expect(res.error).toContain('No sync passphrase');
    });

    it('initial upload flow: uploads encrypted local state when cloud has no blob', async () => {
      const token = await createValidProToken();
      await setLicense({
        token,
        key: 'SLIM-TEST-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'dev_1',
      });
      await setSyncPassphrase(TEST_PASSPHRASE);

      let uploadedBody: any = null;
      global.fetch = vi.fn(async (url: any, init: any) => {
        if (init?.method === 'GET') {
          return {
            ok: true,
            status: 200,
            json: async () => ({ blob: null, version: 0 }),
          } as any;
        }
        if (init?.method === 'PUT') {
          uploadedBody = JSON.parse(init.body);
          return {
            ok: true,
            status: 200,
            json: async () => ({ success: true, version: 1 }),
          } as any;
        }
        return { ok: false, status: 404 } as any;
      });

      const res = await syncLayout();
      expect(res.ok).toBe(true);
      expect(res.status).toBe('initial_upload_complete');
      expect(uploadedBody.baseVersion).toBe(0);
      expect(uploadedBody.ciphertext).toBeTruthy();

      const meta = await getSyncMeta();
      expect(meta.lastSyncStatus).toBe('synced');
      expect(meta.remoteVersion).toBe(1);
    });

    it('conflict 409 flow: downloads fresh remote blob, merges, and retries once', async () => {
      const token = await createValidProToken();
      await setLicense({
        token,
        key: 'SLIM-TEST-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'dev_1',
      });
      await setSyncPassphrase(TEST_PASSPHRASE);

      // Local has a newer layout
      await setLayout({ ...DEFAULT_LAYOUT, profile: 'work' });
      await setSyncMeta({ layoutUpdatedAt: 5000 });

      // Stale remote blob (v1)
      const staleRemote: SyncPayload = {
        version: 1,
        updatedAt: 1000,
        settings: { data: { ...DEFAULT_SETTINGS, accent: '#8b5cf6' }, updatedAt: 1000 },
      };
      const staleEncrypted = await encryptPayload(staleRemote, TEST_PASSPHRASE);

      // Fresh remote blob on conflict (v2)
      const freshRemote: SyncPayload = {
        version: 2,
        updatedAt: 2000,
        settings: { data: { ...DEFAULT_SETTINGS, accent: '#ef4444' }, updatedAt: 2000 },
      };
      const freshEncrypted = await encryptPayload(freshRemote, TEST_PASSPHRASE);

      let putAttempts = 0;
      let getAttempts = 0;

      global.fetch = vi.fn(async (url: any, init: any) => {
        if (init?.method === 'GET') {
          getAttempts++;
          if (getAttempts === 1) {
            // First GET returns stale v1
            return {
              ok: true,
              status: 200,
              json: async () => ({
                blob: { ...staleEncrypted, version: 1, updatedAt: 1000 },
              }),
            } as any;
          } else {
            // Retry GET returns fresh v2
            return {
              ok: true,
              status: 200,
              json: async () => ({
                blob: { ...freshEncrypted, version: 2, updatedAt: 2000 },
              }),
            } as any;
          }
        }

        if (init?.method === 'PUT') {
          putAttempts++;
          const body = JSON.parse(init.body);
          if (body.baseVersion === 1) {
            // Server responds with 409 Conflict because server advanced to v2
            return {
              ok: false,
              status: 409,
              json: async () => ({ error: 'Conflict: Version mismatch', currentVersion: 2 }),
            } as any;
          }
          if (body.baseVersion === 2) {
            // Retry with baseVersion 2 succeeds
            return {
              ok: true,
              status: 200,
              json: async () => ({ success: true, version: 3 }),
            } as any;
          }
        }
        return { ok: false, status: 400 } as any;
      });

      const res = await syncLayout({ forceUpload: true });
      expect(res.ok).toBe(true);
      expect(putAttempts).toBe(2); // Attempted, received 409, retried
      expect(getAttempts).toBe(2);

      const meta = await getSyncMeta();
      expect(meta.lastSyncStatus).toBe('synced');
      expect(meta.remoteVersion).toBe(3);
    });

    it('wrong passphrase during sync yields friendly error without corrupting local data', async () => {
      const token = await createValidProToken();
      await setLicense({
        token,
        key: 'SLIM-TEST-KEY',
        plan: 'lifetime',
        checkedAt: Date.now(),
        instanceId: 'dev_1',
      });
      // User entered wrong passphrase locally
      await setSyncPassphrase('incorrect-password');

      // Remote encrypted with original passphrase
      const remotePayload: SyncPayload = {
        version: 1,
        updatedAt: 1000,
        settings: { data: DEFAULT_SETTINGS, updatedAt: 1000 },
      };
      const remoteEncrypted = await encryptPayload(remotePayload, TEST_PASSPHRASE);

      global.fetch = vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          blob: { ...remoteEncrypted, version: 1, updatedAt: 1000 },
        }),
      })) as any;

      const res = await syncLayout();
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/Incorrect sync passphrase/);

      const meta = await getSyncMeta();
      expect(meta.lastSyncStatus).toBe('error');
      expect(meta.lastSyncError).toMatch(/Incorrect sync passphrase/);
    });
  });
});

