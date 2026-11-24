import type { SchedulerPort } from '@slimbar/shared';
import { FakeSchedulerPort } from '../fakes';

let activeSchedulerPort: SchedulerPort = new FakeSchedulerPort();

export function setActiveSchedulerPort(port: SchedulerPort): void {
  activeSchedulerPort = port;
}

export function getActiveSchedulerPort(): SchedulerPort {
  return activeSchedulerPort;
}

export async function schedulePomodoroAlarm(
  remainingMs: number,
  scheduler: SchedulerPort = activeSchedulerPort
): Promise<void> {
  await clearPomodoroAlarm(scheduler);
  if (remainingMs <= 0) return;
  const when = Date.now() + remainingMs;
  await scheduler.scheduleAt('pomodoro-end', when);
}

export async function clearPomodoroAlarm(
  scheduler: SchedulerPort = activeSchedulerPort
): Promise<void> {
  await scheduler.cancel('pomodoro-end');
}
