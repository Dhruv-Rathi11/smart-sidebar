export const ALARM_NAMES = {
  POMODORO: 'pomodoro-end',
  POMODORO_LEGACY: 'slimbar:alarm:pomodoro',
  CALENDAR_POLL: 'calendar-refresh',
  CALENDAR_POLL_LEGACY: 'slimbar:alarm:calendar_poll',
  LICENSE_REFRESH: 'license-refresh',
  LICENSE_CHECK: 'slimbar:alarm:license_check',
  MEDIA_GC: 'media-gc',
  SYNC_LAYOUT: 'sync-layout',
  METRICS_FLUSH: 'metrics-flush',
} as const;

export async function schedulePomodoroAlarm(remainingMs: number): Promise<void> {
  await clearPomodoroAlarm();
  if (remainingMs <= 0) return;

  const when = Date.now() + remainingMs;
  chrome.alarms.create(ALARM_NAMES.POMODORO, { when });
}

export async function clearPomodoroAlarm(): Promise<void> {
  await chrome.alarms.clear(ALARM_NAMES.POMODORO);
  await chrome.alarms.clear(ALARM_NAMES.POMODORO_LEGACY);
}

export function setupPeriodicAlarms(): void {
  // Poll calendar every 15 minutes
  chrome.alarms.create(ALARM_NAMES.CALENDAR_POLL, {
    periodInMinutes: 15,
  });

  // Check license validity every 24 hours ('license-refresh')
  chrome.alarms.create(ALARM_NAMES.LICENSE_REFRESH, {
    periodInMinutes: 60 * 24,
  });

  // Media garbage collection every 1 minute
  chrome.alarms.create(ALARM_NAMES.MEDIA_GC, {
    periodInMinutes: 1,
  });

  // End-to-end encrypted cloud sync every 30 minutes
  chrome.alarms.create(ALARM_NAMES.SYNC_LAYOUT, {
    periodInMinutes: 30,
  });

  // Daily anonymous aggregate metrics flush (only if opt-in enabled)
  chrome.alarms.create(ALARM_NAMES.METRICS_FLUSH, {
    periodInMinutes: 60 * 24,
  });
}

