import { MediaAdapter } from './base';
import { YouTubeAdapter } from './youtube';
import { YTMusicAdapter } from './ytmusic';
import { SpotifyAdapter } from './spotify';
import { GenericMediaAdapter } from './generic';

export * from './base';
export * from './youtube';
export * from './ytmusic';
export * from './spotify';
export * from './generic';

const adapters: MediaAdapter[] = [
  new YTMusicAdapter(),
  new YouTubeAdapter(),
  new SpotifyAdapter(),
  new GenericMediaAdapter(),
];

export function resolveMediaAdapter(url: string): MediaAdapter {
  for (const adapter of adapters) {
    if (adapter.isSupported(url)) {
      return adapter;
    }
  }
  return new GenericMediaAdapter();
}

