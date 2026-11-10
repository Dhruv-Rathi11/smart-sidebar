import { useEffect, useState } from 'preact/hooks';
import { LeetCodeStats } from '@slimbar/shared';
import { WidgetProps } from '../registry/types';

export function DevLeetCodeWidget({ size }: WidgetProps) {
  const [stats, setStats] = useState<LeetCodeStats>({
    username: 'dhruv_coder',
    totalSolved: 342,
    easySolved: 154,
    mediumSolved: 160,
    hardSolved: 28,
    ranking: 42100,
    streak: 14,
    lastUpdated: Date.now(),
  });

  return (
    <div class="sb-widget-card">
      <div class="sb-widget-header">
        <div class="sb-widget-title-group">
          <span>LeetCode Streak</span>
        </div>
        <span style={{ fontSize: '11px', color: 'var(--sb-warning)', fontWeight: 600 }}>
          🔥 {stats.streak} Days
        </span>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: '11px', color: 'var(--sb-text-muted)' }}>Solved</div>
          <div style={{ fontSize: '18px', fontWeight: '700', color: 'var(--sb-text-main)' }}>
            {stats.totalSolved}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', fontSize: '11px' }}>
          <div style={{ textAlign: 'center' }}>
            <span style={{ color: '#10b981', fontWeight: 600 }}>{stats.easySolved}</span>
            <div style={{ color: 'var(--sb-text-subtle)', fontSize: '9px' }}>Easy</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <span style={{ color: '#f59e0b', fontWeight: 600 }}>{stats.mediumSolved}</span>
            <div style={{ color: 'var(--sb-text-subtle)', fontSize: '9px' }}>Med</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <span style={{ color: '#ef4444', fontWeight: 600 }}>{stats.hardSolved}</span>
            <div style={{ color: 'var(--sb-text-subtle)', fontSize: '9px' }}>Hard</div>
          </div>
        </div>
      </div>

      <a
        href="https://leetcode.com/problemset/all/"
        target="_blank"
        rel="noreferrer"
        style={{
          display: 'block',
          textAlign: 'center',
          fontSize: '11px',
          color: 'var(--sb-accent)',
          textDecoration: 'none',
          padding: '4px',
          background: 'var(--sb-surface-subtle)',
          borderRadius: '4px',
          marginTop: '2px',
        }}
      >
        Today's Daily Problem ↗
      </a>
    </div>
  );
}

