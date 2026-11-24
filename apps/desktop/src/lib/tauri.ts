import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export interface MediaPayload {
  title: string;
  artist: string;
  artwork?: string | null;
  isPlaying: boolean;
  hasSession: boolean;
}

export async function onVisibilityChange(callback: (visible: boolean) => void): Promise<UnlistenFn> {
  return await listen<boolean>('bar:visibility', (event) => {
    callback(event.payload);
  });
}

export async function onMediaUpdate(callback: (media: MediaPayload) => void): Promise<UnlistenFn> {
  return await listen<MediaPayload>('media:update', (event) => {
    callback(event.payload);
  });
}

export async function fetchCurrentMedia(): Promise<MediaPayload> {
  try {
    return await invoke<MediaPayload>('get_current_media');
  } catch (err) {
    console.error('Failed to get current media:', err);
    return {
      title: 'Nothing playing',
      artist: '',
      artwork: null,
      isPlaying: false,
      hasSession: false,
    };
  }
}

export async function mediaPlayPause(): Promise<void> {
  try {
    await invoke('media_play_pause');
  } catch (err) {
    console.error('Error toggling play/pause:', err);
  }
}

export async function mediaNext(): Promise<void> {
  try {
    await invoke('media_next');
  } catch (err) {
    console.error('Error skipping next:', err);
  }
}

export async function mediaPrevious(): Promise<void> {
  try {
    await invoke('media_prev');
  } catch (err) {
    console.error('Error skipping previous:', err);
  }
}
