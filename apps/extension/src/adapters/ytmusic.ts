import { Adapter } from './types';
import { clickFirst } from './clickFirst';

// Verified: 2026-11-13
export const ytmusicAdapter: Adapter = {
  id: 'ytmusic',

  match(url: URL): boolean {
    return url.hostname.toLowerCase() === 'music.youtube.com';
  },

  next(): boolean {
    return clickFirst([
      'ytmusic-player-bar .next-button',
      '.next-button',
      'tp-yt-paper-icon-button#next-button',
      '#next-button button',
      'ytmusic-player-bar [aria-label*="Next"]',
    ]);
  },

  prev(): boolean {
    return clickFirst([
      'ytmusic-player-bar .previous-button',
      '.previous-button',
      'tp-yt-paper-icon-button#previous-button',
      '#previous-button button',
      'ytmusic-player-bar [aria-label*="Previous"]',
    ]);
  },

  toggle(): boolean {
    return clickFirst([
      'ytmusic-player-bar #play-pause-button',
      '#play-pause-button',
      'ytmusic-player-bar .play-pause-button',
    ]);
  },
};
