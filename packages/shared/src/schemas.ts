import { z } from 'zod';

const BASE64_REGEX = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{4})$/;
const LICENSE_KEY_REGEX = /^SLIM-[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){3}$/;

export const WidgetSizeEnum = z.enum(['icon', 'compact', 'expanded']);
export type WidgetSize = z.infer<typeof WidgetSizeEnum>;

export const ProfileSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  order: z.array(z.string().max(50)).max(30),
  enabled: z.record(z.boolean()),
  sizes: z.record(WidgetSizeEnum),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const LayoutSchema = z.object({
  version: z.number().int().positive(),
  profile: z.string().min(1).max(50).default('study'),
  profiles: z.record(ProfileSchema),
  widgetSettings: z
    .record(z.record(z.any()))
    .default({})
    .refine(
      (val) => {
        try {
          return JSON.stringify(val).length <= 100 * 1024;
        } catch {
          return false;
        }
      },
      { message: 'widgetSettings exceed 100KB serialized limit' }
    ),
});
export type Layout = z.infer<typeof LayoutSchema>;

export const SettingsSchema = z.object({
  theme: z.enum(['dark', 'light', 'system']).default('system'),
  position: z.enum(['right', 'left', 'top']).default('right'),
  width: z.number().min(280).max(500).default(340),
  autoHide: z.boolean().default(false),
  disabledSites: z.array(z.string().max(200)).max(100).default([]),
  timezones: z.array(z.string().max(50)).max(10).default([]),
  accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#3b82f6'),
});
export type Settings = z.infer<typeof SettingsSchema>;

export const LicenseActivateReq = z.object({
  key: z.string().regex(LICENSE_KEY_REGEX, { message: 'Invalid license key format' }),
  instanceId: z.string().uuid({ message: 'instanceId must be a valid UUID' }),
  instanceName: z.string().min(1).max(60, { message: 'instanceName max 60 chars' }),
});
export type LicenseActivateRequest = z.infer<typeof LicenseActivateReq>;

export const LicenseValidateReq = z.object({
  token: z.string().min(10, { message: 'Invalid token' }),
});
export type LicenseValidateRequest = z.infer<typeof LicenseValidateReq>;

export const SyncPutReq = z.object({
  ciphertext: z.string().min(1).regex(BASE64_REGEX, { message: 'ciphertext must be valid base64' }),
  iv: z.string().min(1).regex(BASE64_REGEX, { message: 'iv must be valid base64' }),
  salt: z.string().min(1).regex(BASE64_REGEX, { message: 'salt must be valid base64' }),
  baseVersion: z.number().int().nonnegative(),
});
export type SyncPutRequest = z.infer<typeof SyncPutReq>;

export const WaitlistReq = z.object({
  email: z.string().email({ message: 'Invalid email address' }),
  source: z.string().max(100).optional(),
  turnstileToken: z.string().min(1, { message: 'Turnstile token is required' }),
});
export type WaitlistRequest = z.infer<typeof WaitlistReq>;

export const LicenseDeactivateReq = z.object({
  token: z.string().min(10, { message: 'Invalid token' }),
  instanceId: z.string().uuid({ message: 'instanceId must be a valid UUID' }),
});
export type LicenseDeactivateRequest = z.infer<typeof LicenseDeactivateReq>;

export const LemonSqueezyWebhookSchema = z.object({
  meta: z.object({
    event_name: z.string(),
    event_id: z.string().optional(),
    custom_data: z.record(z.any()).optional(),
  }),
  data: z.object({
    id: z.string(),
    type: z.string(),
    attributes: z.object({
      order_id: z.number().optional(),
      subscription_id: z.number().optional(),
      user_email: z.string().email().optional(),
      status: z.string().optional(),
      first_order_item: z
        .object({
          variant_id: z.number().optional(),
          product_name: z.string().optional(),
        })
        .optional(),
    }),
  }),
});

// Aliases for compatibility
export const WaitlistRequestSchema = WaitlistReq;
export const LicenseActivateRequestSchema = LicenseActivateReq;
export const LicenseValidateRequestSchema = LicenseValidateReq;
export const LicenseDeactivateRequestSchema = LicenseDeactivateReq;
export const SyncLayoutPutRequestSchema = SyncPutReq;
export const SettingsSyncSchema = SettingsSchema;
export const LayoutSyncSchema = LayoutSchema;


