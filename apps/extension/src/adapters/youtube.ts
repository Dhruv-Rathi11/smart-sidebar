import { Adapter } from './types';
import { clickFirst } from './clickFirst';

// Verified: 2026-11-13
export const youtubeAdapter: Adapter = {
  id: 'youtube',

  match(url: URL): boolean {
    const host = url.hostname.toLowerCase();
    return (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') &&
           !host.includes('music.youtube.com');
  },

  next(): boolean {
    return clickFirst([
      '.ytp-next-button',
      'button.ytp-next-button',
      'a.ytp-next-button',
      '[aria-label*="Next"]',
    ]);
  },

  prev(): boolean {
    const clicked = clickFirst([
      '.ytp-prev-button',
      'button.ytp-prev-button',
      'a.ytp-prev-button',
      '[aria-label*="Previous"]',
    ]);

    if (clicked) {
      return true;
    }

    // Fallback: else video.currentTime = 0
    const video = document.querySelector<HTMLVideoElement>('video.html5-main-video') ||
                  document.querySelector<HTMLVideoElement>('video');
    if (video) {
      video.currentTime = 0;
      return true;
    }

    return false;
  },

  toggle(): boolean {
    return clickFirst([
      '.ytp-play-button',
      'button.ytp-play-button',
    ]);
  },
};
