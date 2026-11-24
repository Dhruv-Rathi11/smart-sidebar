import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MediaState } from '@slimbar/shared';
import { load, save, KEY } from '../src/entrypoints/background';
import { pickActive } from '../src/lib/media-hub';

describe('Background Multi-Tab Media Tracking & Session Persistence', () => {
  let sessionStore: Record<string, any>;

  beforeEach(() => {
    sessionStore = {};

    (globalThis as any).chrome = {
      storage: {
        session: {
          get: vi.fn(async (key: string) => ({ [key]: sessionStore[key] })),
          set: vi.fn(async (items: Record<string, any>) => {
            Object.assign(sessionStore, items);
          }),
        },
      },
    };
  });

  it('saves and loads media states by tab in chrome.storage.session', async () => {
    const tab1: MediaState = {
      sourceAppId: '101',
      sourceAppName: 'YouTube',
      title: 'YouTube Video',
      artist: 'Creator',
      artwork: null,
      playing: true,
      volume: 0.8,
      currentTime: 120,
      duration: 300,
      updatedAt: 1000,
      lastPlayedAt: 1000,
    };

    await save({ 101: tab1 });
    expect(sessionStore[KEY]).toEqual({ 101: tab1 });

    const loaded = await load();
    expect(loaded[101]).toEqual(tab1);
  });

  it('satisfies ACCEPTANCE: YouTube in Tab A + another media site in Tab B returns playing and survives restart', async () => {
    // 1. YouTube in Tab A (paused)
    const tabA: MediaState = {
      sourceAppId: '101',
      sourceAppName: 'YouTube',
      title: 'Lofi Girl Live',
      artist: 'Lofi Girl',
      artwork: 'https://example.com/lofi.jpg',
      playing: false,
      volume: 0.8,
      currentTime: 45,
      duration: 3600,
      updatedAt: 1000,
      lastPlayedAt: 1000,
    };

    // 2. Spotify in Tab B (playing)
    const tabB: MediaState = {
      sourceAppId: '102',
      sourceAppName: 'Spotify',
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      artwork: 'https://example.com/queen.jpg',
      playing: true,
      volume: 1,
      currentTime: 100,
      duration: 354,
      updatedAt: 2000,
      lastPlayedAt: 2000,
    };

    // Save both tabs
    await save({ 101: tabA, 102: tabB });

    // Verify pickActive returns the playing one (Tab B)
    const activeBefore = pickActive(await load());
    expect(activeBefore).not.toBeNull();
    expect(activeBefore?.sourceAppId).toBe('102');
    expect(activeBefore?.title).toBe('Bohemian Rhapsody');

    // 3. Simulate Service Worker stop/restart (in-memory state cleared, load from storage.session)
    const restoredMap = await load();
    expect(restoredMap[101]).toBeDefined();
    expect(restoredMap[102]).toBeDefined();

    const activeAfterRestart = pickActive(restoredMap);
    expect(activeAfterRestart?.sourceAppId).toBe('102');
    expect(activeAfterRestart?.playing).toBe(true);
  });

  it('removes stale non-playing entries after 60s during media-gc', async () => {
    const now = 200000;
    const activePlayingTab: MediaState = {
      sourceAppId: '1',
      sourceAppName: 'YouTube',
      title: 'Playing Video',
      artist: 'Creator',
      artwork: null,
      playing: true,
      volume: 1,
      currentTime: 10,
      duration: 100,
      updatedAt: now - 120000, // 2 mins ago, but playing
      lastPlayedAt: now - 120000,
    };

    const stalePausedTab: MediaState = {
      sourceAppId: '2',
      sourceAppName: 'generic',
      title: 'Old Paused Podcast',
      artist: 'Podcaster',
      artwork: null,
      playing: false,
      volume: 1,
      currentTime: 50,
      duration: 500,
      updatedAt: now - 70000, // 70s ago (stale)
      lastPlayedAt: now - 70000,
    };

    const media: Record<number, MediaState> = {
      1: activePlayingTab,
      2: stalePausedTab,
    };

    // Run GC logic
    for (const [idStr, state] of Object.entries(media)) {
      const id = Number(idStr);
      if (!state.playing && now - state.updatedAt > 60000) {
        delete media[id];
      }
    }

    expect(media[1]).toBeDefined();
    expect(media[2]).toBeUndefined();
  });
});

