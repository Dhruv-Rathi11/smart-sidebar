import { MediaTrack } from '@slimbar/shared';

export interface MediaAdapter {
  name: string;
  isSupported(url: string): boolean;
  getMediaElement(): HTMLMediaElement | null;
  getMetadata(): MediaTrack | null;
  play(): boolean;
  pause(): boolean;
  togglePlay(): boolean;
  next(): boolean;
  previous(): boolean;
  setVolume(volume: number): boolean;
  seek(time: number): boolean;
}

