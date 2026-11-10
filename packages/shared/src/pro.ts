export type ProFeature =
  | 'multi_calendar'
  | 'cloud_sync'
  | 'unlimited_profiles'
  | 'pomodoro_stats'
  | 'custom_sounds'
  | 'integrations';

export const PRO_FEATURES: Record<ProFeature, { name: string; description: string }> = {
  multi_calendar: {
    name: 'Multiple Calendars',
    description: 'Sync multiple Google and Outlook calendar accounts simultaneously.',
  },
  cloud_sync: {
    name: 'Encrypted Cloud Sync',
    description: 'End-to-end encrypted backup and sync of layout profiles and settings.',
  },
  unlimited_profiles: {
    name: 'Unlimited Profiles',
    description: 'Create unlimited specialized layouts (Study, Work, Gaming, Research).',
  },
  pomodoro_stats: {
    name: 'Deep Focus Analytics',
    description: 'Detailed daily, weekly, and monthly productivity session statistics.',
  },
  custom_sounds: {
    name: 'Custom Chimes & Alerts',
    description: 'Upload custom audio tones and chimes for Pomodoro timers.',
  },
  integrations: {
    name: 'Third-Party Integrations',
    description: 'Direct bi-directional sync with Todoist, Notion, and GitHub.',
  },
};

export function isProFeature(feature: string): feature is ProFeature {
  return feature in PRO_FEATURES;
}

