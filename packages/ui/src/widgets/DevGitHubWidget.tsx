import { useEffect, useState } from 'preact/hooks';
import { WidgetProps } from '../registry/types';
import {
  getGitHubStats,
  hasGitHubPermission,
  requestGitHubPermission,
  GitHubStreakResult,
} from '../lib/github';
import { getGitHubCache, setGitHubCache, watchGitHubCache } from '../lib/storage';

export function DevGitHubWidget({ size = 'compact' }: WidgetProps) {
  const [stats, setStats] = useState<GitHubStreakResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasPermission, setHasPermissionState] = useState<boolean>(true);
  const [usernameInput, setUsernameInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [showConfig, setShowConfig] = useState(false);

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

    // Initial cache display
    if (cache.fetchedAt > 0) {
      setStats({
        username: cache.username,
        currentStreak: cache.currentStreak,
        longestStreak: cache.longestStreak,
        totalContributions: cache.totalContributions,
        fetchedAt: cache.fetchedAt,
      });
    }

    const permitted = await hasGitHubPermission();
    setHasPermissionState(permitted);
    if (!permitted) return;

    setLoading(true);
    try {
      const res = await getGitHubStats(username, cache.token, force);
      setStats(res);
    } catch (err: any) {
      console.warn('[SlimBar] GitHub widget error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    loadData();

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
  }, []);

  const handleGrantPermission = async () => {
    const granted = await requestGitHubPermission();
    setHasPermissionState(granted);
    if (granted) {
      await loadData(true);
    }
  };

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

    setShowConfig(false);
    await loadData(true);
  };

  // 1. Permission Prompt State
  if (!hasPermission) {
    return (
      <div
        style={{
          padding: '12px',
          background: 'var(--surface)',
          borderRadius: 'var(--radius)',
          fontSize: '12px',
          color: 'var(--fg)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          textAlign: 'center',
        }}
      >
        <div style={{ fontWeight: 600 }}>GitHub Permission Required</div>
        <p style={{ margin: 0, color: 'var(--fg-muted)', fontSize: '11px' }}>
          SlimBar needs optional permission to read public contribution data from <code>api.github.com</code>.
        </p>
        <button
          onClick={handleGrantPermission}
          style={{
            background: 'var(--accent)',
            color: 'var(--accent-contrast)',
            border: 'none',
            borderRadius: 'var(--radius)',
            padding: '6px 12px',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            alignSelf: 'center',
          }}
        >
          Grant Permission
        </button>
      </div>
    );
  }

  // 2. Empty State (No Username Set)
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

  // 3. Render Stats (Compact / Expanded)
  const isOffline = stats.isOffline;
  const isRateLimited = stats.rateLimited;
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

        {/* Offline / Rate Limit banner */}
        {(isOffline || isRateLimited) && (
          <div
            style={{
              fontSize: '10px',
              padding: '2px 6px',
              borderRadius: '4px',
              background: isRateLimited ? 'rgba(239, 68, 68, 0.15)' : 'rgba(245, 158, 11, 0.15)',
              color: isRateLimited ? '#ef4444' : '#f59e0b',
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>{isRateLimited ? '⚠️ Rate limited (REST)' : '📡 Offline mode'}</span>
            <span>{ageMinutes > 0 ? `Cached ${ageMinutes}m ago` : 'Cached'}</span>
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
