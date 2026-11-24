import { useState, useEffect } from 'preact/hooks';
import { ClockWidget } from './components/ClockWidget';
import { MusicWidget } from './components/MusicWidget';
import {
  MediaPayload,
  fetchCurrentMedia,
  onMediaUpdate,
  onVisibilityChange,
} from './lib/tauri';
import './App.css';

export function App() {
  const [visible, setVisible] = useState<boolean>(true);
  const [media, setMedia] = useState<MediaPayload>({
    title: 'Nothing playing',
    artist: '',
    artwork: null,
    isPlaying: false,
    hasSession: false,
  });

  useEffect(() => {
    // 1. Initial media state
    fetchCurrentMedia().then(setMedia);

    // 2. Listen for media events
    const unlistenMedia = onMediaUpdate((updated) => {
      setMedia(updated);
    });

    // 3. Listen for hot-edge / shortcut visibility events
    const unlistenVis = onVisibilityChange((newVisibility) => {
      setVisible(newVisibility);
    });

    return () => {
      unlistenMedia.then((f) => f());
      unlistenVis.then((f) => f());
    };
  }, []);

  return (
    <div className={`slimbar-window ${visible ? 'visible' : 'hidden'}`}>
      <ClockWidget />
      <MusicWidget media={media} />
    </div>
  );
}
