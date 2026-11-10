import { defineContentScript } from 'wxt/sandbox';
import { h, render } from 'preact';
import { resolveMediaAdapter } from '../adapters';
import { SidebarRoot } from '../components/SidebarRoot';
import { sendToBackground } from '../lib/messaging';
import { getSettings } from '../lib/storage';
import themeCss from '../styles/theme.css?inline';

export default defineContentScript({
  matches: ['<all_urls>'],
  async main() {
    // Prevent duplicate mounts in frames
    if (window !== window.top) return;

    const currentUrl = window.location.href;
    const settings = await getSettings();

    // Check disabled sites
    if (settings.disabledSites.some((site: string) => currentUrl.includes(site))) {
      return;
    }

    // 1. Mount Shadow DOM container
    let hostEl = document.getElementById('slimbar-root');
    if (!hostEl) {
      hostEl = document.createElement('div');
      hostEl.id = 'slimbar-root';
      document.documentElement.appendChild(hostEl);
    }

    const shadowRoot = hostEl.attachShadow({ mode: 'open' });

    // Inject scoped styles
    const styleEl = document.createElement('style');
    styleEl.textContent = themeCss;
    shadowRoot.appendChild(styleEl);

    // Mount Preact Shell inside Shadow DOM
    const appContainer = document.createElement('div');
    shadowRoot.appendChild(appContainer);
    render(h(SidebarRoot, null), appContainer);

    // 2. Inject MAIN-world bridge script
    try {
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('main-world.js');
      script.onload = () => script.remove();
      (document.head || document.documentElement).appendChild(script);
    } catch (_err) {
      // Some restricted pages might block inline script tags via CSP
    }

    // 3. Media Detection & Adapter setup
    const adapter = resolveMediaAdapter(currentUrl);

    const reportMediaUpdate = () => {
      const metadata = adapter.getMetadata();
      if (metadata) {
        sendToBackground({
          type: 'TAB_MEDIA_UPDATE',
          payload: {
            adapterName: adapter.name,
            track: metadata,
            lastUpdated: Date.now(),
          },
        }).catch(() => {});
      }
    };

    // Listen for media events on all audio/video elements
    const attachMediaListeners = (el: HTMLMediaElement) => {
      if ((el as any).__slimbar_attached__) return;
      (el as any).__slimbar_attached__ = true;

      ['play', 'pause', 'ended', 'timeupdate', 'volumechange'].forEach((ev) => {
        el.addEventListener(ev, reportMediaUpdate, { passive: true });
      });
    };

    // Attach to existing elements
    document.querySelectorAll<HTMLMediaElement>('video, audio').forEach(attachMediaListeners);

    // Observe dynamically added media elements (e.g. YouTube SPA navigation)
    const observer = new MutationObserver(() => {
      document.querySelectorAll<HTMLMediaElement>('video, audio').forEach(attachMediaListeners);
    });
    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
    });

    // 4. Listen for MAIN-world bridge messages
    window.addEventListener('message', (event) => {
      if (event.data?.source === 'SLIMBAR_MAIN_BRIDGE' && event.data?.type === 'MEDIA_SESSION_METADATA') {
        const bridgeMeta = event.data.payload;
        const localTrack = adapter.getMetadata();

        sendToBackground({
          type: 'TAB_MEDIA_UPDATE',
          payload: {
            adapterName: adapter.name,
            lastUpdated: Date.now(),
            track: {
              title: bridgeMeta.title || localTrack?.title || 'Web Media',
              artist: bridgeMeta.artist || localTrack?.artist || window.location.hostname,
              album: bridgeMeta.album || localTrack?.album,
              artworkUrl: bridgeMeta.artworkUrl || localTrack?.artworkUrl,
              isPlaying: bridgeMeta.playbackState === 'playing' || localTrack?.isPlaying || false,
              duration: localTrack?.duration || 0,
              currentTime: localTrack?.currentTime || 0,
              volume: localTrack?.volume ?? 1,
            },
          },
        }).catch(() => {});
      }
    });

    // 5. Handle incoming playback commands routed from background
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message.type === 'EXECUTE_MEDIA_COMMAND') {
        const cmd = message.payload;
        let success = false;

        switch (cmd.type) {
          case 'PLAY':
            success = adapter.play();
            break;
          case 'PAUSE':
            success = adapter.pause();
            break;
          case 'TOGGLE_PLAY':
            success = adapter.togglePlay();
            break;
          case 'NEXT':
            success = adapter.next();
            break;
          case 'PREVIOUS':
            success = adapter.previous();
            break;
          case 'SET_VOLUME':
            success = adapter.setVolume(cmd.volume);
            break;
          case 'SEEK':
            success = adapter.seek(cmd.time);
            break;
        }

        reportMediaUpdate();
        sendResponse({ success });
        return true;
      }
    });

    // Initial check
    setTimeout(reportMediaUpdate, 1200);
  },
});
