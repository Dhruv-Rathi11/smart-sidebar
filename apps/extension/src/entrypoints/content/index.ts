import { defineContentScript } from 'wxt/sandbox';
import { createShadowRootUi } from 'wxt/client';
import { mountBar } from '@/content/bar';

export default defineContentScript({
  matches: ['<all_urls>'],
  cssInjectionMode: 'ui',
  runAt: 'document_idle',
  allFrames: false,
  async main(ctx) {
    const ui = await createShadowRootUi(ctx, {
      name: 'slimbar-root',
      position: 'inline',
      anchor: 'body',
      onMount(container, shadow, host) {
        mountBar(container, shadow, host);
      },
    });
    ui.mount();
  },
});

