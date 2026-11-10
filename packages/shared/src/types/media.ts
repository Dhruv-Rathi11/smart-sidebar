export type MediaPlaybackStatus = 'playing' | 'paused' | 'stopped';

export interface MediaTrack {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  duration?: number;
  currentTime?: number;
  isPlaying: boolean;
  volume?: number;
  muted?: boolean;
}

export interface TabMediaState {
  tabId: number;
  adapterName: string; // 'youtube' | 'ytmusic' | 'spotify' | 'generic'
  track: MediaTrack;
  lastUpdated: number;
}

export type MediaCommand =
  | { type: 'PLAY' }
  | { type: 'PAUSE' }
  | { type: 'TOGGLE_PLAY' }
  | { type: 'NEXT' }
  | { type: 'PREVIOUS' }
  | { type: 'SET_VOLUME'; volume: number }
  | { type: 'SEEK'; time: number }
  | { type: 'FOCUS_TAB' };

export interface GlobalMediaState {
  activeTabId: number | null;
  activeTrack: MediaTrack | null;
  tabsWithMedia: TabMediaState[];
}

