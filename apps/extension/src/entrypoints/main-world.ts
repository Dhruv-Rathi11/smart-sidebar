import { defineUnlistedScript } from 'wxt/sandbox';

export default defineUnlistedScript(() => {
  if ((window as any).__SLIMBAR_MAIN_WORLD_INJECTED__) return;
  (window as any).__SLIMBAR_MAIN_WORLD_INJECTED__ = true;

  function broadcastMetadata() {
    if (!('mediaSession' in navigator) || !navigator.mediaSession.metadata) return;

    const meta = navigator.mediaSession.metadata;
    let artworkUrl: string | undefined = undefined;
    if (meta.artwork && meta.artwork.length > 0) {
      const lastArt = meta.artwork[meta.artwork.length - 1];
      if (lastArt) artworkUrl = lastArt.src;
    }

    const payload = {
      title: meta.title,
      artist: meta.artist,
      album: meta.album,
      artworkUrl,
      playbackState: navigator.mediaSession.playbackState,
    };

    window.postMessage(
      {
        source: 'SLIMBAR_MAIN_BRIDGE',
        type: 'MEDIA_SESSION_METADATA',
        payload,
      },
      '*'
    );
  }

  // Intercept mediaSession.metadata updates via polling interval
  let lastTitle = '';
  setInterval(() => {
    if ('mediaSession' in navigator && navigator.mediaSession.metadata) {
      const currentTitle = navigator.mediaSession.metadata.title;
      if (currentTitle !== lastTitle) {
        lastTitle = currentTitle;
        broadcastMetadata();
      }
    }
  }, 1000);

  // Initial broadcast
  setTimeout(broadcastMetadata, 500);
});
