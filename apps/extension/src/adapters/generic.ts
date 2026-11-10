import { MediaTrack } from '@slimbar/shared';
import { MediaAdapter } from './base';

export class GenericMediaAdapter implements MediaAdapter {
  name = 'generic';

  isSupported(_url: string): boolean {
    return true; // Fallback for all other pages
  }

  getMediaElement(): HTMLMediaElement | null {
    // Look for playing or recently active audio/video
    const all = Array.from(document.querySelectorAll<HTMLMediaElement>('video, audio'));
    if (all.length === 0) return null;

    // Prefer currently playing media
    const playing = all.find((el) => !el.paused && !el.ended && el.currentTime > 0);
    return playing || all[0] || null;
  }

  getMetadata(): MediaTrack | null {
    const media = this.getMediaElement();
    if (!media) return null;

    // Attempt to extract title from document or page heading
    const pageTitle = document.title || 'Web Media';

    return {
      title: pageTitle,
      artist: window.location.hostname,
      duration: media.duration || 0,
      currentTime: media.currentTime || 0,
      isPlaying: !media.paused && !media.ended,
      volume: media.volume,
      muted: media.muted,
    };
  }

  play(): boolean {
    const media = this.getMediaElement();
    if (media && media.paused) {
      media.play().catch(() => { });
      return true;
    }
    return false;
  }

  pause(): boolean {
    const media = this.getMediaElement();
    if (media && !media.paused) {
      media.pause();
      return true;
    }
    return false;
  }

  togglePlay(): boolean {
    const media = this.getMediaElement();
    if (media) {
      if (media.paused) media.play().catch(() => { });
      else media.pause();
      return true;
    }
    return false;
  }

  next(): boolean {
    const media = this.getMediaElement();
    if (media) {
      media.currentTime = Math.min((media.duration || 0), media.currentTime + 10);
      return true;
    }
    return false;
  }

  previous(): boolean {
    const media = this.getMediaElement();
    if (media) {
      media.currentTime = Math.max(0, media.currentTime - 10);
      return true;
    }
    return false;
  }

  setVolume(volume: number): boolean {
    const media = this.getMediaElement();
    if (media) {
      media.volume = Math.max(0, Math.min(1, volume));
      return true;
    }
    return false;
  }

  seek(time: number): boolean {
    const media = this.getMediaElement();
    if (media) {
      media.currentTime = time;
      return true;
    }
    return false;
  }
}

