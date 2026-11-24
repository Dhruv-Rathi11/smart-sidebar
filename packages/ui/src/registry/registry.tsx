import { WidgetId } from '@slimbar/shared';
import { WidgetRegistryEntry } from './types';
import { ClockWidget } from '../widgets/ClockWidget';
import { CalendarWidget } from '../widgets/CalendarWidget';
import { MusicWidget } from '../widgets/MusicWidget';
import { TasksWidget } from '../widgets/TasksWidget';
import { PomodoroWidget } from '../widgets/PomodoroWidget';
import { DevLeetCodeWidget } from '../widgets/DevLeetCodeWidget';
import { DevGitHubWidget } from '../widgets/DevGitHubWidget';

export const WIDGET_REGISTRY: Record<WidgetId, WidgetRegistryEntry> = {
  clock: {
    id: 'clock',
    name: 'Clock',
    icon: 'Clock',
    component: ClockWidget,
  },
  calendar: {
    id: 'calendar',
    name: 'Calendar',
    icon: 'Calendar',
    component: CalendarWidget,
  },
  music: {
    id: 'music',
    name: 'Music Control',
    icon: 'Music',
    component: MusicWidget,
  },
  tasks: {
    id: 'tasks',
    name: 'Tasks',
    icon: 'CheckSquare',
    component: TasksWidget,
  },
  pomodoro: {
    id: 'pomodoro',
    name: 'Pomodoro',
    icon: 'Timer',
    component: PomodoroWidget,
  },
  'dev-leetcode': {
    id: 'dev-leetcode',
    name: 'LeetCode',
    icon: 'Code2',
    component: DevLeetCodeWidget,
  },
  'dev-github': {
    id: 'dev-github',
    name: 'GitHub',
    icon: 'GitBranch',
    component: DevGitHubWidget,
  },
  countdowns: {
    id: 'countdowns',
    name: 'Countdowns',
    icon: 'Hourglass',
    component: TasksWidget, // Reuses list pattern
  },
  counters: {
    id: 'counters',
    name: 'Counters',
    icon: 'PlusCircle',
    component: TasksWidget, // Reuses list pattern
  },
};

