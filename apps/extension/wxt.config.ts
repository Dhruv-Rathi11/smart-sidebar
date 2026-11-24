import { defineConfig } from 'wxt';
import path from 'path';
import preact from '@preact/preset-vite';

export default defineConfig({
  srcDir: 'src',
  manifest: {
    name: 'SlimBar: Music, Focus & Productivity Sidebar',
    description:
      'A slim floating sidebar for universal music control, Pomodoro focus, and tasks on any page.',
    version: '1.0.0',
    icons: {
      '16': 'icons/icon-16.png',
      '32': 'icons/icon-32.png',
      '48': 'icons/icon-48.png',
      '128': 'icons/icon-128.png',
    },
    action: {
      default_title: 'Toggle SlimBar (Alt+S)',
      default_icon: {
        '16': 'icons/icon-16.png',
        '32': 'icons/icon-32.png',
        '48': 'icons/icon-48.png',
        '128': 'icons/icon-128.png',
      },
    },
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
    optional_host_permissions: [
      'https://api.github.com/*',
      'https://leetcode.com/*',
    ],
    oauth2: {
      client_id:
        process.env.GOOGLE_CLIENT_ID ||
        '738291049281-slimbarcalendar.apps.googleusercontent.com',
      scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
    },
    ...(process.env.EXTENSION_KEY ? { key: process.env.EXTENSION_KEY } : {}),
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
    plugins: [preact()],
    build: {
      sourcemap: false,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@slimbar/shared': path.resolve(__dirname, '../../packages/shared/src'),
        '@slimbar/ui': path.resolve(__dirname, '../../packages/ui/src'),
        'wxt/storage': path.resolve(__dirname, 'node_modules/wxt/dist/storage.mjs'),
        'wxt/utils/storage': path.resolve(__dirname, 'node_modules/wxt/dist/storage.mjs'),
      },
    },
  }),
});
