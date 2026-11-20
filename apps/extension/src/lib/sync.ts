import {
  API_BASE_URL,
  SyncPayload,
  SyncPayloadSchema,
} from '@slimbar/shared';
import {
  getCounters,
  getLayout,
  getLicense,
  getSettings,
  getSyncMeta,
  getSyncPassphrase,
  setCounters,
  setLayout,
  setSettings,
  setSyncMeta,
} from './storage';
import { isPro } from './license';

/**
 * Convert ArrayBuffer or Uint8Array to standard Base64 string.
 */
export function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

/**
 * Convert Base64 string to Uint8Array.
 */
export function base64ToBuffer(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Derive AES-GCM-256 key from passphrase and salt via PBKDF2 (SHA-256, 310,000 iterations).
 * The passphrase is NEVER sent to any server.
 */
export async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as any,
      iterations: 310000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt a SyncPayload object using AES-GCM-256 and PBKDF2.
 * Returns base64 ciphertext, iv, and salt.
 */
export async function encryptPayload(
  payload: SyncPayload,
  passphrase: string,
  existingSalt?: Uint8Array
): Promise<{ ciphertext: string; iv: string; salt: string }> {
  // Validate payload with Zod before encrypting
  const validated = SyncPayloadSchema.parse(payload);
  const salt = existingSalt || crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKeyFromPassphrase(passphrase, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const jsonStr = JSON.stringify(validated);
  const encoded = new TextEncoder().encode(jsonStr);

  const ctBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoded
  );

  return {
    ciphertext: bufferToBase64(ctBuffer),
    iv: bufferToBase64(iv),
    salt: bufferToBase64(salt),
  };
}

/**
 * Decrypt base64 ciphertext, iv, and salt using passphrase.
 * Returns validated SyncPayload.
 * Throws friendly error if passphrase is incorrect (integrity check fails).
 */
export async function decryptPayload(
  ciphertext: string,
  iv: string,
  salt: string,
  passphrase: string
): Promise<SyncPayload> {
  try {
    const saltBytes = base64ToBuffer(salt);
    const ivBytes = base64ToBuffer(iv);
    const ctBytes = base64ToBuffer(ciphertext);

    const key = await deriveKeyFromPassphrase(passphrase, saltBytes);

    const decryptedBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes as any },
      key,
      ctBytes as any
    );

    const decryptedStr = new TextDecoder().decode(decryptedBuffer);
    const json = JSON.parse(decryptedStr);
    return SyncPayloadSchema.parse(json);
  } catch (err: any) {
    if (
      err.name === 'OperationError' ||
      err.message?.includes('operation') ||
      err.message?.includes('tag')
    ) {
      throw new Error('Incorrect sync passphrase or corrupted data');
    }
    throw err;
  }
}

/**
 * Construct local SyncPayload from current storage.
 */
export async function buildLocalSyncPayload(): Promise<SyncPayload> {
  const [layout, settings, counters, meta] = await Promise.all([
    getLayout(),
    getSettings(),
    getCounters(),
    getSyncMeta(),
  ]);

  const now = Date.now();
  const layoutUpdatedAt = meta.layoutUpdatedAt || now;
  const settingsUpdatedAt = meta.settingsUpdatedAt || now;
  const countersUpdatedAt = meta.countersUpdatedAt || now;

  return {
    version: 1,
    updatedAt: Math.max(layoutUpdatedAt, settingsUpdatedAt, countersUpdatedAt),
    layout: {
      data: layout,
      updatedAt: layoutUpdatedAt,
    },
    settings: {
      data: settings,
      updatedAt: settingsUpdatedAt,
    },
    counters: {
      data: counters,
      updatedAt: countersUpdatedAt,
    },
  };
}

/**
 * Merge local and remote payloads per section using last-write-wins (by updatedAt).
 */
export function mergeSyncPayloads(
  local: SyncPayload,
  remote: SyncPayload
): {
  merged: SyncPayload;
  hasLocalChangesToUpload: boolean;
  updatedLocalSections: Array<'layout' | 'settings' | 'counters'>;
} {
  const merged: SyncPayload = {
    version: Math.max(local.version || 1, remote.version || 1),
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  };

  let hasLocalChangesToUpload = false;
  const updatedLocalSections: Array<'layout' | 'settings' | 'counters'> = [];

  // 1. Layout section
  if (!remote.layout && local.layout) {
    merged.layout = local.layout;
    hasLocalChangesToUpload = true;
  } else if (remote.layout && !local.layout) {
    merged.layout = remote.layout;
    updatedLocalSections.push('layout');
  } else if (remote.layout && local.layout) {
    if (local.layout.updatedAt > remote.layout.updatedAt) {
      merged.layout = local.layout;
      hasLocalChangesToUpload = true;
    } else {
      merged.layout = remote.layout;
      if (remote.layout.updatedAt > local.layout.updatedAt) {
        updatedLocalSections.push('layout');
      }
    }
  }

  // 2. Settings section
  if (!remote.settings && local.settings) {
    merged.settings = local.settings;
    hasLocalChangesToUpload = true;
  } else if (remote.settings && !local.settings) {
    merged.settings = remote.settings;
    updatedLocalSections.push('settings');
  } else if (remote.settings && local.settings) {
    if (local.settings.updatedAt > remote.settings.updatedAt) {
      merged.settings = local.settings;
      hasLocalChangesToUpload = true;
    } else {
      merged.settings = remote.settings;
      if (remote.settings.updatedAt > local.settings.updatedAt) {
        updatedLocalSections.push('settings');
      }
    }
  }

  // 3. Counters section
  if (!remote.counters && local.counters) {
    merged.counters = local.counters;
    hasLocalChangesToUpload = true;
  } else if (remote.counters && !local.counters) {
    merged.counters = remote.counters;
    updatedLocalSections.push('counters');
  } else if (remote.counters && local.counters) {
    if (local.counters.updatedAt > remote.counters.updatedAt) {
      merged.counters = local.counters;
      hasLocalChangesToUpload = true;
    } else {
      merged.counters = remote.counters;
      if (remote.counters.updatedAt > local.counters.updatedAt) {
        updatedLocalSections.push('counters');
      }
    }
  }

  return { merged, hasLocalChangesToUpload, updatedLocalSections };
}

/**
 * Perform a full End-to-End Encrypted sync run.
 * - Downloads remote blob
 * - Decrypts with passphrase
 * - Merges with local changes using last-write-wins per section
 * - On 409 conflict: downloads, merges, and retries once
 * - Uploads merged changes if local state was newer or forced
 */
export async function syncLayout(options?: {
  forceUpload?: boolean;
}): Promise<{ ok: boolean; status?: string; error?: string }> {
  // 1. Pro License check
  const pro = await isPro('cloud_sync');
  if (!pro) {
    await setSyncMeta({
      lastSyncStatus: 'error',
      lastSyncError: 'Pro license required for cloud sync',
    });
    return { ok: false, error: 'Pro license required for cloud sync' };
  }

  // 2. Active license token
  const license = await getLicense();
  if (!license.token) {
    await setSyncMeta({
      lastSyncStatus: 'error',
      lastSyncError: 'No active license token',
    });
    return { ok: false, error: 'No active license token' };
  }

  // 3. Sync Passphrase check
  const passphrase = await getSyncPassphrase();
  if (!passphrase) {
    await setSyncMeta({
      lastSyncStatus: 'error',
      lastSyncError: 'No sync passphrase configured',
    });
    return { ok: false, error: 'No sync passphrase configured' };
  }

  await setSyncMeta({ lastSyncStatus: 'syncing', lastSyncError: null });

  try {
    const localPayload = await buildLocalSyncPayload();

    // 4. Download remote blob
    const res = await fetch(`${API_BASE_URL}/sync/layout`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${license.token}`,
      },
    });

    if (res.status === 401 || res.status === 403) {
      const err = 'License unauthorized for cloud sync';
      await setSyncMeta({ lastSyncStatus: 'error', lastSyncError: err });
      return { ok: false, error: err };
    }

    if (!res.ok) {
      const err = `Failed to fetch cloud sync: HTTP ${res.status}`;
      await setSyncMeta({ lastSyncStatus: 'error', lastSyncError: err });
      return { ok: false, error: err };
    }

    const { blob } = await res.json();

    // 5. Initial sync (no remote blob yet)
    if (!blob) {
      const encrypted = await encryptPayload(localPayload, passphrase);
      const putRes = await fetch(`${API_BASE_URL}/sync/layout`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${license.token}`,
        },
        body: JSON.stringify({
          ...encrypted,
          baseVersion: 0,
        }),
      });

      if (!putRes.ok) {
        const err = `Initial upload failed: HTTP ${putRes.status}`;
        await setSyncMeta({ lastSyncStatus: 'error', lastSyncError: err });
        return { ok: false, error: err };
      }

      const putData = await putRes.json();
      await setSyncMeta({
        lastSyncedAt: Date.now(),
        lastSyncStatus: 'synced',
        lastSyncError: null,
        remoteVersion: putData.version || 1,
      });

      return { ok: true, status: 'initial_upload_complete' };
    }

    // 6. Decrypt remote blob
    const remotePayload = await decryptPayload(
      blob.ciphertext,
      blob.iv,
      blob.salt,
      passphrase
    );

    // 7. Merge local and remote
    const { merged, hasLocalChangesToUpload, updatedLocalSections } =
      mergeSyncPayloads(localPayload, remotePayload);

    // Apply remote updates to local storage (never overwriting newer local sections)
    if (updatedLocalSections.includes('layout') && merged.layout) {
      await setLayout(merged.layout.data);
    }
    if (updatedLocalSections.includes('settings') && merged.settings) {
      await setSettings(merged.settings.data);
    }
    if (updatedLocalSections.includes('counters') && merged.counters) {
      await setCounters(merged.counters.data as any);
    }

    // 8. Upload merged result if local has newer data or upload forced
    if (hasLocalChangesToUpload || options?.forceUpload) {
      const saltBytes = base64ToBuffer(blob.salt);
      const encrypted = await encryptPayload(merged, passphrase, saltBytes);

      let putRes = await fetch(`${API_BASE_URL}/sync/layout`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${license.token}`,
        },
        body: JSON.stringify({
          ...encrypted,
          baseVersion: blob.version,
        }),
      });

      // 9. On version conflict (HTTP 409): download, merge, retry once!
      if (putRes.status === 409) {
        const retryGet = await fetch(`${API_BASE_URL}/sync/layout`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${license.token}` },
        });

        if (retryGet.ok) {
          const freshData = await retryGet.json();
          if (freshData.blob) {
            const freshRemotePayload = await decryptPayload(
              freshData.blob.ciphertext,
              freshData.blob.iv,
              freshData.blob.salt,
              passphrase
            );

            const retryMerge = mergeSyncPayloads(merged, freshRemotePayload);

            if (retryMerge.updatedLocalSections.includes('layout') && retryMerge.merged.layout) {
              await setLayout(retryMerge.merged.layout.data);
            }
            if (retryMerge.updatedLocalSections.includes('settings') && retryMerge.merged.settings) {
              await setSettings(retryMerge.merged.settings.data);
            }
            if (retryMerge.updatedLocalSections.includes('counters') && retryMerge.merged.counters) {
              await setCounters(retryMerge.merged.counters.data as any);
            }

            const freshEncrypted = await encryptPayload(retryMerge.merged, passphrase);
            putRes = await fetch(`${API_BASE_URL}/sync/layout`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${license.token}`,
              },
              body: JSON.stringify({
                ...freshEncrypted,
                baseVersion: freshData.blob.version,
              }),
            });
          }
        }
      }

      if (!putRes.ok) {
        const err = `Sync upload failed: HTTP ${putRes.status}`;
        await setSyncMeta({ lastSyncStatus: 'error', lastSyncError: err });
        return { ok: false, error: err };
      }

      const putData = await putRes.json();
      await setSyncMeta({
        lastSyncedAt: Date.now(),
        lastSyncStatus: 'synced',
        lastSyncError: null,
        remoteVersion: putData.version || blob.version + 1,
      });

      return { ok: true, status: 'synced_and_uploaded' };
    }

    // No local changes needed to upload; remote updates absorbed cleanly
    await setSyncMeta({
      lastSyncedAt: Date.now(),
      lastSyncStatus: 'synced',
      lastSyncError: null,
      remoteVersion: blob.version,
    });

    return { ok: true, status: 'synced' };
  } catch (err: any) {
    const errorMsg = err?.message || 'Sync operation failed';
    await setSyncMeta({
      lastSyncStatus: 'error',
      lastSyncError: errorMsg,
    });
    return { ok: false, error: errorMsg };
  }
}
