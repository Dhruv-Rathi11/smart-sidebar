/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getSiteName,
  getPrimaryMediaElement,
  executeCommand,
  initMediaDetection,
  stopMediaDetection,
  updateMediaState,
} from '../src/content/media';

describe('Media Detection in Current Tab', () => {
  let sendMessageMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    document.body.innerHTML = '';
    sendMessageMock = vi.fn().mockResolvedValue({ success: true });

    (globalThis as any).chrome = {
      runtime: {
        id: 'test-ext-id',
        sendMessage: sendMessageMock,
        onMessage: { addListener: vi.fn() },
      },
    };
  });

  afterEach(() => {
    stopMediaDetection();
  });

  it('correctly maps hostnames to MediaSite', () => {
    expect(getSiteName('www.youtube.com')).toBe('youtube');
    expect(getSiteName('youtube.com')).toBe('youtube');
    expect(getSiteName('music.youtube.com')).toBe('ytmusic');
    expect(getSiteName('open.spotify.com')).toBe('spotify');
    expect(getSiteName('spotify.com')).toBe('spotify');
    expect(getSiteName('github.com')).toBe('generic');
    expect(getSiteName('wikipedia.org')).toBe('generic');
  });

  it('picks primary media element: playing one or longest duration', () => {
    const videoShort = document.createElement('video');
    Object.defineProperty(videoShort, 'duration', { value: 60, writable: true });
    Object.defineProperty(videoShort, 'paused', { value: true, writable: true });

    const videoLong = document.createElement('video');
    Object.defineProperty(videoLong, 'duration', { value: 3600, writable: true });
    Object.defineProperty(videoLong, 'paused', { value: true, writable: true });

    document.body.appendChild(videoShort);
    document.body.appendChild(videoLong);

    // When both are paused, longest is selected
    expect(getPrimaryMediaElement()).toBe(videoLong);

    // When shorter is playing, playing one is selected
    Object.defineProperty(videoShort, 'paused', { value: false, writable: true });
    Object.defineProperty(videoShort, 'readyState', { value: 4, writable: true });
    expect(getPrimaryMediaElement()).toBe(videoShort);
  });

  it('dispatches MEDIA_GONE when no media elements exist', () => {
    initMediaDetection();

    expect(sendMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'MEDIA_GONE' })
    );
  });

  it('dispatches MEDIA_UPDATE on meaningful changes and accepts bridge postMessage', () => {
    const video = document.createElement('video');
    Object.defineProperty(video, 'duration', { value: 180, writable: true });
    Object.defineProperty(video, 'currentTime', { value: 10, writable: true });
    Object.defineProperty(video, 'paused', { value: false, writable: true });
    Object.defineProperty(video, 'ended', { value: false, writable: true });
    Object.defineProperty(video, 'volume', { value: 0.8, writable: true });
    Object.defineProperty(video, 'readyState', { value: 4, writable: true });
    document.body.appendChild(video);

    document.title = 'Test Video - YouTube';
    initMediaDetection();

    expect(sendMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'MEDIA_UPDATE',
        state: expect.objectContaining({
          playing: true,
          volume: 0.8,
          duration: 180,
        }),
      })
    );

    // Dispatch hardened bridge message from MAIN world
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          namespace: 'slimbar:media-bridge:v1',
          type: 'MEDIA_SESSION_UPDATE',
          title: 'New Track Title',
          artist: 'Test Artist',
          artwork: 'https://example.com/art.jpg',
        },
        origin: window.location.origin,
        source: window,
      })
    );

    expect(sendMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'MEDIA_UPDATE',
        state: expect.objectContaining({
          title: 'New Track Title',
          artist: 'Test Artist',
          artwork: 'https://example.com/art.jpg',
        }),
      })
    );
  });

  it('ignores malformed/spoofed bridge postMessages and strips unsafe artwork URLs', () => {
    const video = document.createElement('video');
    Object.defineProperty(video, 'duration', { value: 120, writable: true });
    Object.defineProperty(video, 'paused', { value: false, writable: true });
    Object.defineProperty(video, 'ended', { value: false, writable: true });
    Object.defineProperty(video, 'readyState', { value: 4, writable: true });
    document.body.appendChild(video);

    document.title = 'Safe Fallback Title';
    initMediaDetection();
    sendMessageMock.mockClear();

    // 1. Legacy/wrong namespace spoof -> ignored silently
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: 'slimbar-bridge', title: 'Spoofed', artist: 'Evil', artwork: 'https://evil.com/x.png' },
        source: window,
      })
    );

    // 2. Wrong source window -> ignored silently
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          namespace: 'slimbar:media-bridge:v1',
          type: 'MEDIA_SESSION_UPDATE',
          title: 'From Iframe',
          artist: 'Bad',
          artwork: 'https://example.com/x.png',
        },
        source: null,
      })
    );

    // 3. Invalid field types -> ignored silently
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          namespace: 'slimbar:media-bridge:v1',
          type: 'MEDIA_SESSION_UPDATE',
          title: { toString: 'bad' },
          artist: 123,
          artwork: 'https://example.com/x.png',
        },
        source: window,
      })
    );

    expect(sendMessageMock).not.toHaveBeenCalled();

    // 4. Valid message with unsafe javascript: artwork URL -> artwork stripped to null
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          namespace: 'slimbar:media-bridge:v1',
          type: 'MEDIA_SESSION_UPDATE',
          title: 'Clean Title',
          artist: 'Clean Artist',
          artwork: 'javascript:alert(1)',
        },
        origin: window.location.origin,
        source: window,
      })
    );

    expect(sendMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'MEDIA_UPDATE',
        state: expect.objectContaining({
          title: 'Clean Title',
          artist: 'Clean Artist',
          artwork: null,
        }),
      })
    );
  });

  it('executes playback commands on primary element', () => {
    const video = document.createElement('video');
    video.play = vi.fn().mockResolvedValue(undefined);
    video.pause = vi.fn();
    video.volume = 0.5;
    video.currentTime = 0;
    Object.defineProperty(video, 'duration', { value: 100, writable: true });
    Object.defineProperty(video, 'paused', { value: true, writable: true });
    document.body.appendChild(video);

    executeCommand('play');
    expect(video.play).toHaveBeenCalled();

    executeCommand('volume', 0.9);
    expect(video.volume).toBe(0.9);

    executeCommand('seek', 45);
    expect(video.currentTime).toBe(45);

    Object.defineProperty(video, 'paused', { value: false, writable: true });
    executeCommand('pause');
    expect(video.pause).toHaveBeenCalled();
  });

  it('queries tabId via WHO_AM_I and executes command when tabId matches', async () => {
    let runtimeListener: ((msg: any, sender: any, sendResponse: any) => void) | null = null;
    (globalThis as any).chrome.runtime.onMessage.addListener = vi.fn((fn) => {
      runtimeListener = fn;
    });

    // Mock WHO_AM_I response with tabId 101
    sendMessageMock.mockImplementation((msg: any, cb?: (res: any) => void) => {
      if (msg.type === 'WHO_AM_I') {
        cb?.(101);
        return Promise.resolve(101);
      }
      return Promise.resolve({ success: true });
    });

    const video = document.createElement('video');
    video.play = vi.fn().mockResolvedValue(undefined);
    video.pause = vi.fn();
    video.volume = 0.5;
    Object.defineProperty(video, 'paused', { value: true, writable: true });
    document.body.appendChild(video);

    initMediaDetection();

    expect(sendMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'WHO_AM_I' }),
      expect.any(Function)
    );

    expect(runtimeListener).not.toBeNull();

    // 1. Send MEDIA_COMMAND with mismatched tabId (999) -> should be ignored
    runtimeListener!({ type: 'MEDIA_COMMAND', tabId: 999, cmd: 'play' }, {}, vi.fn());
    expect(video.play).not.toHaveBeenCalled();

    // 2. Send MEDIA_COMMAND with matching tabId (101) -> should execute
    runtimeListener!({ type: 'MEDIA_COMMAND', tabId: 101, cmd: 'play' }, {}, vi.fn());
    expect(video.play).toHaveBeenCalled();
  });

  it('uses adapter.toggle first when present in executeCommand', () => {
    // Mock location to open.spotify.com
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      value: new URL('https://open.spotify.com/track/xyz'),
      writable: true,
      configurable: true,
    });

    try {
      const toggleBtn = document.createElement('button');
      toggleBtn.setAttribute('data-testid', 'control-button-playpause');
      const clickSpy = vi.fn();
      toggleBtn.addEventListener('click', clickSpy);
      document.body.appendChild(toggleBtn);

      const audio = document.createElement('audio');
      audio.play = vi.fn().mockResolvedValue(undefined);
      audio.pause = vi.fn();
      Object.defineProperty(audio, 'paused', { value: true, writable: true });
      document.body.appendChild(audio);

      executeCommand('toggle');

      // Adapter toggle should be clicked first
      expect(clickSpy).toHaveBeenCalledTimes(1);
      // Audio element play should not be directly triggered because adapter.toggle handled it
      expect(audio.play).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'location', {
        value: originalLocation,
        writable: true,
        configurable: true,
      });
    }
  });

  it('delegates next and prev commands to the active adapter', () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      value: new URL('https://www.youtube.com/watch?v=playlist_vid'),
      writable: true,
      configurable: true,
    });

    try {
      const nextBtn = document.createElement('button');
      nextBtn.className = 'ytp-next-button';
      const nextSpy = vi.fn();
      nextBtn.addEventListener('click', nextSpy);
      document.body.appendChild(nextBtn);

      const prevBtn = document.createElement('button');
      prevBtn.className = 'ytp-prev-button';
      const prevSpy = vi.fn();
      prevBtn.addEventListener('click', prevSpy);
      document.body.appendChild(prevBtn);

      executeCommand('next');
      expect(nextSpy).toHaveBeenCalledTimes(1);

      executeCommand('prev');
      expect(prevSpy).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, 'location', {
        value: originalLocation,
        writable: true,
        configurable: true,
      });
    }
  });
});
