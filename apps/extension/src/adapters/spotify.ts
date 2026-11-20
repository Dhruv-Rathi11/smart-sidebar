import { Adapter } from './types';
import { clickFirst } from './clickFirst';

// Verified: 2026-11-13
// Note: Spotify's HTMLAudioElement isn't reliably controllable directly,
// so toggle(), next(), and prev() interact directly with Spotify's DOM controls.
export const spotifyAdapter: Adapter = {
  id: 'spotify',

  match(url: URL): boolean {
    return url.hostname.toLowerCase() === 'open.spotify.com';
  },

  next(): boolean {
    return clickFirst([
      '[data-testid="control-button-skip-forward"]',
      'button[data-testid="control-button-skip-forward"]',
      '[data-testid="player-controls"] [data-testid="control-button-skip-forward"]',
      '[aria-label="Next"]',
    ]);
  },

  prev(): boolean {
    return clickFirst([
      '[data-testid="control-button-skip-back"]',
      'button[data-testid="control-button-skip-back"]',
      '[data-testid="player-controls"] [data-testid="control-button-skip-back"]',
      '[aria-label="Previous"]',
    ]);
  },

  toggle(): boolean {
    return clickFirst([
      '[data-testid="control-button-playpause"]',
      'button[data-testid="control-button-playpause"]',
      '[data-testid="player-controls"] [data-testid="control-button-playpause"]',
      '[aria-label="Play"]',
      '[aria-label="Pause"]',
    ]);
  },
};
