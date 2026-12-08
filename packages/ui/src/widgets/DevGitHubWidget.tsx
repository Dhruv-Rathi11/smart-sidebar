import { useEffect, useRef, useState } from 'preact/hooks';
import type { StatsErrorCode } from '@slimbar/shared';
import { WidgetProps } from '../registry/types';
import type { GitHubStreakResult } from '../lib/github';
import { useDockExpanded, useStats } from '../platform/PlatformContext';
import { getGitHubCache, setGitHubCache, watchGitHubCache } from '../lib/storage';

const MANUAL_REFRESH_COOLDOWN_MS = 60_000;

function formatStatsErrorMessage(error: StatsErrorCode): string {
  switch (error) {
    case 'no_username':
      return 'Add your username';
    case 'invalid_username':
      return 'Invalid GitHub username';
    case 'not_found':
      return 'User not found';
    case 'rate_limited':
      return 'Temporarily rate-limited';
    default:
      return 'Temporarily unavailable';
  }
}

export function DevGitHubWidget({ size = 'compact' }: WidgetProps) {
  const statsPort = useStats();
  const isDockExpanded = useDockExpanded();
  const [stats, setStats] = useState<GitHubStreakResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [showConfig, setShowConfig] = useState(false);
  const [cooldownNotice, setCooldownNotice] = useState<string | null>(null);
  const lastManualRefreshRef = useRef<number>(0);

  const loadData = async (force: boolean = false) => {
    const cache = await getGitHubCache();
    const username = cache.username?.trim();

    if (!username) {
      setStats({
        username: '',
        currentStreak: 0,
        longestStreak: 0,
        totalContributions: 0,
        fetchedAt: 0,
      });
      return;
    }

    setUsernameInput(username);
    if (cache.token) setTokenInput(cache.token);

    // Display local cached snapshot first
    if (cache.fetchedAt > 0) {
      setStats({
        username: cache.username,
        currentStreak: cache.currentStreak,
        longestStreak: cache.longestStreak,
        totalContributions: cache.totalContributions,
        fetchedAt: cache.fetchedAt,
      });
    } else {
      setStats({
        username,
        currentStreak: 0,
        longestStreak: 0,
        totalContributions: 0,
        fetchedAt: 0,
      });
    }

    // Never hit the network when the bar is collapsed unless user manually refreshes
    if (!force && !isDockExpanded) {
      return;
    }

    if (force) {
      const elapsed = Date.now() - lastManualRefreshRef.current;
      if (lastManualRefreshRef.current > 0 && elapsed < MANUAL_REFRESH_COOLDOWN_MS) {
        const waitSec = Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - elapsed) / 1000);
        setCooldownNotice(`Please wait ${waitSec}s before refreshing again.`);
        return;
      }
      lastManualRefreshRef.current = Date.now();
      setCooldownNotice(null);
    }

    if (!statsPort) {
      return;
    }

    setLoading(true);
    try {
      const res = await statsPort.getGitHubStats(username, {
        token: cache.token,
        forceRefresh: force,
      });

      if (res.ok) {
        const nextStats: GitHubStreakResult = {
          username: res.data.username,
          currentStreak: res.data.currentStreak,
          longestStreak: res.data.longestStreak,
          totalContributions: res.data.totalContributions,
          fetchedAt: res.data.fetchedAt,
          ...(res.stale
            ? {
                isOffline: true,
                error: 'Temporarily unavailable — showing cached stats.',
              }
            : {}),
        };
        setStats(nextStats);
        if (!res.stale) {
          await setGitHubCache({
            username: res.data.username,
            currentStreak: res.data.currentStreak,
            longestStreak: res.data.longestStreak,
            totalContributions: res.data.totalContributions,
            fetchedAt: res.data.fetchedAt,
            token: cache.token,
          });
        }
      } else {
        const message = formatStatsErrorMessage(res.error);
        const keepCache = res.error !== 'not_found' && cache.fetchedAt > 0;
        setStats({
          username,
          currentStreak: keepCache ? cache.currentStreak : 0,
          longestStreak: keepCache ? cache.longestStreak : 0,
          totalContributions: keepCache ? cache.totalContributions : 0,
          fetchedAt: keepCache ? cache.fetchedAt : 0,
          rateLimited: res.error === 'rate_limited',
          isOffline: res.error === 'network',
          error: message,
        });
      }
    } catch {
      setStats((prev) => ({
        username,
        currentStreak: prev?.currentStreak ?? 0,
        longestStreak: prev?.longestStreak ?? 0,
        totalContributions: prev?.totalContributions ?? 0,
        fetchedAt: prev?.fetchedAt ?? 0,
        isOffline: true,
        error: 'Temporarily unavailable',
      }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    loadData(false);

    const unwatch = watchGitHubCache((newCache) => {
      if (isMounted && newCache) {
        setStats({
          username: newCache.username,
          currentStreak: newCache.currentStreak,
          longestStreak: newCache.longestStreak,
          totalContributions: newCache.totalContributions,
          fetchedAt: newCache.fetchedAt,
        });
      }
    });

    return () => {
      isMounted = false;
      if (typeof unwatch === 'function') unwatch();
    };
  }, [isDockExpanded, statsPort]);

  const handleSaveConfig = async (e: Event) => {
    e.preventDefault();
    const cleanUser = usernameInput.trim();
    if (!cleanUser) return;

    const current = await getGitHubCache();
    await setGitHubCache({
      ...current,
      username: cleanUser,
      token: tokenInput.trim() || undefined,
      fetchedAt: 0, // Force fresh fetch
    });

    lastManualRefreshRef.current = 0;
    setCooldownNotice(null);
    setShowConfig(false);
    await loadData(true);
  };

  // 1. Empty State (No Username Set)
  if (!stats?.username || showConfig) {
    return (
      <div
        style={{
          padding: '12px',
          background: 'var(--surface)',
          borderRadius: 'var(--radius)',
          fontSize: '12px',
          color: 'var(--fg)',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: '8px' }}>
          🐙 {stats?.username ? 'Configure GitHub' : 'Setup GitHub Activity'}
        </div>
        <form onSubmit={handleSaveConfig} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--fg-muted)', display: 'block', marginBottom: '2px' }}>
              GitHub Username:
            </label>
            <input
              type="text"
              placeholder="e.g. torvalds"
              value={usernameInput}
              onInput={(e) => setUsernameInput((e.target as HTMLInputElement).value)}
              style={{
                width: '100%',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                padding: '6px 8px',
                color: 'var(--fg)',
                fontSize: '12px',
                boxSizing: 'border-box',
              }}
              required
            />
          </div>

          <div>
            <label style={{ fontSize: '11px', color: 'var(--fg-muted)', display: 'block', marginBottom: '2px' }}>
              Read-Only Personal Access Token (Optional):
            </label>
            <input
              type="password"
              placeholder="ghp_..."
              value={tokenInput}
              onInput={(e) => setTokenInput((e.target as HTMLInputElement).value)}
              style={{
                width: '100%',
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                padding: '6px 8px',
                color: 'var(--fg)',
                fontSize: '12px',
                boxSizing: 'border-box',
              }}
            />
            <span style={{ fontSize: '10px', color: '#f59e0b', marginTop: '2px', display: 'block' }}>
              🔒 Stored locally in your browser. Used only for official GraphQL queries.
            </span>
          </div>

          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', marginTop: '4px' }}>
            {stats?.username && (
              <button
                type="button"
                onClick={() => setShowConfig(false)}
                style={{
                  background: 'transparent',
                  color: 'var(--fg-muted)',
                  border: 'none',
                  fontSize: '11px',
                  cursor: 'pointer',
                  padding: '4px 8px',
                }}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              style={{
                background: 'var(--accent)',
                color: 'var(--accent-contrast)',
                border: 'none',
                borderRadius: '4px',
                padding: '6px 12px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Save & Fetch
            </button>
          </div>
        </form>
      </div>
    );
  }

  // 2. Render Stats (Compact / Expanded)
  const isOffline = stats.isOffline;
  const isRateLimited = stats.rateLimited;
  const errorText = cooldownNotice || stats.error;
  const ageMinutes = stats.fetchedAt > 0 ? Math.floor((Date.now() - stats.fetchedAt) / 60000) : 0;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '2px 0',
        color: 'var(--fg)',
      }}
    >
      <div
        style={{
          background: 'var(--surface)',
          borderRadius: 'var(--radius)',
          padding: '10px 12px',
          border: '1px solid var(--border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '14px' }}>🐙</span>
            <span style={{ fontWeight: 600, fontSize: '13px' }}>{stats.username}</span>
            {loading && <span style={{ fontSize: '11px', color: 'var(--fg-muted)' }}>⏳</span>}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#10b981',
                background: 'rgba(16, 185, 129, 0.15)',
                padding: '2px 6px',
                borderRadius: '10px',
              }}
            >
              ⚡ {stats.currentStreak} Day{stats.currentStreak === 1 ? '' : 's'}
            </span>
            <button
              onClick={() => loadData(true)}
              aria-label="Refresh GitHub streak"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--fg-muted)',
                cursor: 'pointer',
                fontSize: '12px',
                padding: '2px',
              }}
              title="Refresh"
            >
              ↺
            </button>
            <button
              onClick={() => setShowConfig(true)}
              aria-label="Configure GitHub settings"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--fg-muted)',
                cursor: 'pointer',
                fontSize: '12px',
                padding: '2px',
              }}
              title="Settings"
            >
              ⚙
            </button>
          </div>
        </div>

        {/* Friendly Error / Offline / Rate Limit banner */}
        {(errorText || isOffline || isRateLimited) && (
          <div
            role="status"
            style={{
              fontSize: '10px',
              padding: '4px 6px',
              borderRadius: '4px',
              background:
                isRateLimited || (errorText && !isOffline)
                  ? 'rgba(239, 68, 68, 0.15)'
                  : 'rgba(245, 158, 11, 0.15)',
              color: isRateLimited || (errorText && !isOffline) ? '#ef4444' : '#f59e0b',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {errorText
                ? `⚠️ ${errorText}`
                : isRateLimited
                ? '⚠️ Rate limited (REST)'
                : '📡 Offline mode'}
            </span>
            {stats.fetchedAt > 0 && (
              <span style={{ flexShrink: 0 }}>
                {ageMinutes > 0 ? `Updated ${ageMinutes}m ago` : 'Updated just now'}
              </span>
            )}
          </div>
        )}

        {/* Metrics */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '2px' }}>
          <div>
            <div style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>Contributions</div>
            <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--fg)' }}>
              {stats.totalContributions}
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '10px', color: 'var(--fg-muted)' }}>Longest Streak</div>
            <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--fg)' }}>
              {stats.longestStreak} days
            </div>
          </div>
        </div>

        {/* Expanded Profile Link */}
        {size === 'expanded' && (
          <a
            href={`https://github.com/${encodeURIComponent(stats.username)}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'block',
              textAlign: 'center',
              fontSize: '11px',
              color: 'var(--accent)',
              textDecoration: 'none',
              padding: '4px',
              background: 'var(--surface-subtle)',
              borderRadius: '4px',
              marginTop: '4px',
            }}
          >
            View GitHub Profile ↗
          </a>
        )}
      </div>
    </div>
  );
}
