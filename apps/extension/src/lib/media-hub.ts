import { MediaState } from '@slimbar/shared';

/**
 * Pure function to pick the active MediaState among all open tabs.
 * 1. If any are playing, pick the playing one with the most recent updatedAt.
 * 2. If none are playing, pick the one with the most recent lastPlayedAt.
 * 3. Returns null if no media exists.
 */
export function pickActive(m: Record<number, MediaState>): MediaState | null {
  const all = Object.values(m);
  const playing = all.filter((s) => s.playing).sort((a, b) => b.updatedAt - a.updatedAt);
  if (playing[0]) return playing[0];
  return all.sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)[0] ?? null;
}

