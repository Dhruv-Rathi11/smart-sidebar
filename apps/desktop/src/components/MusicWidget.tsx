import { MediaPayload, mediaPlayPause, mediaNext, mediaPrevious } from '../lib/tauri';

interface MusicWidgetProps {
  media: MediaPayload;
}

export function MusicWidget({ media }: MusicWidgetProps) {
  const isPlaying = media.isPlaying;
  const title = media.title || 'Nothing playing';
  const artist = media.artist || (media.hasSession ? 'Audio Session' : 'Ready');

  return (
    <div className="music-section">
      <div className="artwork-wrapper">
        {media.artwork ? (
          <img
            src={media.artwork.startsWith('data:') ? media.artwork : `data:image/png;base64,${media.artwork}`}
            alt="Album Artwork"
            className="artwork-img"
          />
        ) : (
          <div className="artwork-placeholder">🎵</div>
        )}
      </div>

      <div className="track-info">
        <span className="track-title" title={title}>
          {title}
        </span>
        <span className="track-artist" title={artist}>
          {artist}
        </span>
      </div>

      <div className="controls-group">
        <button
          className="btn-ctrl"
          onClick={() => mediaPrevious()}
          title="Previous Track"
          aria-label="Previous Track"
        >
          <svg className="icon" viewBox="0 0 24 24">
            <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
          </svg>
        </button>

        <button
          className="btn-ctrl btn-play-pause"
          onClick={() => mediaPlayPause()}
          title={isPlaying ? 'Pause' : 'Play'}
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? (
            <svg className="icon" viewBox="0 0 24 24">
              <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
            </svg>
          ) : (
            <svg className="icon" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
        </button>

        <button
          className="btn-ctrl"
          onClick={() => mediaNext()}
          title="Next Track"
          aria-label="Next Track"
        >
          <svg className="icon" viewBox="0 0 24 24">
            <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
