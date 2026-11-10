import { useEffect, useState } from 'preact/hooks';
import { GlobalMediaState } from '@slimbar/shared';
import { sendToBackground } from '../lib/messaging';
import { WidgetProps } from '../registry/types';

export function MusicWidget({ size }: WidgetProps) {
  const [mediaState, setMediaState] = useState<GlobalMediaState | null>(null);

  useEffect(() => {
    // Initial fetch
    sendToBackground<GlobalMediaState>({ type: 'GET_GLOBAL_MEDIA_STATE' }).then((res) => {
      if (res) setMediaState(res);
    });

    // Listen for broadcasts from background
    const listener = (msg: any) => {
      if (msg.type === 'GLOBAL_MEDIA_STATE_CHANGED') {
        setMediaState(msg.payload);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  const track = mediaState?.activeTrack;
  const isPlaying = track?.isPlaying ?? false;

  const handleTogglePlay = () => {
    sendToBackground({
      type: 'EXECUTE_MEDIA_COMMAND',
      payload: { type: 'TOGGLE_PLAY' },
    });
  };

  const handleNext = () => {
    sendToBackground({
      type: 'EXECUTE_MEDIA_COMMAND',
      payload: { type: 'NEXT' },
    });
  };

  const handlePrev = () => {
    sendToBackground({
      type: 'EXECUTE_MEDIA_COMMAND',
      payload: { type: 'PREVIOUS' },
    });
  };

  const handleFocusTab = () => {
    if (mediaState?.activeTabId) {
      sendToBackground({
        type: 'FOCUS_MEDIA_TAB',
        payload: { tabId: mediaState.activeTabId },
      });
    }
  };

  if (!track) {
    return (
      <div class="sb-widget-card">
        <div class="sb-widget-header">
          <div class="sb-widget-title-group">
            <span>Music Control</span>
          </div>
        </div>
        <div style={{ padding: '8px 0', color: 'var(--sb-text-subtle)', fontSize: '12px', textAlign: 'center' }}>
          No active media playing
        </div>
      </div>
    );
  }

  return (
    <div class="sb-widget-card">
      <div class="sb-widget-header">
        <div class="sb-widget-title-group">
          <span>{isPlaying ? 'Now Playing' : 'Paused'}</span>
        </div>
        <button
          onClick={handleFocusTab}
          class="sb-btn-icon"
          title="Jump to tab playing this media"
          style={{ fontSize: '11px', padding: '2px 6px', gap: '4px' }}
        >
          Jump to Tab ↗
        </button>
      </div>

      <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
        {track.artworkUrl ? (
          <img
            src={track.artworkUrl}
            alt="Album art"
            style={{ width: '42px', height: '42px', borderRadius: '6px', objectFit: 'cover' }}
          />
        ) : (
          <div style={{ width: '42px', height: '42px', borderRadius: '6px', background: 'var(--sb-surface-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px' }}>
            🎵
          </div>
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, color: 'var(--sb-text-main)', fontSize: '12px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {track.title}
          </div>
          <div style={{ color: 'var(--sb-text-muted)', fontSize: '11px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {track.artist}
          </div>
        </div>
      </div>

      {/* Playback Controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '14px', paddingTop: '4px' }}>
        <button onClick={handlePrev} class="sb-btn-icon" title="Previous" style={{ padding: '6px' }}>
          ⏮
        </button>
        <button
          onClick={handleTogglePlay}
          class="sb-btn-icon"
          title={isPlaying ? 'Pause' : 'Play'}
          style={{
            background: 'var(--sb-accent)',
            color: 'var(--sb-accent-contrast)',
            borderRadius: '50%',
            width: '32px',
            height: '32px',
          }}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>
        <button onClick={handleNext} class="sb-btn-icon" title="Next" style={{ padding: '6px' }}>
          ⏭
        </button>
      </div>
    </div>
  );
}

