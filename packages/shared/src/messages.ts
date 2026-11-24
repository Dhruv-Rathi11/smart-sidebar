export type MediaSite = 'youtube' | 'ytmusic' | 'spotify' | 'generic';

export type MediaState = {
  sourceAppId: string | null;
  sourceAppName: string | null;
  title: string | null;
  artist: string | null;
  artwork: string | null;
  playing: boolean;
  volume: number;
  currentTime: number;
  duration: number;
  updatedAt: number;
  lastPlayedAt: number;
};

export type MediaCmd = 'play' | 'pause' | 'toggle' | 'next' | 'prev' | 'seek' | 'volume';

export type Msg =
  | { type: 'MEDIA_UPDATE'; state: MediaState }
  | { type: 'MEDIA_GONE' }
  | { type: 'GET_ACTIVE_MEDIA' }
  | { type: 'ACTIVE_MEDIA_CHANGED'; state: MediaState | null }
  | { type: 'MEDIA_COMMAND'; tabId?: number; sourceAppId?: string | null; cmd: MediaCmd; value?: number }
  | { type: 'FOCUS_TAB'; tabId?: number; sourceAppId?: string | null }
  | { type: 'WHO_AM_I' }
  | { type: 'TOGGLE_BAR' }
  | { type: 'PLAY_SOUND' }
  | { type: 'POMODORO_ACTION'; action: 'start' | 'pause' | 'resume' | 'reset' | 'skip' };
