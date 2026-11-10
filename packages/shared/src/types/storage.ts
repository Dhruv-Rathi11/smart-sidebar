export type ThemeMode = 'dark' | 'light' | 'system';
export type BarPosition = 'right' | 'left' | 'top';
export type WidgetSize = 'icon' | 'compact' | 'expanded';

export interface SettingsSync {
  theme: ThemeMode;
  position: BarPosition;
  width: number;
  autoHide: boolean;
  disabledSites: string[];
  timezones: string[];
  accent: string;
}

export interface ProfileLayout {
  order: string[];
  enabled: Record<string, boolean>;
  sizes: Record<string, WidgetSize>;
}

export interface LayoutSync {
  version: number;
  profile: string;
  profiles: Record<string, ProfileLayout>;
  widgetSettings: Record<string, Record<string, any>>;
}

export interface TaskItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}

export type PomodoroMode = 'work' | 'shortBreak' | 'longBreak';

export interface PomodoroState {
  mode: PomodoroMode;
  startedAt: number | null;
  durationMs: number;
  pausedRemainingMs: number | null;
  completedToday: number;
  dayKey: string; // YYYY-MM-DD
}

export interface CustomCounter {
  id: string;
  title: string;
  count: number;
  targetCount?: number;
  unit?: string;
  history?: Record<string, number>;
}

export interface CountdownItem {
  id: string;
  title: string;
  targetDate: string; // ISO date string
  color?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string; // ISO string
  end: string;   // ISO string
  link?: string;
  isAllDay?: boolean;
}

export interface CalendarCache {
  fetchedAt: number;
  events: CalendarEvent[];
}

export interface LicenseLocal {
  token: string | null;
  key: string | null;
  plan: 'monthly' | 'yearly' | 'lifetime' | null;
  checkedAt: number;
  instanceId: string;
}

export interface ExtensionLocalStorage {
  tasks: TaskItem[];
  notes: string;
  pomodoro: PomodoroState;
  counters: CustomCounter[];
  countdowns: CountdownItem[];
  calendarCache: CalendarCache;
  license: LicenseLocal;
}

