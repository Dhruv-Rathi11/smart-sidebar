import { LayoutSync, WidgetId, WidgetSize } from '@slimbar/shared';
import { WidgetDef, WidgetProps, WidgetRegistryEntry } from './types';
import { WidgetFrame } from './WidgetFrame';
import { ClockWidget } from '../widgets/ClockWidget';
import { MusicWidget } from '../widgets/MusicWidget';
import { TasksWidget } from '../widgets/TasksWidget';
import { NotesWidget } from '../widgets/NotesWidget';
import { PomodoroWidget } from '../widgets/PomodoroWidget';
import { DevLeetCodeWidget } from '../widgets/DevLeetCodeWidget';
import { DevGitHubWidget } from '../widgets/DevGitHubWidget';
import { CalendarWidget } from '../widgets/CalendarWidget';
import { CountersWidget } from '../widgets/CountersWidget';
import { CountdownsWidget } from '../widgets/CountdownsWidget';

export * from './types';
export * from './WidgetFrame';
export * from './ErrorBoundary';
export * from './layoutEngine';

const widgetRegistry = new Map<string, WidgetDef>();

export function registerWidget(def: WidgetDef): void {
  widgetRegistry.set(def.id, def);
}

export function unregisterWidget(id: string): void {
  widgetRegistry.delete(id);
}

export function getWidget(id: string): WidgetDef | undefined {
  return widgetRegistry.get(id);
}

export function getAllWidgets(): WidgetDef[] {
  return Array.from(widgetRegistry.values());
}

/**
 * Returns the enabled widgets in profile order according to layout and profile.
 */
export function getEnabledWidgets(layout?: LayoutSync | null, profileName?: string): WidgetDef[] {
  if (!layout) {
    return Array.from(widgetRegistry.values()).filter((w) => w.defaultEnabled);
  }

  const profileKey = profileName || layout.profile || 'study';
  const currentProfile = layout.profiles?.[profileKey] || layout.profiles?.study;

  if (!currentProfile) {
    return Array.from(widgetRegistry.values()).filter((w) => w.defaultEnabled);
  }

  const order = currentProfile.order || [];
  const enabledMap = currentProfile.enabled || {};

  const result: WidgetDef[] = [];
  const visited = new Set<string>();

  // 1. Follow profile.order
  for (const id of order) {
    const def = widgetRegistry.get(id);
    if (def) {
      const isEnabled = enabledMap[id] !== undefined ? enabledMap[id] : def.defaultEnabled;
      if (isEnabled) {
        result.push(def);
      }
      visited.add(id);
    }
  }

  // 2. Any registered widgets not visited
  for (const [id, def] of widgetRegistry.entries()) {
    if (!visited.has(id)) {
      const isEnabled = enabledMap[id] !== undefined ? enabledMap[id] : def.defaultEnabled;
      if (isEnabled) {
        result.push(def);
      }
    }
  }

  return result;
}

// Register standard widgets
registerWidget({
  id: 'clock',
  name: 'Clock',
  icon: '🕐',
  defaultEnabled: true,
  sizes: ['compact', 'expanded'],
  Component: ClockWidget as any,
  settingsSchema: {
    timezones: {
      type: 'list',
      label: 'World Clock Timezones',
      default: ['UTC', 'America/New_York', 'Asia/Tokyo'],
    },
    showSeconds: {
      type: 'string',
      label: 'Show Seconds in Expanded View (true/false)',
      default: 'false',
    },
  },
});

registerWidget({
  id: 'music',
  name: 'Music Control',
  icon: '🎵',
  defaultEnabled: true,
  sizes: ['compact', 'expanded'],
  Component: MusicWidget as any,
});

registerWidget({
  id: 'tasks',
  name: 'Tasks',
  icon: '✅',
  defaultEnabled: true,
  sizes: ['compact', 'expanded'],
  Component: TasksWidget as any,
});

registerWidget({
  id: 'notes',
  name: 'Notes',
  icon: '📝',
  defaultEnabled: true,
  sizes: ['compact', 'expanded'],
  Component: NotesWidget as any,
});

registerWidget({
  id: 'pomodoro',
  name: 'Pomodoro',
  icon: '⏱️',
  defaultEnabled: true,
  sizes: ['compact', 'expanded'],
  Component: PomodoroWidget as any,
  settingsSchema: {
    focusMin: {
      type: 'number',
      label: 'Focus Interval (minutes)',
      default: 25,
    },
    shortMin: {
      type: 'number',
      label: 'Short Break (minutes)',
      default: 5,
    },
  },
});

registerWidget({
  id: 'dev-leetcode',
  name: 'LeetCode',
  icon: '💻',
  defaultEnabled: false,
  sizes: ['compact', 'expanded'],
  Component: DevLeetCodeWidget as any,
  settingsSchema: {
    dailyTarget: {
      type: 'number',
      label: 'Daily Problem Target',
      default: 3,
    },
    username: {
      type: 'string',
      label: 'LeetCode Username (Optional for experimental sync)',
      default: '',
    },
  },
});

registerWidget({
  id: 'dev-github',
  name: 'GitHub',
  icon: '🐙',
  defaultEnabled: false,
  sizes: ['compact', 'expanded'],
  Component: DevGitHubWidget as any,
  settingsSchema: {
    username: {
      type: 'string',
      label: 'GitHub Username',
      default: '',
    },
    token: {
      type: 'string',
      label: 'Personal Access Token (Optional read-only, stored locally)',
      default: '',
    },
  },
});

registerWidget({
  id: 'calendar',
  name: 'Calendar',
  icon: '📅',
  defaultEnabled: false,
  sizes: ['compact', 'expanded'],
  Component: CalendarWidget as any,
});

registerWidget({
  id: 'countdowns',
  name: 'Countdowns',
  icon: '⏳',
  defaultEnabled: false,
  sizes: ['compact', 'expanded'],
  Component: CountdownsWidget as any,
  settingsSchema: {
    notifyOnCompletion: {
      type: 'string',
      label: 'Notify on Event Finish (true/false)',
      default: 'true',
    },
  },
});

registerWidget({
  id: 'counters',
  name: 'Counters',
  icon: '🔢',
  defaultEnabled: false,
  sizes: ['compact', 'expanded'],
  Component: CountersWidget as any,
  settingsSchema: {
    defaultTarget: {
      type: 'number',
      label: 'Default Daily Habit Goal',
      default: 8,
    },
  },
});

// Backward compatibility with legacy layoutEngine
export const WIDGET_REGISTRY: Record<string, WidgetRegistryEntry> = {
  clock: { id: 'clock', name: 'Clock', icon: 'Clock', component: ClockWidget as any },
  music: { id: 'music', name: 'Music Control', icon: 'Music', component: MusicWidget as any },
  tasks: { id: 'tasks', name: 'Tasks', icon: 'CheckSquare', component: TasksWidget as any },
  notes: { id: 'notes', name: 'Notes', icon: 'FileText', component: NotesWidget as any },
  pomodoro: { id: 'pomodoro', name: 'Pomodoro', icon: 'Timer', component: PomodoroWidget as any },
  'dev-leetcode': { id: 'dev-leetcode', name: 'LeetCode', icon: 'Code2', component: DevLeetCodeWidget as any },
  'dev-github': { id: 'dev-github', name: 'GitHub', icon: 'GitBranch', component: DevGitHubWidget as any },
  calendar: { id: 'calendar', name: 'Calendar', icon: 'Calendar', component: CalendarWidget as any },
  countdowns: { id: 'countdowns', name: 'Countdowns', icon: 'Hourglass', component: CountdownsWidget as any },
  counters: { id: 'counters', name: 'Counters', icon: 'PlusCircle', component: CountersWidget as any },
};

