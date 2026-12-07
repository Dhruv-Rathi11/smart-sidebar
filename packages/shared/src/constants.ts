export const PLANS = {
  FREE: 'free',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
  LIFETIME: 'lifetime',
} as const;
export type PlanType = (typeof PLANS)[keyof typeof PLANS];

export const PRICING_TIERS = {
  monthly: {
    id: 'monthly',
    name: 'Pro Monthly',
    priceInr: 99,
    priceUsd: 2.99,
    interval: 'month',
    period: '/ month',
    description: 'Flexible monthly billing for active professionals.',
  },
  yearly: {
    id: 'yearly',
    name: 'Pro Yearly',
    priceInr: 799,
    priceUsd: 19.99,
    interval: 'year',
    period: '/ year',
    description: 'Best value! Save over 33% compared to monthly.',
    popular: true,
  },
  lifetime: {
    id: 'lifetime',
    name: 'Pro Lifetime',
    priceInr: 1999,
    priceUsd: 49.99,
    interval: 'once',
    period: 'one-time',
    description: 'Pay once, enjoy lifetime updates and synced devices forever.',
  },
} as const;

export const LEMON_SQUEEZY_VARIANTS: Record<string, 'monthly' | 'yearly' | 'lifetime'> = {
  'variant_monthly': 'monthly',
  'variant_yearly': 'yearly',
  'variant_lifetime': 'lifetime',
};

export function resolvePlanFromVariant(
  variantId?: string | number | null,
  productOrVariantName?: string | null,
  customVariantMap?: Record<string, string>
): 'monthly' | 'yearly' | 'lifetime' {
  if (variantId != null) {
    const vStr = String(variantId).trim();
    if (customVariantMap && customVariantMap[vStr]) {
      const p = customVariantMap[vStr];
      if (p === 'monthly' || p === 'yearly' || p === 'lifetime') return p;
    }
    if (LEMON_SQUEEZY_VARIANTS[vStr]) {
      return LEMON_SQUEEZY_VARIANTS[vStr]!;
    }
  }

  // Fallback to product or variant name matching
  const name = (productOrVariantName || '').toLowerCase();
  if (name.includes('life')) return 'lifetime';
  if (name.includes('month')) return 'monthly';
  if (name.includes('year')) return 'yearly';

  return 'yearly';
}

export const FREE_LIMITS = {
  profiles: 2,
  calendars: 1,
  themes: 2,
  customCounters: 3,
} as const;

export const PRO_LIMITS = {
  profiles: Infinity,
  calendars: Infinity,
  themes: Infinity,
  customCounters: Infinity,
  maxDevices: 3,
} as const;

export const LICENSE_GRACE_DAYS = 7;
export const TOKEN_TTL_DAYS = 7;

// Environment-driven API base URL
export const API_BASE_URL =
  (typeof globalThis !== 'undefined' && (globalThis as any).process?.env?.SLIMBAR_API_BASE_URL) ||
  'https://api.slimbar.dev/v1';

export const STORAGE_KEYS = {
  SETTINGS: 'slimbar:settings',
  LAYOUT: 'slimbar:layout',
  TASKS: 'slimbar:tasks',
  NOTES: 'slimbar:notes',
  POMODORO: 'slimbar:pomodoro',
  COUNTERS: 'slimbar:counters',
  COUNTDOWNS: 'slimbar:countdowns',
  CALENDAR_CACHE: 'slimbar:calendar_cache',
  LICENSE: 'slimbar:license',
} as const;

export const SESSION_KEYS = {
  ACTIVE_MEDIA_TAB: 'slimbar:session:active_media_tab',
  TAB_MEDIA_STATES: 'slimbar:session:tab_media_states',
} as const;

export const DEFAULT_SETTINGS = {
  theme: 'system' as const,
  edge: 'top' as const,
  panelWidth: 340,
  suppressWhenFullscreen: true,
  pauseHotEdge: false,
  pauseHotEdgeUntil: null,
  triggerWidthPx: 400,
  dwellMs: 200,
  hideDelayMs: 400,
  animationMs: 180,
  startAtLogin: false,
  reduceMotionOverride: false,
  soundEnabled: true,
  shortcuts: {
    'toggle-bar': 'Alt+S',
    'pomodoro-toggle': 'Alt+Shift+P',
    'play-pause': 'MediaPlayPause',
    'next': 'MediaTrackNext',
    'prev': 'MediaTrackPrevious',
  },
  timezones: ['UTC', 'Asia/Kolkata'],
  accent: '#3b82f6',
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  longEvery: 4,
  autoCycle: false,
  siteRunMode: 'all' as const,
  allowedSites: [] as string[],
  anonymousTelemetry: false,
  // Backward compatibility fields
  position: 'right' as const,
  width: 340,
  autoHide: false,
  disabledSites: ['chrome://', 'chrome-extension://', 'accounts.google.com'],
};

export const DEFAULT_LAYOUT = {
  version: 1,
  profile: 'study',
  profiles: {
    study: {
      order: ['pomodoro', 'music', 'tasks', 'dev-leetcode', 'clock'],
      enabled: {
        pomodoro: true,
        music: true,
        tasks: true,
        clock: true,
        'dev-leetcode': false,
        calendar: false,
        'dev-github': false,
        countdowns: false,
        counters: false,
      },
      sizes: {
        pomodoro: 'compact' as const,
        music: 'compact' as const,
        tasks: 'compact' as const,
        'dev-leetcode': 'compact' as const,
        clock: 'compact' as const,
      },
    },
    work: {
      order: ['calendar', 'tasks', 'music', 'dev-github', 'clock'],
      enabled: {
        calendar: true,
        tasks: true,
        music: true,
        clock: true,
        'dev-github': false,
        pomodoro: false,
        'dev-leetcode': false,
        countdowns: false,
        counters: false,
      },
      sizes: {
        calendar: 'expanded' as const,
        tasks: 'expanded' as const,
        music: 'compact' as const,
        'dev-github': 'compact' as const,
        clock: 'compact' as const,
      },
    },
    chill: {
      order: ['music', 'clock', 'counters'],
      enabled: {
        music: true,
        clock: true,
        counters: true,
        calendar: false,
        tasks: false,
        pomodoro: false,
        'dev-leetcode': false,
        'dev-github': false,
        countdowns: false,
      },
      sizes: {
        music: 'expanded' as const,
        clock: 'compact' as const,
        counters: 'compact' as const,
      },
    },
  },
  widgetSettings: {},
};

export const BUILT_IN_WIDGETS = [
  {
    id: 'clock',
    name: 'Clock & Timezones',
    description: 'Current local time and multi-city world clock',
    icon: 'Clock',
    category: 'core',
    defaultSize: 'compact' as const,
    supportedSizes: ['icon', 'compact', 'expanded'] as const,
  },
  {
    id: 'calendar',
    name: 'Google Calendar',
    description: "Today's agenda, countdown to next event, and meet links",
    icon: 'Calendar',
    category: 'core',
    defaultSize: 'compact' as const,
    supportedSizes: ['compact', 'expanded'] as const,
  },
  {
    id: 'music',
    name: 'Universal Music Control',
    description: 'Control media playback across YouTube, Spotify, and other tabs',
    icon: 'Music',
    category: 'core',
    defaultSize: 'compact' as const,
    supportedSizes: ['icon', 'compact', 'expanded'] as const,
  },
  {
    id: 'tasks',
    name: 'Tasks & Notes',
    description: 'Quick task list with tick marks and auto-saving scratchpad',
    icon: 'CheckSquare',
    category: 'core',
    defaultSize: 'compact' as const,
    supportedSizes: ['compact', 'expanded'] as const,
  },
  {
    id: 'pomodoro',
    name: 'Pomodoro Timer',
    description: 'Focus timer with 25/5 intervals and audio chimes',
    icon: 'Timer',
    category: 'core',
    defaultSize: 'compact' as const,
    supportedSizes: ['icon', 'compact', 'expanded'] as const,
  },
  {
    id: 'dev-leetcode',
    name: 'LeetCode Streak',
    description: 'Daily LeetCode streak counter and problem statistics',
    icon: 'Code2',
    category: 'dev',
    defaultSize: 'compact' as const,
    supportedSizes: ['icon', 'compact', 'expanded'] as const,
  },
  {
    id: 'dev-github',
    name: 'GitHub Contributions',
    description: 'GitHub daily contribution streak and activity',
    icon: 'GitBranch',
    category: 'dev',
    defaultSize: 'compact' as const,
    supportedSizes: ['icon', 'compact', 'expanded'] as const,
  },
  {
    id: 'countdowns',
    name: 'Event Countdowns',
    description: 'Countdowns to exams, hackathons, and project deadlines',
    icon: 'Hourglass',
    category: 'utility',
    defaultSize: 'compact' as const,
    supportedSizes: ['compact', 'expanded'] as const,
  },
  {
    id: 'counters',
    name: 'Habit Counters',
    description: 'Custom incremental counters for water, reps, or habits',
    icon: 'PlusCircle',
    category: 'utility',
    defaultSize: 'compact' as const,
    supportedSizes: ['compact', 'expanded'] as const,
  },
];
