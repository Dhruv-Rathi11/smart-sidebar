import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render } from 'preact';
import { PlatformProvider, usePlatform, useMedia, useStorage } from '../src/platform';
import { createFakePlatformPorts, FakeMediaPort, FakeStoragePort } from '../src/fakes';
import { MusicWidget } from '../src/widgets/MusicWidget';
import type { MediaState } from '@slimbar/shared';

describe('PlatformProvider & Capability-Driven MusicWidget', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  it('provides platform ports to child components', () => {
    const fakePorts = createFakePlatformPorts();
    let accessedPlatform: any = null;

    function TestChild() {
      accessedPlatform = usePlatform();
      return <div>Child</div>;
    }

    render(
      <PlatformProvider platform={fakePorts}>
        <TestChild />
      </PlatformProvider>,
      container
    );

    expect(accessedPlatform).toBeDefined();
    expect(accessedPlatform.storage).toBe(fakePorts.storage);
    expect(accessedPlatform.media).toBe(fakePorts.media);
    expect(accessedPlatform.info.kind).toBe('desktop');
  });

  it('shows empty state when nothing is playing', () => {
    const fakePorts = createFakePlatformPorts({
      media: new FakeMediaPort(null),
    });

    render(
      <PlatformProvider platform={fakePorts}>
        <MusicWidget media={null} />
      </PlatformProvider>,
      container
    );

    expect(container.textContent).toContain('Nothing playing');
  });

  it('renders track title, artist, and source app name', () => {
    const mediaState: MediaState = {
      sourceAppId: 'app-spotify',
      sourceAppName: 'Spotify Desktop',
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      artwork: null,
      playing: true,
      volume: 0.8,
      currentTime: 120,
      duration: 354,
      updatedAt: Date.now(),
      lastPlayedAt: Date.now(),
    };

    const fakePorts = createFakePlatformPorts({
      media: new FakeMediaPort(mediaState),
    });

    render(
      <PlatformProvider platform={fakePorts}>
        <MusicWidget media={mediaState} />
      </PlatformProvider>,
      container
    );

    expect(container.textContent).toContain('Bohemian Rhapsody');
    expect(container.textContent).toContain('Queen');
    expect(container.textContent).toContain('Spotify Desktop');
    expect(container.innerHTML).not.toContain('tab');
  });

  it('hides volume, next, prev, and focusSource when capabilities are false', () => {
    const mediaState: MediaState = {
      sourceAppId: 'stream-1',
      sourceAppName: 'Web Stream',
      title: 'Radio Station',
      artist: 'Live Broadcast',
      artwork: null,
      playing: true,
      volume: 0.5,
      currentTime: 0,
      duration: 0,
      updatedAt: Date.now(),
      lastPlayedAt: Date.now(),
    };

    const fakeMedia = new FakeMediaPort(mediaState, {
      toggle: true,
      next: false,
      prev: false,
      seek: false,
      volume: false,
      focusSource: false,
    });

    const fakePorts = createFakePlatformPorts({ media: fakeMedia });

    render(
      <PlatformProvider platform={fakePorts}>
        <MusicWidget media={mediaState} />
      </PlatformProvider>,
      container
    );

    // Play/Pause button should exist
    expect(container.querySelector('#dock-music-play')).not.toBeNull();

    // Volume, Next, Prev, Focus Source should NOT exist
    expect(container.querySelector('#dock-music-volume')).toBeNull();
    expect(container.querySelector('#dock-music-next')).toBeNull();
    expect(container.querySelector('#dock-music-prev')).toBeNull();
    expect(container.querySelector('#dock-music-focus-source')).toBeNull();
  });

  it('shows volume, next, prev, and focusSource when capabilities are true', () => {
    const mediaState: MediaState = {
      sourceAppId: 'app-ytm',
      sourceAppName: 'YouTube Music',
      title: 'Starboy',
      artist: 'The Weeknd',
      artwork: null,
      playing: false,
      volume: 0.9,
      currentTime: 45,
      duration: 230,
      updatedAt: Date.now(),
      lastPlayedAt: Date.now(),
    };

    const fakeMedia = new FakeMediaPort(mediaState, {
      toggle: true,
      next: true,
      prev: true,
      seek: true,
      volume: true,
      focusSource: true,
    });

    const fakePorts = createFakePlatformPorts({ media: fakeMedia });

    render(
      <PlatformProvider platform={fakePorts}>
        <MusicWidget media={mediaState} />
      </PlatformProvider>,
      container
    );

    expect(container.querySelector('#dock-music-play')).not.toBeNull();
    expect(container.querySelector('#dock-music-volume')).not.toBeNull();
    expect(container.querySelector('#dock-music-next')).not.toBeNull();
    expect(container.querySelector('#dock-music-prev')).not.toBeNull();
    expect(container.querySelector('#dock-music-seek')).not.toBeNull();
    expect(container.querySelector('#dock-music-focus-source')).not.toBeNull();
  });

  it('sends media commands through MediaPort on button click', async () => {
    const mediaState: MediaState = {
      sourceAppId: 'app-local',
      sourceAppName: 'Music Player',
      title: 'Track A',
      artist: 'Artist B',
      artwork: null,
      playing: false,
      volume: 0.5,
      currentTime: 0,
      duration: 180,
      updatedAt: Date.now(),
      lastPlayedAt: Date.now(),
    };

    const fakeMedia = new FakeMediaPort(mediaState);
    const fakePorts = createFakePlatformPorts({ media: fakeMedia });

    render(
      <PlatformProvider platform={fakePorts}>
        <MusicWidget media={mediaState} />
      </PlatformProvider>,
      container
    );

    const playBtn = container.querySelector('#dock-music-play') as HTMLButtonElement;
    playBtn.click();

    expect(fakeMedia.commandsReceived).toContainEqual({ cmd: 'toggle', value: undefined });
  });
});
