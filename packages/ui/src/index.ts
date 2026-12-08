export * from './platform';
export * from './fakes';

// Widgets
export { ClockWidget } from './widgets/ClockWidget';
export { TasksWidget } from './widgets/TasksWidget';
export { NotesWidget } from './widgets/NotesWidget';
export { PomodoroWidget } from './widgets/PomodoroWidget';
export { MusicWidget } from './widgets/MusicWidget';
export { CalendarWidget } from './widgets/CalendarWidget';
export { CountersWidget } from './widgets/CountersWidget';
export { CountdownsWidget } from './widgets/CountdownsWidget';
export { DevGitHubWidget } from './widgets/DevGitHubWidget';
export { DevLeetCodeWidget } from './widgets/DevLeetCodeWidget';

// Components & Registry
export { ProGate } from './components/ProGate';
export * from './registry';

// Business Logic
export * from './lib/tasks';
export * from './lib/pomodoro';
export * from './lib/counters';
export * from './lib/countdowns';
export * from './lib/github';
export {
  ExperimentalLeetCodeProvider,
  defaultLeetCodeProvider,
  LEETCODE_CACHE_TTL_MS,
} from './lib/leetcode/provider';
export * from './lib/license';
export * from './lib/jwt';
export * from './lib/metrics';
export * from './lib/review';
export { setActiveStoragePort, getActiveStoragePort } from './lib/storage';
export { setActiveSchedulerPort, getActiveSchedulerPort } from './lib/alarms';
export { setActiveAuthPort, getActiveAuthPort } from './lib/calendar';
export { setActiveHttpPort, getActiveHttpPort } from './lib/http';
export * as tasksLib from './lib/tasks';
export * as pomodoroLib from './lib/pomodoro';
export * as countersLib from './lib/counters';
export * as countdownsLib from './lib/countdowns';
export * as calendarLib from './lib/calendar';
export * as githubLib from './lib/github';
export * as licenseLib from './lib/license';
export * as jwtLib from './lib/jwt';
export * as metricsLib from './lib/metrics';
export * as reviewLib from './lib/review';
export * as storageLib from './lib/storage';
export * as alarmsLib from './lib/alarms';
