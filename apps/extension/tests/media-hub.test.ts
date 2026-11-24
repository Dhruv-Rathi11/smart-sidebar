import { describe, it, expect } from 'vitest';
import { MediaState } from '@slimbar/shared';
import { pickActive } from '../src/lib/media-hub';

function createMockState(overrides: Partial<MediaState> = {}): MediaState {
  return {
    sourceAppId: '1',
    sourceAppName: 'youtube',
    title: 'Test Song',
    artist: 'Test Artist',
    artwork: 'https://example.com/art.jpg',
    playing: false,
    volume: 1,
    currentTime: 30,
    duration: 200,
    updatedAt: 1000,
    lastPlayedAt: 1000,
    ...overrides,
  };
}

describe('Media Hub - pickActive', () => {
  it('returns null when there are no tabs (none)', () => {
    const result = pickActive({});
    expect(result).toBeNull();
  });

  it('returns the single paused track when only one paused tab exists', () => {
    const tab1 = createMockState({ sourceAppId: '101', playing: false });
    const map = { 101: tab1 };

    const result = pickActive(map);
    expect(result).toEqual(tab1);
  });

  it('returns the most recently updated track when two are playing', () => {
    const tab1 = createMockState({
      sourceAppId: '101',
      title: 'Song 1',
      playing: true,
      updatedAt: 2000,
    });
    const tab2 = createMockState({
      sourceAppId: '102',
      title: 'Song 2',
      playing: true,
      updatedAt: 3000, // More recent
    });

    const result = pickActive({ 101: tab1, 102: tab2 });
    expect(result).toEqual(tab2);
    expect(result?.title).toBe('Song 2');
  });

  it('returns the playing track when one is playing and one is paused', () => {
    const pausedTab = createMockState({
      sourceAppId: '101',
      title: 'Paused Song',
      playing: false,
      updatedAt: 5000,
      lastPlayedAt: 5000,
    });
    const playingTab = createMockState({
      sourceAppId: '102',
      title: 'Playing Song',
      playing: true,
      updatedAt: 1000,
      lastPlayedAt: 1000,
    });

    const result = pickActive({ 101: pausedTab, 102: playingTab });
    expect(result).toEqual(playingTab);
    expect(result?.title).toBe('Playing Song');
  });

  it('returns the track with the most recent lastPlayedAt when all are paused', () => {
    const tab1 = createMockState({
      sourceAppId: '101',
      title: 'Old Song',
      playing: false,
      lastPlayedAt: 1000,
      updatedAt: 4000,
    });
    const tab2 = createMockState({
      sourceAppId: '102',
      title: 'Recent Song',
      playing: false,
      lastPlayedAt: 3000, // Most recent play
      updatedAt: 2000,
    });
    const tab3 = createMockState({
      sourceAppId: '103',
      title: 'Ancient Song',
      playing: false,
      lastPlayedAt: 500,
      updatedAt: 5000,
    });

    const result = pickActive({ 101: tab1, 102: tab2, 103: tab3 });
    expect(result).toEqual(tab2);
    expect(result?.title).toBe('Recent Song');
  });
});

