/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  getAdapter,
  clickFirst,
  youtubeAdapter,
  ytmusicAdapter,
  spotifyAdapter,
} from '../src/adapters';

describe('Media Adapters & clickFirst Helper', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  describe('clickFirst Helper', () => {
    it('clicks the first matching selector when multiple candidates exist', () => {
      const btn1 = document.createElement('button');
      btn1.className = 'first-candidate';
      const click1 = vi.fn();
      btn1.addEventListener('click', click1);

      const btn2 = document.createElement('button');
      btn2.className = 'second-candidate';
      const click2 = vi.fn();
      btn2.addEventListener('click', click2);

      document.body.appendChild(btn1);
      document.body.appendChild(btn2);

      const result = clickFirst(['.non-existent', '.first-candidate', '.second-candidate']);
      expect(result).toBe(true);
      expect(click1).toHaveBeenCalledTimes(1);
      expect(click2).not.toHaveBeenCalled();
    });

    it('skips non-existent selectors and clicks the first available match', () => {
      const btn = document.createElement('button');
      btn.className = 'available-btn';
      const clickSpy = vi.fn();
      btn.addEventListener('click', clickSpy);
      document.body.appendChild(btn);

      const result = clickFirst(['.missing-1', '.missing-2', '.available-btn']);
      expect(result).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    it('skips disabled buttons and aria-disabled elements to click an enabled fallback', () => {
      // Disabled via HTML attribute
      const disabledBtn1 = document.createElement('button');
      disabledBtn1.className = 'btn-disabled-prop';
      disabledBtn1.disabled = true;
      const click1 = vi.fn();
      disabledBtn1.addEventListener('click', click1);

      // Disabled via aria-disabled="true"
      const disabledBtn2 = document.createElement('div');
      disabledBtn2.className = 'btn-aria-disabled';
      disabledBtn2.setAttribute('aria-disabled', 'true');
      const click2 = vi.fn();
      disabledBtn2.addEventListener('click', click2);

      // Enabled fallback
      const enabledBtn = document.createElement('button');
      enabledBtn.className = 'btn-enabled';
      const click3 = vi.fn();
      enabledBtn.addEventListener('click', click3);

      document.body.appendChild(disabledBtn1);
      document.body.appendChild(disabledBtn2);
      document.body.appendChild(enabledBtn);

      const result = clickFirst(['.btn-disabled-prop', '.btn-aria-disabled', '.btn-enabled']);
      expect(result).toBe(true);
      expect(click1).not.toHaveBeenCalled();
      expect(click2).not.toHaveBeenCalled();
      expect(click3).toHaveBeenCalledTimes(1);
    });

    it('returns false when no selectors match or all matches are disabled', () => {
      const disabledBtn = document.createElement('button');
      disabledBtn.className = 'only-disabled';
      disabledBtn.disabled = true;
      document.body.appendChild(disabledBtn);

      expect(clickFirst(['.does-not-exist'])).toBe(false);
      expect(clickFirst(['.only-disabled'])).toBe(false);
    });
  });

  describe('getAdapter URL Matching', () => {
    it('matches YouTube URLs', () => {
      expect(getAdapter('https://www.youtube.com/watch?v=dQw4w9WgXcQ')?.id).toBe('youtube');
      expect(getAdapter('https://youtube.com/watch?v=dQw4w9WgXcQ')?.id).toBe('youtube');
      expect(getAdapter(new URL('https://m.youtube.com/watch?v=dQw4w9WgXcQ'))?.id).toBe('youtube');
    });

    it('matches YouTube Music URLs without conflicting with YouTube adapter', () => {
      expect(getAdapter('https://music.youtube.com/watch?v=abc')?.id).toBe('ytmusic');
      expect(getAdapter(new URL('https://music.youtube.com/explore'))?.id).toBe('ytmusic');
    });

    it('matches Spotify Web player URLs', () => {
      expect(getAdapter('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT')?.id).toBe('spotify');
      expect(getAdapter(new URL('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'))?.id).toBe('spotify');
    });

    it('returns null for generic or unhandled URLs', () => {
      expect(getAdapter('https://soundcloud.com/artist/track')).toBeNull();
      expect(getAdapter('https://github.com')).toBeNull();
      expect(getAdapter('invalid-url')).toBeNull();
    });
  });

  describe('YouTube Adapter', () => {
    it('triggers .ytp-next-button on next()', () => {
      const nextBtn = document.createElement('button');
      nextBtn.className = 'ytp-next-button';
      const clickSpy = vi.fn();
      nextBtn.addEventListener('click', clickSpy);
      document.body.appendChild(nextBtn);

      expect(youtubeAdapter.next()).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    it('triggers .ytp-prev-button on prev() when button exists', () => {
      const prevBtn = document.createElement('button');
      prevBtn.className = 'ytp-prev-button';
      const clickSpy = vi.fn();
      prevBtn.addEventListener('click', clickSpy);
      document.body.appendChild(prevBtn);

      expect(youtubeAdapter.prev()).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    it('falls back to video.currentTime = 0 on prev() when .ytp-prev-button is missing or disabled', () => {
      const video = document.createElement('video');
      video.className = 'html5-main-video';
      video.currentTime = 42;
      document.body.appendChild(video);

      // No prev button present
      expect(youtubeAdapter.prev()).toBe(true);
      expect(video.currentTime).toBe(0);
    });
  });

  describe('YouTube Music Adapter', () => {
    it('triggers next button on next()', () => {
      const nextBtn = document.createElement('button');
      nextBtn.className = 'next-button';
      const clickSpy = vi.fn();
      nextBtn.addEventListener('click', clickSpy);
      document.body.appendChild(nextBtn);

      expect(ytmusicAdapter.next()).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    it('triggers previous button on prev()', () => {
      const prevBtn = document.createElement('button');
      prevBtn.className = 'previous-button';
      const clickSpy = vi.fn();
      prevBtn.addEventListener('click', clickSpy);
      document.body.appendChild(prevBtn);

      expect(ytmusicAdapter.prev()).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    it('triggers play/pause toggle button on toggle()', () => {
      const playPauseBtn = document.createElement('button');
      playPauseBtn.id = 'play-pause-button';
      const clickSpy = vi.fn();
      playPauseBtn.addEventListener('click', clickSpy);
      document.body.appendChild(playPauseBtn);

      expect(ytmusicAdapter.toggle?.()).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('Spotify Adapter', () => {
    it('triggers skip forward button on next()', () => {
      const nextBtn = document.createElement('button');
      nextBtn.setAttribute('data-testid', 'control-button-skip-forward');
      const clickSpy = vi.fn();
      nextBtn.addEventListener('click', clickSpy);
      document.body.appendChild(nextBtn);

      expect(spotifyAdapter.next()).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    it('triggers skip back button on prev()', () => {
      const prevBtn = document.createElement('button');
      prevBtn.setAttribute('data-testid', 'control-button-skip-back');
      const clickSpy = vi.fn();
      prevBtn.addEventListener('click', clickSpy);
      document.body.appendChild(prevBtn);

      expect(spotifyAdapter.prev()).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });

    it('triggers play/pause button on toggle()', () => {
      const toggleBtn = document.createElement('button');
      toggleBtn.setAttribute('data-testid', 'control-button-playpause');
      const clickSpy = vi.fn();
      toggleBtn.addEventListener('click', clickSpy);
      document.body.appendChild(toggleBtn);

      expect(spotifyAdapter.toggle?.()).toBe(true);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    });
  });
});
