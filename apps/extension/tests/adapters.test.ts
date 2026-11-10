import { describe, it, expect } from 'vitest';
import { resolveMediaAdapter, YouTubeAdapter, YTMusicAdapter, SpotifyAdapter } from '../src/adapters';

describe('Media Adapters Resolution', () => {
  it('resolves YTMusicAdapter for music.youtube.com', () => {
    const adapter = resolveMediaAdapter('https://music.youtube.com/watch?v=xyz');
    expect(adapter.name).toBe('ytmusic');
  });

  it('resolves YouTubeAdapter for youtube.com/watch', () => {
    const adapter = resolveMediaAdapter('https://www.youtube.com/watch?v=123');
    expect(adapter.name).toBe('youtube');
  });

  it('resolves SpotifyAdapter for open.spotify.com', () => {
    const adapter = resolveMediaAdapter('https://open.spotify.com/track/456');
    expect(adapter.name).toBe('spotify');
  });

  it('falls back to GenericMediaAdapter for unknown domains', () => {
    const adapter = resolveMediaAdapter('https://soundcloud.com/artist/track');
    expect(adapter.name).toBe('generic');
  });
});

