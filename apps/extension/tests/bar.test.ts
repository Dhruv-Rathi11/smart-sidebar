/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mountBar, toggleBar } from '../src/content/bar';

describe('SlimBar Content Script & Bar Mounting', () => {
  let host: HTMLElement;
  let shadowRoot: ShadowRoot;
  let container: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = '';
    host = document.createElement('div');
    host.id = 'slimbar-root';
    document.body.appendChild(host);
    shadowRoot = host.attachShadow({ mode: 'open' });
    container = document.createElement('div');
    shadowRoot.appendChild(container);

    (globalThis as any).chrome = {
      runtime: {
        sendMessage: vi.fn(),
        onMessage: { addListener: vi.fn() },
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
});
