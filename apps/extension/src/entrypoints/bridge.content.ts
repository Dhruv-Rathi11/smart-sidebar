import { defineContentScript } from 'wxt/sandbox';

const BRIDGE_NAMESPACE = 'slimbar:media-bridge:v1';
const BRIDGE_MSG_TYPE = 'MEDIA_SESSION_UPDATE';
const MAX_TEXT_LEN = 200;
const MAX_URL_LEN = 2048;

function extractSafeString(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

export default defineContentScript({
  matches: ['<all_urls>'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    // No secrets, tokens, or extension IDs are ever included in MAIN world code.
    let lastSerialized = '';

    const tick = () => {
      try {
        const meta = navigator.mediaSession?.metadata;
        let rawArtwork: unknown = null;
        if (meta?.artwork && typeof meta.artwork.length === 'number' && meta.artwork.length > 0) {
          rawArtwork = meta.artwork[meta.artwork.length - 1]?.src ?? null;
        }

        const payload = {
          namespace: BRIDGE_NAMESPACE,
          type: BRIDGE_MSG_TYPE,
          title: extractSafeString(meta?.title, MAX_TEXT_LEN),
          artist: extractSafeString(meta?.artist, MAX_TEXT_LEN),
          artwork: extractSafeString(rawArtwork, MAX_URL_LEN),
        };

        const serialized = `${payload.title ?? ''}\0${payload.artist ?? ''}\0${payload.artwork ?? ''}`;
        if (serialized !== lastSerialized) {
          lastSerialized = serialized;
          const origin = window.location.origin;
          const targetOrigin = origin && origin !== 'null' ? origin : '*';
          window.postMessage(payload, targetOrigin);
        }
      } catch {
        // Silently ignore hostile page prototypes or sandboxed mediaSession access errors
      }
    };

    setInterval(tick, 1000);
    tick();
  },
});
