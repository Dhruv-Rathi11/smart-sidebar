import { MediaTrack } from '@slimbar/shared';
import { MediaAdapter } from './base';

export class YTMusicAdapter implements MediaAdapter {
  name = 'ytmusic';

  isSupported(url: string): boolean {
    return url.includes('music.youtube.com');
  }

  getMediaElement(): HTMLMediaElement | null {
    return document.querySelector<HTMLVideoElement>('video');
  }

  getMetadata(): MediaTrack | null {
    const media = this.getMediaElement();
    if (!media) return null;

    const titleEl = document.querySelector('ytmusic-player-bar .title, .ytmusic-player-bar.title');
    const artistEl = document.querySelector('ytmusic-player-bar .byline a, .ytmusic-player-bar .byline');
    const imageEl = document.querySelector<HTMLImageElement>('ytmusic-player-bar .image img, ytmusic-player-bar img.image');

    return {
      title: titleEl?.textContent?.trim() || 'Playing on YouTube Music',
      artist: artistEl?.textContent?.trim() || 'Unknown Artist',
      artworkUrl: imageEl?.src || undefined,
      duration: media.duration || 0,
      currentTime: media.currentTime || 0,
      isPlaying: !media.paused && !media.ended,
      volume: media.volume,
      muted: media.muted,
    };
  }

  play(): boolean {
    const playBtn = document.querySelector<HTMLButtonElement>('#play-pause-button');
    const media = this.getMediaElement();
    if (media && media.paused) {
      if (playBtn) playBtn.click();
      else media.play().catch(() => {});
      return true;
    }
    return false;
  }

  pause(): boolean {
    const playBtn = document.querySelector<HTMLButtonElement>('#play-pause-button');
    const media = this.getMediaElement();
    if (media && !media.paused) {
      if (playBtn) playBtn.click();
      else media.pause();
      return true;
    }
    return false;
  }

  togglePlay(): boolean {
    const playBtn = document.querySelector<HTMLButtonElement>('#play-pause-button');
    if (playBtn) {
      playBtn.click();
      return true;
    }
    const media = this.getMediaElement();
    if (media) {
      if (media.paused) media.play().catch(() => {});
      else media.pause();
      return true;
    }
    return false;
  }

  next(): boolean {
    const nextBtn = document.querySelector<HTMLButtonElement>('.next-button');
    if (nextBtn) {
      nextBtn.click();
      return true;
    }
    return false;
  }

  previous(): boolean {
    const prevBtn = document.querySelector<HTMLButtonElement>('.previous-button');
    if (prevBtn) {
      prevBtn.click();
      return true;
    }
    return false;
  }

  setVolume(volume: number): boolean {
    const media = this.getMediaElement();
    if (media) {
      media.volume = Math.max(0, Math.min(1, volume));
      media.muted = false;
      return true;
    }
    return false;
  }

  seek(time: number): boolean {
    const media = this.getMediaElement();
    if (media) {
      media.currentTime = Math.max(0, Math.min(media.duration || 0, time));
      return true;
    }
    return false;
  }
}

