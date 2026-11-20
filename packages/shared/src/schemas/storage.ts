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
  focusMin: z.number().default(25),
  shortMin: z.number().default(5),
  longMin: z.number().default(15),
  longEvery: z.number().default(4),
  autoCycle: z.boolean().default(false),
  siteRunMode: z.enum(['all', 'whitelist']).default('all'),
  allowedSites: z.array(z.string()).default([]),
  anonymousTelemetry: z.boolean().default(false),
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
  name: z.string().min(1).max(100).optional(),
  title: z.string().min(1).max(100).optional(),
  count: z.number().default(0),
  lastDoneDay: z.string().optional(),
  streak: z.number().default(0).optional(),
  targetCount: z.number().optional(),
  unit: z.string().optional(),
  history: z.record(z.number()).optional(),
}).transform((val) => ({
  ...val,
  name: val.name || val.title || 'Counter',
  title: val.title || val.name || 'Counter',
}));

export const CountdownItemSchema = z.object({
  id: z.string(),
  label: z.string().min(1).max(100).optional(),
  title: z.string().min(1).max(100).optional(),
  targetDate: z.string(),
  color: z.string().optional(),
}).transform((val) => ({
  ...val,
  label: val.label || val.title || 'Countdown',
  title: val.title || val.label || 'Countdown',
}));

export const CalendarEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  start: z.string(),
  end: z.string(),
  allDay: z.boolean().optional(),
  isAllDay: z.boolean().optional(),
  htmlLink: z.string().optional(),
  link: z.string().optional(),
  location: z.string().optional(),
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

export const GitHubCacheSchema = z.object({
  username: z.string().default(''),
  currentStreak: z.number().default(0),
  longestStreak: z.number().default(0),
  totalContributions: z.number().default(0),
  fetchedAt: z.number().default(0),
  token: z.string().optional(),
  rateLimitReset: z.number().optional(),
});

export const LeetCodeStateSchema = z.object({
  username: z.string().default(''),
  mode: z.enum(['manual', 'experimental']).default('manual'),
  dailyTarget: z.number().default(3),
  solvedToday: z.number().default(0),
  totalSolved: z.number().default(0),
  easySolved: z.number().default(0),
  mediumSolved: z.number().default(0),
  hardSolved: z.number().default(0),
  streak: z.number().default(0),
  lastDoneDay: z.string().optional(),
  dayKey: z.string().optional(),
  fetchedAt: z.number().default(0),
});

