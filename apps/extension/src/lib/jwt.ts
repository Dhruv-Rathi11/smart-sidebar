import { jwtVerify, importSPKI } from 'jose';

// Public key for verifying SlimBar Pro tokens (ES256)
// In production, this matches the public key counterpart of the private key stored in Cloudflare Worker secrets.
export const SLIMBAR_PUBLIC_KEY_PEM = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE7p99e46a78cde5fe7d967520e588
c8bc7bfbe4889c3683a58b9015bcda6a60e86b4ef8fa90e2f9d6c7b741001594
db14f369f2ea3ec18a7c64c74f5145b41052
-----END PUBLIC KEY-----`;

export interface SlimBarJwtPayload {
  sub: string; // License ID
  email: string;
  plan: 'monthly' | 'yearly' | 'lifetime';
  instanceId: string;
  exp: number;
}

export async function verifyLicenseToken(token: string): Promise<SlimBarJwtPayload | null> {
  try {
    const publicKey = await importSPKI(SLIMBAR_PUBLIC_KEY_PEM, 'ES256');
    const { payload } = await jwtVerify(token, publicKey);
    return payload as unknown as SlimBarJwtPayload;
  } catch (err) {
    return null;
  }
}

