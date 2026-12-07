import { useEffect, useState, useRef } from 'preact/hooks';
import { MediaCmd, MediaState, sanitizeArtworkUrl, WidgetSize } from '@slimbar/shared';
import { usePlatform } from '../platform';

interface MusicWidgetProps {
  size?: WidgetSize;
  media?: MediaState | null;
}

export function MusicWidget({ size = 'compact', media }: MusicWidgetProps) {
  const platform = usePlatform();
  const mediaPort = platform.media;
  const caps = mediaPort.capabilities();

  const [activeMediaState, setActiveMediaState] = useState<MediaState | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeMedia = media !== undefined ? media : activeMediaState;

  useEffect(() => {
    let isMounted = true;

    // 1. Initial fetch from MediaPort
    mediaPort.getState().then((state) => {
      if (isMounted) setActiveMediaState(state);
    });

    // 2. Subscribe to media updates
    const unsubscribe = mediaPort.subscribe((state) => {
      if (isMounted) setActiveMediaState(state);
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [mediaPort]);

  const sendCommand = (cmd: MediaCmd, value?: number) => {
    mediaPort.command(cmd, value).catch((err) => {
      console.error('[SlimBar] Failed to send media command:', err);
    });
  };

  const handleFocusSource = () => {
    if (!caps.focusSource) return;
    if (typeof mediaPort.focusSource === 'function') {
      mediaPort.focusSource().catch(() => {});
    }
  };

  const handleVolumeChange = (e: Event) => {
    const val = Number((e.target as HTMLInputElement).value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      sendCommand('volume', val / 100);
    }, 100);
  };

  const handleSeekChange = (e: Event) => {
    const val = Number((e.target as HTMLInputElement).value);
    sendCommand('seek', val);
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
  const safeArtwork = sanitizeArtworkUrl(activeMedia.artwork);

  // Icon / Minimal collapsed view
  if (size === 'icon') {
    return (
      <div class="sb-music-compact" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {safeArtwork ? (
          <img
            src={safeArtwork}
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
          {activeMedia.sourceAppName && (
            <div
              style={{
                fontSize: '10px',
                color: 'var(--fg-muted, #94a3b8)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {activeMedia.sourceAppName}
            </div>
          )}
        </div>
        {caps.toggle && (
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
        )}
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
        class="sb-music-header"
        style={{ display: 'flex', alignItems: 'center', gap: '10px' }}
      >
        {safeArtwork ? (
          <img
            src={safeArtwork}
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
          {activeMedia.sourceAppName && (
            <div
              style={{
                fontSize: '10px',
                color: 'var(--accent, #3b82f6)',
                marginTop: '2px',
                fontWeight: 500,
              }}
            >
              {activeMedia.sourceAppName}
            </div>
          )}
        </div>

        {caps.focusSource && (
          <button
            id="dock-music-focus-source"
            onClick={handleFocusSource}
            title="Go to source app"
            aria-label="Go to source app"
            class="sb-ctrl-btn sb-goto-btn"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--fg-muted, #94a3b8)',
              cursor: 'pointer',
              fontSize: '13px',
              padding: '4px',
              borderRadius: '4px',
            }}
          >
            ↗
          </button>
        )}
      </div>

      {/* Seek Progress Bar (if supported and duration known) */}
      {caps.seek && activeMedia.duration > 0 && (
        <div class="sb-seek-row" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            id="dock-music-seek"
            type="range"
            min="0"
            max={String(Math.round(activeMedia.duration))}
            value={String(Math.round(activeMedia.currentTime || 0))}
            aria-label="Seek track"
            onInput={handleSeekChange}
            class="sb-seek-slider"
            style={{
              flex: 1,
              height: '4px',
              accentColor: 'var(--accent, #3b82f6)',
              cursor: 'pointer',
            }}
          />
        </div>
      )}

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
        {caps.prev && (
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
        )}

        {caps.toggle && (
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
        )}

        {caps.next && (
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
        )}
      </div>

      {/* Volume Slider */}
      {caps.volume && (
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
      )}
    </div>
  );
}
