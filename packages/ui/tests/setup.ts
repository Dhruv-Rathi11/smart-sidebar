import { vi } from 'vitest';

// Fix jsdom TextEncoder / Uint8Array realm mismatch with Node's global.Uint8Array for jose
const NodeUint8Array = globalThis.Uint8Array;
const NodeTextEncoder = globalThis.TextEncoder;

class FixedTextEncoder extends NodeTextEncoder {
  // @ts-expect-error Node/JSDOM Uint8Array realm bridging
  encode(input?: string): Uint8Array {
    const raw = super.encode(input);
    return new NodeUint8Array(raw.buffer, raw.byteOffset, raw.byteLength) as any;
  }
}

globalThis.TextEncoder = FixedTextEncoder as any;
globalThis.Uint8Array = NodeUint8Array;

if (typeof window !== 'undefined') {
  (window as any).TextEncoder = FixedTextEncoder;
  (window as any).Uint8Array = NodeUint8Array;
}

if (typeof globalThis.fetch === 'undefined') {
  globalThis.fetch = vi.fn();
}

const grantedOrigins = new Set<string>(['https://api.github.com/*']);
export const mockPermissions = {
  contains: vi.fn(async (details: any) => {
    if (details?.origins) {
      return details.origins.every((o: string) => grantedOrigins.has(o));
    }
    return true;
  }),
  request: vi.fn(async (details: any) => {
    if (details?.origins) {
      details.origins.forEach((o: string) => grantedOrigins.add(o));
    }
    return true;
  }),
  remove: vi.fn(async (details: any) => {
    if (details?.origins) {
      details.origins.forEach((o: string) => grantedOrigins.delete(o));
    }
    return true;
  }),
  setGranted: (origin: string, granted: boolean) => {
    if (granted) grantedOrigins.add(origin);
    else grantedOrigins.delete(origin);
  },
};

(globalThis as any).mockPermissions = mockPermissions;
