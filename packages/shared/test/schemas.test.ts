import { describe, it, expect } from 'vitest';
import {
  LayoutSchema,
  SettingsSchema,
  migrateSettings,
  LicenseActivateReq,
  LicenseValidateReq,
  SyncPutReq,
  WaitlistReq,
} from '../src/schemas';

describe('Shared Zod Schemas Validation', () => {
  describe('LayoutSchema', () => {
    it('accepts valid layout structure', () => {
      const valid = {
        version: 1,
        profile: 'study',
        profiles: {
          study: {
            order: ['clock', 'music', 'pomodoro'],
            enabled: { clock: true, music: true, pomodoro: true },
            sizes: { clock: 'compact', music: 'expanded', pomodoro: 'compact' },
          },
        },
        widgetSettings: {
          clock: { format: '24h' },
        },
      };
      const res = LayoutSchema.safeParse(valid);
      expect(res.success).toBe(true);
    });

    it('rejects order array with more than 30 items', () => {
      const oversizedOrder = Array.from({ length: 31 }, (_, i) => `widget-${i}`);
      const invalid = {
        version: 1,
        profile: 'study',
        profiles: {
          study: {
            order: oversizedOrder,
            enabled: {},
            sizes: {},
          },
        },
      };
      const res = LayoutSchema.safeParse(invalid);
      expect(res.success).toBe(false);
    });

    it('rejects oversized widgetSettings exceeding 100KB serialized', () => {
      // Create a payload larger than 100KB
      const largePayload = 'A'.repeat(105 * 1024);
      const invalid = {
        version: 1,
        profile: 'study',
        profiles: {
          study: {
            order: ['clock'],
            enabled: { clock: true },
            sizes: { clock: 'compact' },
          },
        },
        widgetSettings: {
          hugeBlob: { data: largePayload },
        },
      };
      const res = LayoutSchema.safeParse(invalid);
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.message).toContain('100KB');
      }
    });
  });

  describe('SettingsSchema and migrateSettings', () => {
    it('accepts valid desktop settings', () => {
      const valid = {
        theme: 'dark',
        edge: 'top',
        panelWidth: 340,
        suppressWhenFullscreen: true,
        triggerWidthPx: 400,
        dwellMs: 200,
        hideDelayMs: 400,
        animationMs: 180,
        startAtLogin: false,
        reduceMotionOverride: false,
        soundEnabled: true,
        shortcuts: {
          'toggle-bar': 'Alt+S',
        },
        timezones: ['UTC', 'Asia/Kolkata'],
        accent: '#3b82f6',
      };
      expect(SettingsSchema.safeParse(valid).success).toBe(true);
    });

    it('rejects invalid accent color hex format', () => {
      const invalid = {
        accent: 'rgb(0,0,0)',
      };
      expect(SettingsSchema.safeParse(invalid).success).toBe(false);
    });

    it('rejects out-of-range panelWidth', () => {
      expect(SettingsSchema.safeParse({ panelWidth: 200 }).success).toBe(false);
      expect(SettingsSchema.safeParse({ panelWidth: 500 }).success).toBe(false);
    });

    it('migrates legacy extension settings correctly', () => {
      const legacy = {
        theme: 'dark',
        position: 'left',
        width: 300, // below 320, should clamp to 320
        autoHide: true,
        disabledSites: ['https://example.com'],
        timezones: ['UTC'],
        accent: '#10b981',
      };

      const migrated = migrateSettings(legacy);
      expect(migrated.edge).toBe('left');
      expect(migrated.panelWidth).toBe(320);
      expect(migrated.suppressWhenFullscreen).toBe(true);
      expect(migrated.theme).toBe('dark');
      expect(migrated.accent).toBe('#10b981');
      expect(migrated.soundEnabled).toBe(true);
      expect(migrated.triggerWidthPx).toBe(400);
      expect(migrated.dwellMs).toBe(200);
    });
  });

  describe('LicenseActivateReq', () => {
    it('accepts valid SLIM-XXXX-XXXX-XXXX license key format', () => {
      const valid = {
        key: 'SLIM-4K8P-9M2N-7T5V-3W6X',
        instanceId: '123e4567-e89b-12d3-a456-426614174000',
        instanceName: 'MacBook Pro 16 M3',
      };
      expect(LicenseActivateReq.safeParse(valid).success).toBe(true);
    });

    it('rejects license key with invalid characters (e.g. lowercase, invalid chars)', () => {
      const invalidKeys = [
        'SLIM-4k8p-9m2n-7t5v-3w6x', // lowercase
        'KEY-4K8P-9M2N-7T5V-3W6X',  // wrong prefix
        'SLIM-4K8P-9M2N',           // incomplete
        'SLIM-4K8O-9M2I-7T5L-3W6X', // contains O, I, L (disallowed in base32)
      ];

      for (const key of invalidKeys) {
        const res = LicenseActivateReq.safeParse({
          key,
          instanceId: '123e4567-e89b-12d3-a456-426614174000',
          instanceName: 'Test',
        });
        expect(res.success).toBe(false);
      }
    });

    it('rejects non-UUID instanceId', () => {
      const res = LicenseActivateReq.safeParse({
        key: 'SLIM-4K8P-9M2N-7T5V-3W6X',
        instanceId: 'device-12345',
        instanceName: 'Test',
      });
      expect(res.success).toBe(false);
    });

    it('rejects instanceName longer than 60 characters', () => {
      const res = LicenseActivateReq.safeParse({
        key: 'SLIM-4K8P-9M2N-7T5V-3W6X',
        instanceId: '123e4567-e89b-12d3-a456-426614174000',
        instanceName: 'A'.repeat(61),
      });
      expect(res.success).toBe(false);
    });
  });

  describe('LicenseValidateReq', () => {
    it('accepts valid token string', () => {
      expect(LicenseValidateReq.safeParse({ token: 'eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9...' }).success).toBe(true);
    });

    it('rejects empty or very short token', () => {
      expect(LicenseValidateReq.safeParse({ token: '' }).success).toBe(false);
      expect(LicenseValidateReq.safeParse({ token: 'short' }).success).toBe(false);
    });
  });

  describe('SyncPutReq', () => {
    it('accepts valid base64 encrypted payload', () => {
      const valid = {
        ciphertext: 'SGVsbG8gd29ybGQ=',
        iv: 'YWJjZGVmZ2hpams=',
        salt: 'MDEyMzQ1Njc4OQ==',
        baseVersion: 1,
      };
      expect(SyncPutReq.safeParse(valid).success).toBe(true);
    });

    it('rejects non-base64 characters in ciphertext', () => {
      const invalid = {
        ciphertext: 'This is not base64!@#$',
        iv: 'YWJjZGVmZ2hpams=',
        salt: 'MDEyMzQ1Njc4OQ==',
        baseVersion: 1,
      };
      expect(SyncPutReq.safeParse(invalid).success).toBe(false);
    });
  });

  describe('WaitlistReq', () => {
    it('accepts valid waitlist request', () => {
      const valid = {
        email: 'dev@example.com',
        source: 'hackathon_page',
        turnstileToken: '0.valid-token.response',
      };
      expect(WaitlistReq.safeParse(valid).success).toBe(true);
    });

    it('rejects invalid email address', () => {
      const invalid = {
        email: 'invalid-email',
        turnstileToken: 'token',
      };
      expect(WaitlistReq.safeParse(invalid).success).toBe(false);
    });

    it('rejects missing turnstile token', () => {
      const invalid = {
        email: 'dev@example.com',
        turnstileToken: '',
      };
      expect(WaitlistReq.safeParse(invalid).success).toBe(false);
    });
  });
});

