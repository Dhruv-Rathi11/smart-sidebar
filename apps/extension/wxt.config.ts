import { defineConfig } from 'wxt';
import path from 'path';

export default defineConfig({
  srcDir: 'src',
  manifest: {
    name: 'SlimBar',
    description: 'A slim bar for music, calendar and focus on any page.',
    permissions: [
      'storage',
      'alarms',
      'identity',
      'scripting',
      'notifications',
      'offscreen',
      'tabs',
    ],
    host_permissions: ['<all_urls>'],
    commands: {
      'toggle-bar': {
        suggested_key: { default: 'Alt+S' },
        description: 'Toggle SlimBar',
      },
      'pomodoro-toggle': {
        description: 'Start/stop Pomodoro',
      },
    },
  },
  vite: () => ({
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@slimbar/shared': path.resolve(__dirname, '../../packages/shared/src'),
      },
    },
  }),
});
