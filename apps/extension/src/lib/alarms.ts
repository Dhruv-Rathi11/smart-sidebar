export const ALARM_NAMES = {
  POMODORO: 'slimbar:alarm:pomodoro',
  CALENDAR_POLL: 'slimbar:alarm:calendar_poll',
  LICENSE_CHECK: 'slimbar:alarm:license_check',
  MEDIA_GC: 'media-gc',
} as const;

export async function schedulePomodoroAlarm(remainingMs: number): Promise<void> {
  await chrome.alarms.clear(ALARM_NAMES.POMODORO);
  if (remainingMs <= 0) return;

  const when = Date.now() + remainingMs;
  chrome.alarms.create(ALARM_NAMES.POMODORO, { when });
}

export async function clearPomodoroAlarm(): Promise<void> {
  await chrome.alarms.clear(ALARM_NAMES.POMODORO);
}

export function setupPeriodicAlarms(): void {
  // Poll calendar every 15 minutes
  chrome.alarms.create(ALARM_NAMES.CALENDAR_POLL, {
    periodInMinutes: 15,
  });

  // Check license validity every 24 hours
  chrome.alarms.create(ALARM_NAMES.LICENSE_CHECK, {
    periodInMinutes: 60 * 24,
  });

  // Media garbage collection every 1 minute
  chrome.alarms.create(ALARM_NAMES.MEDIA_GC, {
    periodInMinutes: 1,
  });
}

