import { z } from 'zod';
import { LayoutSyncSchema } from './storage';

export const ExportedLayoutSchema = z.object({
  format: z.literal('slimbar-profile'),
  exportVersion: z.number().default(1),
  exportedAt: z.number(),
  layout: LayoutSyncSchema,
});

export type ExportedLayout = z.infer<typeof ExportedLayoutSchema>;

