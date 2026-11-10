import { importPKCS8, importSPKI, jwtVerify, SignJWT } from 'jose';
import nodeCrypto from 'node:crypto';

// Constant-time string comparison preventing timing attacks
export function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  return nodeCrypto.timingSafeEqual(aBuf, bBuf);
}

// SHA-256 hash of license key (we never store plain license keys in DB)
export async function hashLicenseKey(key: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(key.trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Verify Lemon Squeezy HMAC-SHA256 signature
export async function verifyLemonSqueezySignature(
  rawBody: string,
  signatureHex: string,
  secret: string
): Promise<boolean> {
  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    // Convert hex signature to Uint8Array
    const sigBytes = new Uint8Array(
      (signatureHex.match(/[\da-f]{2}/gi) || []).map((h) => parseInt(h, 16))
    );

    return await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(rawBody));
  } catch {
    return false;
  }
}

// Sign JWT for validated client instance (ES256)
export async function signLicenseJwt(
  payload: {
    sub: string; // License ID
    email: string;
    plan: string;
    instanceId: string;
  },
  privateKeyPem: string
): Promise<string> {
  const privateKey = await importPKCS8(privateKeyPem, 'ES256');
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'ES256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(privateKey);
}

// Verify client JWT token
export async function verifyClientJwt(token: string, publicKeyPem: string) {
  const publicKey = await importSPKI(publicKeyPem, 'ES256');
  const { payload } = await jwtVerify(token, publicKey);
  return payload;
}

