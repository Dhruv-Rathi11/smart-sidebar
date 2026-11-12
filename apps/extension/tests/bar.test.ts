/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mountBar, toggleBar } from '../src/content/bar';
import { MediaState } from '@slimbar/shared';

describe('SlimBar Content Script & Bar Mounting', () => {
  let host: HTMLElement;
  let shadowRoot: ShadowRoot;
  let container: HTMLElement;
  let sendMessageMock: ReturnType<typeof vi.fn>;
  let onMessageListeners: ((msg: any) => void)[];

  beforeEach(() => {
    document.body.innerHTML = '';
    host = document.createElement('div');
    host.id = 'slimbar-root';
    document.body.appendChild(host);
    shadowRoot = host.attachShadow({ mode: 'open' });
    container = document.createElement('div');
    shadowRoot.appendChild(container);

    sendMessageMock = vi.fn();
    onMessageListeners = [];

    (globalThis as any).chrome = {
      runtime: {
        sendMessage: sendMessageMock,
        onMessage: {
          addListener: vi.fn((fn) => onMessageListeners.push(fn)),
        },
        openOptionsPage: vi.fn(),
        getURL: (path: string) => `chrome-extension://mock-id/${path}`,
      },
    };
  });

  it('mounts the 44px vertical strip into the Shadow DOM', () => {
    mountBar(container, shadowRoot, host);

    const strip = container.querySelector('.slimbar-strip');
    expect(strip).not.toBeNull();
    expect(strip?.getAttribute('role')).toBe('complementary');
  });

  it('contains the clock text, #music button, and #gear button', () => {
    mountBar(container, shadowRoot, host);

    const clock = shadowRoot.querySelector('.slimbar-clock');
    expect(clock).not.toBeNull();
    expect(clock?.textContent).toMatch(/^\d{2}:\d{2}$/);

    const musicBtn = shadowRoot.querySelector('#music');
    expect(musicBtn).not.toBeNull();
    expect(musicBtn?.textContent).toContain('🎵');

    const gearBtn = shadowRoot.querySelector('#gear');
    expect(gearBtn).not.toBeNull();
    expect(gearBtn?.textContent).toContain('⚙️');
  });

  it('declares isolated styles with CSS variables and host reset', () => {
    mountBar(container, shadowRoot, host);

    const styleEl = shadowRoot.querySelector('style');
    expect(styleEl).not.toBeNull();
    const css = styleEl?.textContent || '';

    // Check host reset & geometry
    expect(css).toContain('all: initial');
    expect(css).toContain('width: 44px');
    expect(css).toContain('height: 100vh');
    expect(css).toContain('z-index: 2147483647');
    expect(css).toContain('position: fixed');

    // Check CSS variables
    expect(css).toContain('--bg');
    expect(css).toContain('--fg');
    expect(css).toContain('--accent');
    expect(css).toContain('--radius');

    // Check media query for light mode
    expect(css).toContain('@media (prefers-color-scheme: light)');
  });

  it('toggles visibility when toggleBar is invoked', () => {
    mountBar(container, shadowRoot, host);
    const strip = container.querySelector('.slimbar-strip');

    expect(strip?.classList.contains('hidden')).toBe(false);

    toggleBar();
    expect(strip?.classList.contains('hidden')).toBe(true);

    toggleBar();
    expect(strip?.classList.contains('hidden')).toBe(false);
  });

  it('sends GET_ACTIVE_MEDIA on mount and displays "Nothing playing" initially', () => {
    mountBar(container, shadowRoot, host);

    expect(sendMessageMock).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'GET_ACTIVE_MEDIA' }),
      expect.any(Function)
    );

    const emptyState = shadowRoot.querySelector('.sb-empty-state');
    expect(emptyState?.textContent).toBe('Nothing playing');
  });

  it('renders active media on ACTIVE_MEDIA_CHANGED with 48x48 artwork, title, and controls', () => {
    mountBar(container, shadowRoot, host);

    const activeTrack: MediaState = {
      tabId: 42,
      site: 'youtube',
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      artwork: 'https://example.com/bohemian.jpg',
      playing: true,
      volume: 0.75,
      currentTime: 100,
      duration: 350,
      updatedAt: 5000,
      lastPlayedAt: 5000,
    };

    // Simulate background event
    onMessageListeners.forEach((fn) => fn({ type: 'ACTIVE_MEDIA_CHANGED', state: activeTrack }));

    // Expanded dock elements
    const artImg = shadowRoot.querySelector<HTMLImageElement>('.sb-art-48');
    expect(artImg).not.toBeNull();
    expect(artImg?.src).toBe('https://example.com/bohemian.jpg');
    expect(artImg?.alt).toBe('');

    const titleEl = shadowRoot.querySelector('.sb-track-title');
    expect(titleEl?.textContent).toBe('Bohemian Rhapsody');

    const artistEl = shadowRoot.querySelector('.sb-track-artist');
    expect(artistEl?.textContent).toBe('Queen');

    // Buttons with aria-label
    const playBtn = shadowRoot.querySelector('#dock-music-play');
    expect(playBtn?.getAttribute('aria-label')).toBe('Pause');
    expect(playBtn?.textContent).toBe('⏸');

    const prevBtn = shadowRoot.querySelector('#dock-music-prev');
    expect(prevBtn?.getAttribute('aria-label')).toBe('Previous track');

    const nextBtn = shadowRoot.querySelector('#dock-music-next');
    expect(nextBtn?.getAttribute('aria-label')).toBe('Next track');

    const volumeSlider = shadowRoot.querySelector<HTMLInputElement>('#dock-music-volume');
    expect(volumeSlider?.getAttribute('aria-label')).toBe('Volume slider');
    expect(volumeSlider?.value).toBe('75');

    // Clicking Go to tab sends FOCUS_TAB
    const gotoBtn = shadowRoot.querySelector('.sb-goto-btn') as HTMLButtonElement;
    gotoBtn.click();
    expect(sendMessageMock).toHaveBeenCalledWith({
      type: 'FOCUS_TAB',
      tabId: 42,
    });

    // Clicking Play/Pause sends MEDIA_COMMAND toggle
    (playBtn as HTMLButtonElement).click();
    expect(sendMessageMock).toHaveBeenCalledWith({
      type: 'MEDIA_COMMAND',
      tabId: 42,
      cmd: 'toggle',
      value: undefined,
    });
  });
});
