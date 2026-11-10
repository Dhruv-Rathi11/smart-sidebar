import { z } from 'zod';

export const ThemeModeSchema = z.enum(['dark', 'light', 'system']);
export const BarPositionSchema = z.enum(['right', 'left', 'top']);
export const WidgetSizeSchema = z.enum(['icon', 'compact', 'expanded']);

export const SettingsSyncSchema = z.object({
  theme: ThemeModeSchema.default('system'),
  position: BarPositionSchema.default('right'),
  width: z.number().min(300).max(480).default(340),
  autoHide: z.boolean().default(false),
  disabledSites: z.array(z.string()).default([]),
  timezones: z.array(z.string()).default([]),
  accent: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#3b82f6'),
});

export const ProfileLayoutSchema = z.object({
  order: z.array(z.string()),
  enabled: z.record(z.boolean()),
  sizes: z.record(WidgetSizeSchema),
});

export const LayoutSyncSchema = z.object({
  version: z.number().default(1),
  profile: z.string().default('study'),
  profiles: z.record(ProfileLayoutSchema),
  widgetSettings: z.record(z.record(z.any())).default({}),
});

export const TaskItemSchema = z.object({
  id: z.string(),
  text: z.string().min(1).max(500),
  done: z.boolean(),
  createdAt: z.number(),
});

export const PomodoroModeSchema = z.enum(['work', 'shortBreak', 'longBreak']);

export const PomodoroStateSchema = z.object({
  mode: PomodoroModeSchema.default('work'),
  startedAt: z.number().nullable().default(null),
  durationMs: z.number().default(25 * 60 * 1000),
  pausedRemainingMs: z.number().nullable().default(null),
  completedToday: z.number().default(0),
  dayKey: z.string().default(new Date().toISOString().slice(0, 10)),
});

export const CustomCounterSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(100),
  count: z.number().default(0),
  targetCount: z.number().optional(),
  unit: z.string().optional(),
  history: z.record(z.number()).optional(),
});

export const CountdownItemSchema = z.object({
  id: z.string(),
  title: z.string().min(1).max(100),
  targetDate: z.string(),
  color: z.string().optional(),
});

export const CalendarEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  start: z.string(),
  end: z.string(),
  link: z.string().url().optional(),
  isAllDay: z.boolean().optional(),
});

export const CalendarCacheSchema = z.object({
  fetchedAt: z.number(),
  events: z.array(CalendarEventSchema),
});

export const LicenseLocalSchema = z.object({
  token: z.string().nullable().default(null),
  key: z.string().nullable().default(null),
  plan: z.enum(['monthly', 'yearly', 'lifetime']).nullable().default(null),
  checkedAt: z.number().default(0),
  instanceId: z.string(),
});

