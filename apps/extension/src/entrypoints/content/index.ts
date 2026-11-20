import { defineContentScript } from 'wxt/sandbox';
import { createShadowRootUi } from 'wxt/client';
import { mountBar } from '@/content/bar';
import { initMediaDetection } from '@/content/media';
import { isSiteDisabled, settingsItem } from '@/lib/storage';

export default defineContentScript({
  matches: ['<all_urls>'],
  cssInjectionMode: 'ui',
  runAt: 'document_idle',
  allFrames: false,
  async main(ctx) {
    // Initialize cross-tab media detection in isolated world
    initMediaDetection();

    // Check if site is disabled in initial settings
    const initialSettings = await settingsItem.getValue();
    const currentHost = window.location.hostname;
    const currentHref = window.location.href;

    let ui: any = null;
    let isMounted = false;

    const mountUi = async () => {
      if (isMounted) return;
      ui = await createShadowRootUi(ctx, {
        name: 'slimbar-root',
        position: 'inline',
        anchor: 'body',
        onMount(container, shadow, host) {
          mountBar(container, shadow, host);
        },
      });
      ui.mount();
      isMounted = true;
    };

    const unmountUi = () => {
      if (!isMounted || !ui) return;
      try {
        ui.remove();
      } catch {
        // Safe fallback if host was already removed
      }
      ui = null;
      isMounted = false;
    };

    // Helper to verify if SlimBar is allowed on current page based on settings
    const isSiteAllowed = (settings: typeof initialSettings) => {
      if (!settings) return true;
      if (settings.siteRunMode === 'whitelist') {
        const allowed = (settings.allowedSites || []).some((pattern: string) => {
          if (!pattern) return false;
          const clean = pattern.trim().toLowerCase();
          return (
            currentHost.toLowerCase().includes(clean) ||
            currentHref.toLowerCase().includes(clean)
          );
        });
        if (!allowed) return false;
      }
      const disabled =
        isSiteDisabled(currentHost, settings.disabledSites) ||
        isSiteDisabled(currentHref, settings.disabledSites);
      return !disabled;
    };

    if (isSiteAllowed(initialSettings)) {
      await mountUi();
    }

    // Watch settings to dynamically mount/unmount if settings change
    settingsItem.watch(async (newSettings) => {
      if (!newSettings) return;
      const allowed = isSiteAllowed(newSettings);

      if (!allowed && isMounted) {
        unmountUi();
      } else if (allowed && !isMounted) {
        await mountUi();
      }
    });
  },
});
