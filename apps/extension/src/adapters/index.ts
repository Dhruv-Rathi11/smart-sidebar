import { Adapter } from './types';
import { youtubeAdapter } from './youtube';
import { ytmusicAdapter } from './ytmusic';
import { spotifyAdapter } from './spotify';

export * from './types';
export * from './clickFirst';
export * from './youtube';
export * from './ytmusic';
export * from './spotify';

export const adapters: Adapter[] = [
  ytmusicAdapter, // Check music.youtube.com before youtube.com
  youtubeAdapter,
  spotifyAdapter,
];

/**
 * Resolves the site-specific Adapter for a given URL, or null if no adapter matches.
 */
export function getAdapter(url: URL | string): Adapter | null {
  try {
    const urlObj = typeof url === 'string' ? new URL(url) : url;
    for (const adapter of adapters) {
      if (adapter.match(urlObj)) {
        return adapter;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Backwards compatibility helper for existing callers
 */
export function resolveMediaAdapter(url: string) {
  const adapter = getAdapter(url);
  return {
    next: () => adapter?.next() ?? false,
    prev: () => adapter?.prev() ?? false,
    previous: () => adapter?.prev() ?? false,
    toggle: () => adapter?.toggle?.() ?? false,
  };
}
