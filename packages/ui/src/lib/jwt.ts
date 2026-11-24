import { jwtVerify, importSPKI } from 'jose';
import { SLIMBAR_PUBLIC_KEY_PEM, SlimBarTokenPayload, verifyTokenSignature } from './license';

export { SLIMBAR_PUBLIC_KEY_PEM };
export type SlimBarJwtPayload = SlimBarTokenPayload;

export async function verifyLicenseToken(token: string): Promise<SlimBarJwtPayload | null> {
  return await verifyTokenSignature(token);
}
