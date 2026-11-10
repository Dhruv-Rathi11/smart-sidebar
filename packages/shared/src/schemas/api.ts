import { z } from 'zod';

export const WaitlistRequestSchema = z.object({
  email: z.string().email(),
  source: z.string().max(100).default('web_landing'),
  turnstileToken: z.string().min(1),
});

export const LicenseActivateRequestSchema = z.object({
  key: z.string().trim().min(8).max(64),
  instanceId: z.string().uuid(),
  deviceName: z.string().max(100).default('Chrome Browser'),
});

export const LicenseValidateRequestSchema = z.object({
  token: z.string().min(10),
});

export const LicenseDeactivateRequestSchema = z.object({
  token: z.string().min(10),
  instanceId: z.string().uuid(),
});

export const SyncLayoutGetRequestSchema = z.object({
  token: z.string().min(10),
});

export const SyncLayoutPutRequestSchema = z.object({
  token: z.string().min(10),
  ciphertext: z.string().min(1),
  iv: z.string().min(1),
  salt: z.string().min(1),
  version: z.number().int().positive(),
});

export const LemonSqueezyWebhookSchema = z.object({
  meta: z.object({
    event_name: z.string(),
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
      first_order_item: z.object({
        variant_id: z.number().optional(),
        product_name: z.string().optional(),
      }).optional(),
    }),
  }),
});

