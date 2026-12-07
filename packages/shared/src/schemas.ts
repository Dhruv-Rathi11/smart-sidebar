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
  edge: z.enum(['top', 'left', 'right']).default('top'),
  panelWidth: z.number().min(320).max(360).default(340),
  suppressWhenFullscreen: z.boolean().default(true),
  pauseHotEdge: z.boolean().default(false),
  pauseHotEdgeUntil: z.number().nullable().optional().default(null),
  triggerWidthPx: z.number().default(400),
  dwellMs: z.number().default(200),
  hideDelayMs: z.number().default(400),
  animationMs: z.number().default(180),
  startAtLogin: z.boolean().default(false),
  reduceMotionOverride: z.boolean().default(false),
  soundEnabled: z.boolean().default(true),
  shortcuts: z
    .record(z.string())
    .default({
      'toggle-bar': 'Alt+S',
      'pomodoro-toggle': 'Alt+Shift+P',
      'play-pause': 'MediaPlayPause',
      'next': 'MediaTrackNext',
      'prev': 'MediaTrackPrevious',
    }),
  timezones: z.array(z.string().max(50)).max(10).default([]),
  accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#3b82f6'),
  focusMin: z.number().default(25),
  shortMin: z.number().default(5),
  longMin: z.number().default(15),
  longEvery: z.number().default(4),
  autoCycle: z.boolean().default(false),
  siteRunMode: z.enum(['all', 'whitelist']).default('all'),
  allowedSites: z.array(z.string().max(200)).max(100).default([]),
  anonymousTelemetry: z.boolean().default(false),
  // Legacy fields kept for extension compatibility and migration
  position: z.enum(['right', 'left', 'top']).default('top'),
  width: z.number().min(280).max(500).default(340),
  autoHide: z.boolean().default(false),
  disabledSites: z.array(z.string().max(200)).max(100).default([]),
});
export type Settings = z.infer<typeof SettingsSchema>;

/**
 * Pure migration function to upgrade older extension settings schemas to desktop schema.
 */
export function migrateSettings(raw: unknown): Settings {
  if (!raw || typeof raw !== 'object') {
    return SettingsSchema.parse({});
  }
  const copy: Record<string, any> = { ...(raw as Record<string, any>) };

  // 1. position -> edge
  if (!copy.edge && copy.position) {
    if (copy.position === 'left' || copy.position === 'right' || copy.position === 'top') {
      copy.edge = copy.position;
    } else {
      copy.edge = 'top';
    }
  }

  // 2. width -> panelWidth
  if (copy.panelWidth === undefined && copy.width !== undefined) {
    const num = Number(copy.width);
    if (Number.isFinite(num)) {
      copy.panelWidth = Math.min(360, Math.max(320, num));
    }
  }

  // 3. disabledSites -> suppressWhenFullscreen
  if (copy.suppressWhenFullscreen === undefined) {
    copy.suppressWhenFullscreen = true;
  }

  return SettingsSchema.parse(copy);
}

export const MetricsPayloadSchema = z.object({
  version: z.string().max(20),
  dayBucket: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  bar_expands: z.number().int().min(0).max(100000),
  widget_usage: z.record(z.number().int().min(0).max(100000)).default({}),
});
export type MetricsPayload = z.infer<typeof MetricsPayloadSchema>;

export const FeedbackPayloadSchema = z.object({
  whatWorked: z.string().max(2000).optional().default(''),
  whatBroke: z.string().max(2000).optional().default(''),
  mostUsedWidget: z.string().max(100).optional().default(''),
  pricingWillingness: z.string().max(100).optional().default(''),
  email: z.string().email().max(255).optional().or(z.literal('')),
});
export type FeedbackPayload = z.infer<typeof FeedbackPayloadSchema>;

export const LicenseActivateReq = z.object({
  key: z.string().regex(LICENSE_KEY_REGEX, { message: 'Invalid license key format' }),
  instanceId: z.string().uuid({ message: 'instanceId must be a valid UUID' }),
  instanceName: z.string().min(1).max(60, { message: 'instanceName max 60 chars' }),
});
export type LicenseActivateRequest = z.infer<typeof LicenseActivateReq>;

export const LicenseValidateReq = z
  .object({
    key: z.string().regex(LICENSE_KEY_REGEX, { message: 'Invalid license key format' }).optional(),
    instanceId: z.string().uuid({ message: 'instanceId must be a valid UUID' }).optional(),
    token: z.string().min(10, { message: 'Invalid token' }).optional(),
  })
  .refine((data) => (data.key && data.instanceId) || data.token, {
    message: 'Must provide either (key and instanceId) or token',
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
  email: z.string().email({ message: 'Invalid email address' }).max(254, { message: 'Email must be at most 254 characters' }),
  source: z.string().max(60).optional(),
  turnstileToken: z.string().min(1, { message: 'Turnstile token is required' }),
  honeypot: z.string().optional(),
});
export type WaitlistRequest = z.infer<typeof WaitlistReq>;

export const LicenseDeactivateReq = z
  .object({
    key: z.string().regex(LICENSE_KEY_REGEX, { message: 'Invalid license key format' }).optional(),
    instanceId: z.string().uuid({ message: 'instanceId must be a valid UUID' }),
    token: z.string().min(10, { message: 'Invalid token' }).optional(),
  })
  .refine((data) => data.key || data.token, {
    message: 'Must provide either key or token',
  });
export type LicenseDeactivateRequest = z.infer<typeof LicenseDeactivateReq>;

export const LemonSqueezyWebhookSchema = z.object({
  meta: z
    .object({
      event_name: z.string(),
      event_id: z.string().optional(),
      custom_data: z.record(z.any()).optional(),
    })
    .passthrough(),
  data: z
    .object({
      id: z.union([z.string(), z.number()]).transform(String),
      type: z.string(),
      attributes: z
        .object({
          order_id: z.union([z.number(), z.string()]).optional(),
          subscription_id: z.union([z.number(), z.string()]).optional(),
          user_email: z.string().email().optional(),
          status: z.string().optional(),
          variant_id: z.union([z.number(), z.string()]).optional(),
          product_name: z.string().optional(),
          variant_name: z.string().optional(),
          renews_at: z.string().nullable().optional(),
          ends_at: z.string().nullable().optional(),
          trial_ends_at: z.string().nullable().optional(),
          first_order_item: z
            .object({
              variant_id: z.union([z.number(), z.string()]).optional(),
              product_name: z.string().optional(),
              variant_name: z.string().optional(),
            })
            .passthrough()
            .optional(),
        })
        .passthrough(),
    })
    .passthrough(),
});
export type LemonSqueezyWebhookPayload = z.infer<typeof LemonSqueezyWebhookSchema>;

// Aliases for compatibility
export const WaitlistRequestSchema = WaitlistReq;
export const LicenseActivateRequestSchema = LicenseActivateReq;
export const LicenseValidateRequestSchema = LicenseValidateReq;
export const LicenseDeactivateRequestSchema = LicenseDeactivateReq;
export const SyncLayoutPutRequestSchema = SyncPutReq;
export const SettingsSyncSchema = SettingsSchema;
export const LayoutSyncSchema = LayoutSchema;

export const SyncSectionSchema = z.object({
  updatedAt: z.number().int().nonnegative(),
});

export const SyncPayloadSchema = z.object({
  version: z.number().int().default(1),
  updatedAt: z.number().int().positive(),
  layout: z
    .object({
      data: LayoutSchema,
      updatedAt: z.number().int().nonnegative(),
    })
    .optional(),
  settings: z
    .object({
      data: SettingsSchema,
      updatedAt: z.number().int().nonnegative(),
    })
    .optional(),
  counters: z
    .object({
      data: z.array(
        z.object({
          id: z.string(),
          name: z.string().default('Counter'),
          title: z.string().optional(),
          count: z.number().default(0),
          lastDoneDay: z.string().optional(),
          streak: z.number().optional(),
          targetCount: z.number().optional(),
          unit: z.string().optional(),
          history: z.record(z.number()).optional(),
        })
      ),
      updatedAt: z.number().int().nonnegative(),
    })
    .optional(),
});
export type SyncPayload = z.infer<typeof SyncPayloadSchema>;

export const MediaStateSchema = z.object({
  sourceAppId: z.string().nullable(),
  sourceAppName: z.string().nullable(),
  title: z.string().nullable(),
  artist: z.string().nullable(),
  artwork: z.string().nullable(),
  playing: z.boolean(),
  volume: z.number(),
  currentTime: z.number(),
  duration: z.number(),
  updatedAt: z.number(),
  lastPlayedAt: z.number(),
});
export type MediaStateFromSchema = z.infer<typeof MediaStateSchema>;




