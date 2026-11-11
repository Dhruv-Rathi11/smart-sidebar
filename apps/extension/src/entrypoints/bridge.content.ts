import { defineContentScript } from 'wxt/sandbox';

export default defineContentScript({
  matches: ['<all_urls>'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    let last = '';
    const tick = () => {
      const m = navigator.mediaSession?.metadata;
      const p = {
        source: 'slimbar-bridge',
        title: m?.title ?? null,
        artist: m?.artist ?? null,
        artwork: m?.artwork?.length ? m.artwork[m.artwork.length - 1]?.src ?? null : null,
      };
      const s = JSON.stringify(p);
      if (s !== last) {
        last = s;
        // In local/blob origins or some sandboxed origins window.location.origin can be 'null'
        const targetOrigin = window.location.origin && window.location.origin !== 'null' ? window.location.origin : '*';
        window.postMessage(p, targetOrigin);
      }
    };
    setInterval(tick, 1000);
    tick();
  },
});

