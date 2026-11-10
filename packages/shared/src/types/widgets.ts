import { WidgetSize } from './storage';

export type WidgetId =
  | 'clock'
  | 'calendar'
  | 'music'
  | 'tasks'
  | 'pomodoro'
  | 'dev-github'
  | 'dev-leetcode'
  | 'countdowns'
  | 'counters';

export interface WidgetManifest {
  id: WidgetId;
  name: string;
  description: string;
  icon: string;
  category: 'core' | 'dev' | 'utility';
  defaultSize: WidgetSize;
  supportedSizes: WidgetSize[];
  isPro?: boolean;
}

export interface LeetCodeStats {
  username: string;
  totalSolved: number;
  easySolved: number;
  mediumSolved: number;
  hardSolved: number;
  ranking: number;
  streak: number;
  lastUpdated: number;
}

export interface GitHubStats {
  username: string;
  currentStreak: number;
  longestStreak: number;
  totalContributions: number;
  lastUpdated: number;
}

