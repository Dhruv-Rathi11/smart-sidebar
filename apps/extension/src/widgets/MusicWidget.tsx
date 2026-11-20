import { useEffect, useState, useRef } from 'preact/hooks';
import { MediaCmd, MediaState, Msg, WidgetSize } from '@slimbar/shared';
import { getActiveMedia } from '../content/bar';

interface MusicWidgetProps {
  size?: WidgetSize;
  media?: MediaState | null;
}

export function MusicWidget({ size = 'compact', media }: MusicWidgetProps) {
  const [activeMediaState, setActiveMediaState] = useState<MediaState | null>(() => getActiveMedia());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeMedia = media !== undefined ? media : (activeMediaState ?? getActiveMedia());

  useEffect(() => {
    // 1. Initial fetch of active media
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        chrome.runtime.sendMessage({ type: 'GET_ACTIVE_MEDIA' }, (res) => {
          if (res) setActiveMediaState(res);
        });
      } catch {
        // Ignore context invalidation
      }
    }

    // 2. Listen for ACTIVE_MEDIA_CHANGED
    const listener = (msg: any) => {
      try {
        if (msg?.type === 'ACTIVE_MEDIA_CHANGED') {
          setActiveMediaState(msg.state ?? null);
        }
      } catch (err) {
        console.error('[SlimBar] MusicWidget error handling message:', err);
      }
    };

    if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener(listener);
      return () => chrome.runtime.onMessage.removeListener(listener);
    }
  }, []);

  const sendCommand = (cmd: MediaCmd, value?: number) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    try {
      const msg: Msg = {
        type: 'MEDIA_COMMAND',
        tabId: activeMedia?.tabId ?? 0,
        cmd,
        value,
      };
      chrome.runtime.sendMessage(msg);
    } catch (err) {
      console.error('[SlimBar] Failed to send media command:', err);
    }
  };

  const handleFocusTab = () => {
    if (!activeMedia?.tabId || typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    try {
      const msg: Msg = {
        type: 'FOCUS_TAB',
        tabId: activeMedia.tabId,
      };
      chrome.runtime.sendMessage(msg);
    } catch (err) {
      console.error('[SlimBar] Failed to focus media tab:', err);
    }
  };

  const handleVolumeChange = (e: Event) => {
    const val = Number((e.target as HTMLInputElement).value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      sendCommand('volume', val / 100);
    }, 100);
  };

  if (!activeMedia) {
    return (
      <div
        class="sb-empty-state"
        style={{
          padding: '16px 8px',
          color: 'var(--fg-muted, #94a3b8)',
          fontSize: '12px',
          textAlign: 'center',
          background: 'rgba(255, 255, 255, 0.03)',
          borderRadius: '8px',
        }}
      >
        Nothing playing
      </div>
    );
  }

  const isPlaying = Boolean(activeMedia.playing);

  // Icon / Minimal collapsed view
  if (size === 'icon') {
    return (
      <div class="sb-music-compact" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {activeMedia.artwork ? (
          <img
            src={activeMedia.artwork}
            alt=""
            class="slimbar-thumb-img"
            style={{ width: '28px', height: '28px', borderRadius: '6px', objectFit: 'cover' }}
          />
        ) : (
          <span style={{ fontSize: '16px' }}>🎵</span>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '12px',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              color: 'var(--fg, #f8fafc)',
            }}
          >
            {activeMedia.title || 'Playing'}
          </div>
        </div>
        <button
          onClick={() => sendCommand('toggle')}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          class="sb-ctrl-btn sb-ctrl-btn-accent"
          style={{
            background: 'var(--accent, #3b82f6)',
            color: 'var(--accent-contrast, #ffffff)',
            border: 'none',
            borderRadius: '50%',
            width: '28px',
            height: '28px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            fontSize: '11px',
          }}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>
      </div>
    );
  }

  // Expanded and compact full card view
  return (
    <div
      class="sb-music-card"
      id="dock-music-card"
      style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
    >
      {/* Meta Header */}
      <div
        class="sb-music-meta-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '10px',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
          color: 'var(--fg-muted, #94a3b8)',
        }}
      >
        <span>{isPlaying ? 'Now Playing' : 'Paused'}</span>
        <button
          onClick={handleFocusTab}
          aria-label="Go to tab"
          class="sb-goto-btn"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--accent, #3b82f6)',
            fontSize: '11px',
            fontWeight: 600,
            cursor: 'pointer',
            padding: '2px 4px',
            borderRadius: '4px',
          }}
        >
          Go to tab ↗
        </button>
      </div>

      {/* Track Row */}
      <div
        class="sb-music-track-row"
        style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
      >
        {activeMedia.artwork ? (
          <img
            src={activeMedia.artwork}
            alt=""
            class="sb-art-48"
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '8px',
              objectFit: 'cover',
              flexShrink: 0,
            }}
          />
        ) : (
          <div
            class="sb-art-48"
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '8px',
              background: 'var(--surface-subtle, rgba(255, 255, 255, 0.05))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              flexShrink: 0,
            }}
          >
            🎵
          </div>
        )}

        <div class="sb-track-info" style={{ flex: 1, minWidth: 0 }}>
          <div
            class="sb-track-title"
            title={activeMedia.title || ''}
            style={{
              fontSize: '13px',
              fontWeight: 600,
              color: 'var(--fg, #f8fafc)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {activeMedia.title || 'Unknown Title'}
          </div>
          <div
            class="sb-track-artist"
            title={activeMedia.artist || ''}
            style={{
              fontSize: '11px',
              color: 'var(--fg-muted, #94a3b8)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              marginTop: '2px',
            }}
          >
            {activeMedia.artist || 'Unknown Artist'}
          </div>
        </div>
      </div>

      {/* Playback Controls */}
      <div
        class="sb-controls-row"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
          paddingTop: '4px',
          borderTop: '1px solid rgba(255, 255, 255, 0.05)',
        }}
      >
        <button
          id="dock-music-prev"
          onClick={() => sendCommand('prev')}
          aria-label="Previous track"
          class="sb-ctrl-btn"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--fg-muted, #94a3b8)',
            cursor: 'pointer',
            fontSize: '14px',
            width: '28px',
            height: '28px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          ⏮
        </button>

        <button
          id="dock-music-play"
          onClick={() => sendCommand('toggle')}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          class="sb-ctrl-btn sb-ctrl-btn-accent"
          style={{
            background: 'var(--accent, #3b82f6)',
            color: 'var(--accent-contrast, #ffffff)',
            border: 'none',
            borderRadius: '50%',
            width: '34px',
            height: '34px',
            fontSize: '13px',
            fontWeight: 'bold',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 2px 6px rgba(59, 130, 246, 0.4)',
          }}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>

        <button
          id="dock-music-next"
          onClick={() => sendCommand('next')}
          aria-label="Next track"
          class="sb-ctrl-btn"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--fg-muted, #94a3b8)',
            cursor: 'pointer',
            fontSize: '14px',
            width: '28px',
            height: '28px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          ⏭
        </button>
      </div>

      {/* Volume Slider */}
      <div
        class="sb-volume-row"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '11px',
          color: 'var(--fg-muted, #94a3b8)',
          paddingTop: '2px',
        }}
      >
        <span>🔊</span>
        <input
          id="dock-music-volume"
          type="range"
          min="0"
          max="100"
          value={String(Math.round((activeMedia.volume ?? 1) * 100))}
          aria-label="Volume slider"
          onInput={handleVolumeChange}
          class="sb-volume-slider"
          style={{
            flex: 1,
            height: '4px',
            accentColor: 'var(--accent, #3b82f6)',
            cursor: 'pointer',
          }}
        />
      </div>
    </div>
  );
}
