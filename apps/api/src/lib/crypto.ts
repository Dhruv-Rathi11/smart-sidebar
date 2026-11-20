import { importPKCS8, importSPKI, jwtVerify, SignJWT } from 'jose';

// Crockford Base32 alphabet (excludes I, L, O, U)
const CROCKFORD_BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/**
 * Generate a license key formatted as SLIM-XXXX-XXXX-XXXX-XXXX
 * using Crockford base32 and crypto.getRandomValues.
 */
export function generateLicenseKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let chars = '';
  for (let i = 0; i < 16; i++) {
    // 256 is an exact multiple of 32 (256 / 32 = 8), so % 32 is strictly uniform without bias
    chars += CROCKFORD_BASE32[bytes[i]! % 32];
  }
  return `SLIM-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

/**
 * Compute SHA-256 hash in 64-character lowercase hexadecimal representation.
 */
export async function sha256Hex(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data.trim()) : data;
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Constant-time comparison preventing timing attacks for strings or Uint8Arrays.
 */
export function timingSafeEqual(a: string | Uint8Array, b: string | Uint8Array): boolean {
  const aBytes = typeof a === 'string' ? new TextEncoder().encode(a) : a;
  const bBytes = typeof b === 'string' ? new TextEncoder().encode(b) : b;
  if (aBytes.length !== bBytes.length) return false;
  let mismatch = 0;
  for (let i = 0; i < aBytes.length; i++) {
    mismatch |= aBytes[i]! ^ bBytes[i]!;
  }
  return mismatch === 0;
}

// Aliases for backward compatibility
export const hashLicenseKey = (key: string) => sha256Hex(key);
export const timingSafeEqualString = (a: string, b: string) => timingSafeEqual(a, b);

// Compute HMAC-SHA256 in lowercase hexadecimal string representation
export async function computeHmacSha256Hex(data: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signatureBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  const hashArray = Array.from(new Uint8Array(signatureBuf));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Verify Lemon Squeezy HMAC-SHA256 signature in constant time
export async function verifyLemonSqueezySignature(
  rawBody: string,
  signatureHex: string,
  secret: string
): Promise<boolean> {
  try {
    if (!signatureHex || !secret) return false;
    const expectedHex = await computeHmacSha256Hex(rawBody, secret);
    return timingSafeEqual(expectedHex.toLowerCase(), signatureHex.trim().toLowerCase());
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

// Embedded ES256 Public Key (SPKI PEM)
export const SLIMBAR_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE00d5H82SotQk70jdvDaEgjJpi9fw
qPAx5llJMytVf0ZWZN92v4UMtR5fzch3RNhSxWMNpzb03BgP4xFNkTjiSg==
-----END PUBLIC KEY-----`;

// Verify client JWT token
export async function verifyClientJwt(token: string, publicKeyPem?: string) {
  const pem = publicKeyPem || SLIMBAR_PUBLIC_KEY_PEM;
  const publicKey = await importSPKI(pem, 'ES256');
  const { payload } = await jwtVerify(token, publicKey);
  return payload;
}
