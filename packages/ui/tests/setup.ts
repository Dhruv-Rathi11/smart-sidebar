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
