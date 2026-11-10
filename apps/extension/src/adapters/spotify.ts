import { MediaTrack } from '@slimbar/shared';
import { MediaAdapter } from './base';

export class SpotifyAdapter implements MediaAdapter {
  name = 'spotify';

  isSupported(url: string): boolean {
    return url.includes('open.spotify.com');
  }

  getMediaElement(): HTMLMediaElement | null {
    // Spotify Web uses HTML5 audio tags for web playback
    return document.querySelector<HTMLAudioElement>('audio');
  }

  getMetadata(): MediaTrack | null {
    const titleEl = document.querySelector('[data-testid="context-item-info-title"]');
    const artistEl = document.querySelector('[data-testid="context-item-info-subtitles"]');
    const coverArt = document.querySelector<HTMLImageElement>('[data-testid="cover-art-image"]');
    const playPauseBtn = document.querySelector<HTMLButtonElement>('[data-testid="control-button-playpause"]');

    if (!titleEl && !playPauseBtn) return null;

    // Check playing state via button aria-label
    const ariaLabel = playPauseBtn?.getAttribute('aria-label') || '';
    const isPlaying = ariaLabel.toLowerCase().includes('pause');

    const media = this.getMediaElement();

    return {
      title: titleEl?.textContent?.trim() || 'Spotify Track',
      artist: artistEl?.textContent?.trim() || 'Spotify',
      artworkUrl: coverArt?.src || undefined,
      duration: media?.duration || 0,
      currentTime: media?.currentTime || 0,
      isPlaying,
      volume: media?.volume ?? 1,
      muted: media?.muted ?? false,
    };
  }

  play(): boolean {
    const playPauseBtn = document.querySelector<HTMLButtonElement>('[data-testid="control-button-playpause"]');
    if (playPauseBtn && playPauseBtn.getAttribute('aria-label')?.toLowerCase().includes('play')) {
      playPauseBtn.click();
      return true;
    }
    return false;
  }

  pause(): boolean {
    const playPauseBtn = document.querySelector<HTMLButtonElement>('[data-testid="control-button-playpause"]');
    if (playPauseBtn && playPauseBtn.getAttribute('aria-label')?.toLowerCase().includes('pause')) {
      playPauseBtn.click();
      return true;
    }
    return false;
  }

  togglePlay(): boolean {
    const playPauseBtn = document.querySelector<HTMLButtonElement>('[data-testid="control-button-playpause"]');
    if (playPauseBtn) {
      playPauseBtn.click();
      return true;
    }
    return false;
  }

  next(): boolean {
    const nextBtn = document.querySelector<HTMLButtonElement>('[data-testid="control-button-skip-forward"]');
    if (nextBtn) {
      nextBtn.click();
      return true;
    }
    return false;
  }

  previous(): boolean {
    const prevBtn = document.querySelector<HTMLButtonElement>('[data-testid="control-button-skip-back"]');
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

