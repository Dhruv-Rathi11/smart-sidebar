import { useEffect, useState, useRef } from 'preact/hooks';
import { MediaCmd, MediaState, Msg } from '@slimbar/shared';
import { WidgetProps } from '../registry/types';

export function MusicWidget(_props: WidgetProps) {
  const [activeMedia, setActiveMedia] = useState<MediaState | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // 1. Initial fetch of active media
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        chrome.runtime.sendMessage({ type: 'GET_ACTIVE_MEDIA' }, (res) => {
          if (res) setActiveMedia(res);
        });
      } catch {
        // Ignore context invalidation
      }
    }

    // 2. Listen for ACTIVE_MEDIA_CHANGED
    const listener = (msg: any) => {
      if (msg?.type === 'ACTIVE_MEDIA_CHANGED') {
        setActiveMedia(msg.state ?? null);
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
    } catch {
      // Ignore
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
    } catch {
      // Ignore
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
      <div class="sb-widget-card" style={{ padding: '14px', borderRadius: '10px' }}>
        <div class="sb-widget-header" style={{ marginBottom: '8px' }}>
          <div class="sb-widget-title-group" style={{ fontWeight: 600, fontSize: '13px' }}>
            <span>🎵 Music Control</span>
          </div>
        </div>
        <div
          class="sb-empty-state"
          style={{
            padding: '16px 8px',
            color: 'var(--sb-text-muted, #94a3b8)',
            fontSize: '12px',
            textAlign: 'center',
            background: 'rgba(255, 255, 255, 0.03)',
            borderRadius: '8px',
          }}
        >
          Nothing playing
        </div>
      </div>
    );
  }

  const isPlaying = activeMedia.playing;

  return (
    <div class="sb-widget-card" style={{ padding: '14px', borderRadius: '10px' }}>
      <div
        class="sb-widget-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '10px',
        }}
      >
        <div class="sb-widget-title-group" style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--sb-text-muted, #94a3b8)' }}>
          <span>{isPlaying ? 'Now Playing' : 'Paused'}</span>
        </div>
        <button
          onClick={handleFocusTab}
          aria-label="Go to tab"
          class="sb-btn-icon"
          title="Jump to tab playing this media"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--sb-accent, #3b82f6)',
            fontSize: '11px',
            fontWeight: 600,
            cursor: 'pointer',
            padding: '2px 6px',
            borderRadius: '4px',
          }}
        >
          Go to tab ↗
        </button>
      </div>

      {/* Track Row */}
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        {activeMedia.artwork ? (
          <img
            src={activeMedia.artwork}
            alt=""
            style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }}
          />
        ) : (
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '8px',
              background: 'rgba(255, 255, 255, 0.05)',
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

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontWeight: 600,
              color: 'var(--sb-text-main, #f8fafc)',
              fontSize: '13px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            title={activeMedia.title || ''}
          >
            {activeMedia.title || 'Unknown Title'}
          </div>
          <div
            style={{
              color: 'var(--sb-text-muted, #94a3b8)',
              fontSize: '11px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              marginTop: '2px',
            }}
            title={activeMedia.artist || ''}
          >
            {activeMedia.artist || 'Unknown Artist'}
          </div>
        </div>
      </div>

      {/* Playback Controls Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '16px',
          paddingTop: '8px',
          marginTop: '8px',
          borderTop: '1px solid rgba(255, 255, 255, 0.05)',
        }}
      >
        <button
          onClick={() => sendCommand('prev')}
          aria-label="Previous track"
          class="sb-btn-icon"
          title="Previous"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--sb-text-muted, #94a3b8)',
            fontSize: '14px',
            cursor: 'pointer',
            padding: '6px',
            borderRadius: '50%',
          }}
        >
          ⏮
        </button>
        <button
          onClick={() => sendCommand('toggle')}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          class="sb-btn-icon"
          title={isPlaying ? 'Pause' : 'Play'}
          style={{
            background: 'var(--sb-accent, #3b82f6)',
            color: '#ffffff',
            border: 'none',
            borderRadius: '50%',
            width: '34px',
            height: '34px',
            fontSize: '13px',
            fontWeight: 'bold',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(59, 130, 246, 0.4)',
          }}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>
        <button
          onClick={() => sendCommand('next')}
          aria-label="Next track"
          class="sb-btn-icon"
          title="Next"
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--sb-text-muted, #94a3b8)',
            fontSize: '14px',
            cursor: 'pointer',
            padding: '6px',
            borderRadius: '50%',
          }}
        >
          ⏭
        </button>
      </div>

      {/* Volume Slider Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '11px',
          color: 'var(--sb-text-muted, #94a3b8)',
          marginTop: '6px',
        }}
      >
        <span>🔊</span>
        <input
          type="range"
          min="0"
          max="100"
          defaultValue={String(Math.round((activeMedia.volume ?? 1) * 100))}
          aria-label="Volume slider"
          onInput={handleVolumeChange}
          style={{
            flex: 1,
            height: '4px',
            accentColor: 'var(--sb-accent, #3b82f6)',
            cursor: 'pointer',
          }}
        />
      </div>
    </div>
  );
}
