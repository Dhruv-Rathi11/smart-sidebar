import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.output/**',
      '**/.wxt/**',
      '**/.astro/**',
      '**/.wrangler/**',
      'coverage/**',
    ],
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['scripts/**/*.js', '*.config.js'],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
      },
    },
  },
  {
    files: ['packages/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'chrome',
              message: 'Direct chrome API usage is forbidden in packages/ui. Use PlatformContext ports instead.',
            },
            {
              name: 'browser',
              message: 'Direct browser API usage is forbidden in packages/ui. Use PlatformContext ports instead.',
            },
          ],
          patterns: [
            {
              group: ['@tauri-apps/*'],
              message: 'Direct Tauri API usage is forbidden in packages/ui. Use PlatformContext ports instead.',
            },
            {
              group: ['wxt/*', 'wxt'],
              message: 'WXT imports are forbidden in packages/ui.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'chrome',
          message: 'chrome global is forbidden in packages/ui. Use PlatformContext ports instead.',
        },
        {
          name: 'browser',
          message: 'browser global is forbidden in packages/ui. Use PlatformContext ports instead.',
        },
      ],
    },
  }
);

