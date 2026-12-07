import { defineConfig } from 'wxt';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import preact from '@preact/preset-vite';
import { PLACEHOLDER_GOOGLE_CLIENT_ID } from './src/config/oauth';

/**
 * Resolves a base64 DER public key for the manifest `"key"` field in DEV builds only.
 * Never returns a key during production or Web Store zip builds (the Web Store rejects `"key"`).
 */
function resolveDevManifestKey(isDevBuild: boolean): string | undefined {
  if (!isDevBuild) return undefined;

  if (process.env.EXTENSION_KEY && process.env.EXTENSION_KEY.trim()) {
    return process.env.EXTENSION_KEY.trim();
  }

  const keyPemPath = path.resolve(__dirname, 'key.pem');
  if (fs.existsSync(keyPemPath)) {
    try {
      const pem = fs.readFileSync(keyPemPath, 'utf8');
      const pubKey = crypto.createPublicKey(pem);
      const der = pubKey.export({ type: 'spki', format: 'der' });
      return Buffer.from(der).toString('base64');
    } catch {
      // Ignore invalid local key.pem; validation script or docs cover setup
    }
  }

  return undefined;
}

const isBuildOrZip = process.argv.includes('build') || process.argv.includes('zip');
const isDevKeyBuild = !isBuildOrZip || process.env.SLIMBAR_DEV_KEY === '1';
const devKey = resolveDevManifestKey(isDevKeyBuild);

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
      'notifications',
      'offscreen',
    ],
    host_permissions: ['<all_urls>'],
    oauth2: {
      client_id: process.env.GOOGLE_CLIENT_ID || PLACEHOLDER_GOOGLE_CLIENT_ID,
      scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
    },
    ...(devKey ? { key: devKey } : {}),
    commands: {
      'toggle-bar': {
        suggested_key: { default: 'Alt+S' },
        description: 'Toggle SlimBar',
      },
      'pomodoro-toggle': {
        suggested_key: { default: 'Alt+Shift+P' },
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
