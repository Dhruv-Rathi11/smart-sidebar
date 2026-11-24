import { defineConfig } from 'vitest/config';
import path from 'path';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact() as any],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    exclude: ['**/node_modules/**', '**/e2e/**', '**/.output/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@slimbar/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@slimbar/ui': path.resolve(__dirname, '../../packages/ui/src'),
      'wxt/utils/storage': 'wxt/storage',
    },
  },
});
