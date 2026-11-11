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

    // Dispatch bridge message from MAIN world
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          source: 'slimbar-bridge',
          title: 'New Track Title',
          artist: 'Test Artist',
          artwork: 'https://example.com/art.jpg',
        },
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
});
