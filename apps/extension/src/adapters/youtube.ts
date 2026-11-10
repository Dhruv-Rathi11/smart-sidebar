import { MediaTrack } from '@slimbar/shared';
import { MediaAdapter } from './base';

export class YouTubeAdapter implements MediaAdapter {
  name = 'youtube';

  isSupported(url: string): boolean {
    return url.includes('youtube.com') && !url.includes('music.youtube.com');
  }

  getMediaElement(): HTMLMediaElement | null {
    return document.querySelector<HTMLVideoElement>('video.html5-main-video') ||
           document.querySelector<HTMLMediaElement>('video');
  }

  getMetadata(): MediaTrack | null {
    const video = this.getMediaElement();
    if (!video) return null;

    const titleEl = document.querySelector('h1.ytd-watch-metadata yt-formatted-string, #title h1');
    const artistEl = document.querySelector('#channel-name a, #owner-name a, #upload-info #channel-name');

    const cleanTitle = titleEl?.textContent?.trim() || document.title.replace(' - YouTube', '').trim() || 'YouTube Video';
    const cleanArtist = artistEl?.textContent?.trim() || 'YouTube';

    return {
      title: cleanTitle,
      artist: cleanArtist,
      duration: video.duration || 0,
      currentTime: video.currentTime || 0,
      isPlaying: !video.paused && !video.ended,
      volume: video.volume,
      muted: video.muted,
    };
  }

  play(): boolean {
    const video = this.getMediaElement();
    if (video && video.paused) {
      video.play().catch(() => {});
      return true;
    }
    return false;
  }

  pause(): boolean {
    const video = this.getMediaElement();
    if (video && !video.paused) {
      video.pause();
      return true;
    }
    return false;
  }

  togglePlay(): boolean {
    const video = this.getMediaElement();
    if (!video) return false;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
    return true;
  }

  next(): boolean {
    const nextBtn = document.querySelector<HTMLButtonElement>('.ytp-next-button');
    if (nextBtn) {
      nextBtn.click();
      return true;
    }
    return false;
  }

  previous(): boolean {
    const video = this.getMediaElement();
    if (video && video.currentTime > 4) {
      video.currentTime = 0;
      return true;
    }
    window.history.back();
    return true;
  }

  setVolume(volume: number): boolean {
    const video = this.getMediaElement();
    if (video) {
      video.volume = Math.max(0, Math.min(1, volume));
      video.muted = false;
      return true;
    }
    return false;
  }

  seek(time: number): boolean {
    const video = this.getMediaElement();
    if (video) {
      video.currentTime = Math.max(0, Math.min(video.duration || 0, time));
      return true;
    }
    return false;
  }
}

