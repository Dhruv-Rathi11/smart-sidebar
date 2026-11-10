import { useState } from 'preact/hooks';
import { GitHubStats } from '@slimbar/shared';
import { WidgetProps } from '../registry/types';

export function DevGitHubWidget({ size }: WidgetProps) {
  const [stats] = useState<GitHubStats>({
    username: 'dhruv',
    currentStreak: 21,
    longestStreak: 45,
    totalContributions: 620,
    lastUpdated: Date.now(),
  });

  return (
    <div class="sb-widget-card">
      <div class="sb-widget-header">
        <div class="sb-widget-title-group">
          <span>GitHub Activity</span>
        </div>
        <span style={{ fontSize: '11px', color: 'var(--sb-success)', fontWeight: 600 }}>
          ⚡ {stats.currentStreak} Days
        </span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: '11px', color: 'var(--sb-text-muted)' }}>Contributions</div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--sb-text-main)' }}>
            {stats.totalContributions}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '11px', color: 'var(--sb-text-muted)' }}>Longest Streak</div>
          <div style={{ fontSize: '14px', fontWeight: '600', color: 'var(--sb-text-main)' }}>
            {stats.longestStreak} days
          </div>
        </div>
      </div>
    </div>
  );
}

