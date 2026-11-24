import { CustomCounter } from '@slimbar/shared';

/**
 * Returns a local-day key string in YYYY-MM-DD format using the local timezone.
 */
export function toDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the day key directly preceding the given day key (YYYY-MM-DD).
 */
export function getPreviousDayKey(todayKey: string): string {
  const [y, m, d] = todayKey.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!);
  date.setDate(date.getDate() - 1);
  return toDayKey(date);
}

/**
 * Checks if a day was missed between the last completed day and today.
 */
export function isMissedDay(lastDoneDay: string | undefined, todayKey: string = toDayKey()): boolean {
  if (!lastDoneDay) return true;
  if (lastDoneDay === todayKey) return false;
  if (lastDoneDay === getPreviousDayKey(todayKey)) return false;
  return true;
}

/**
 * Pure function: calculates the effective streak based on lastDoneDay and todayKey.
 * If a day was missed, returns 0.
 * If done today or yesterday, returns the active streak count (at least 1).
 */
export function getEffectiveStreak(
  counter: Pick<CustomCounter, 'lastDoneDay' | 'streak'>,
  todayKey: string = toDayKey()
): number {
  if (!counter.lastDoneDay) return 0;
  if (counter.lastDoneDay === todayKey) {
    return Math.max(1, counter.streak ?? 1);
  }
  if (counter.lastDoneDay === getPreviousDayKey(todayKey)) {
    return Math.max(1, counter.streak ?? 1);
  }
  // Missed day: streak reset to 0
  return 0;
}

/**
 * Pure reducer: increments counter count and updates streak.
 * - Same day twice: count increments, streak does NOT increment again.
 * - Consecutive day (yesterday): streak increments by 1.
 * - Missed day (older than yesterday or first time): streak resets to 1.
 */
export function incrementCounter(
  counter: CustomCounter,
  todayKey: string = toDayKey()
): CustomCounter {
  const newCount = counter.count + 1;
  let newStreak = counter.streak ?? 0;

  if (counter.lastDoneDay === todayKey) {
    // Same day twice: keep streak
    newStreak = Math.max(1, newStreak);
  } else if (counter.lastDoneDay === getPreviousDayKey(todayKey)) {
    // Consecutive day: advance streak
    newStreak = (counter.streak ?? 0) + 1;
  } else {
    // Missed day or first time: streak starts at 1
    newStreak = 1;
  }

  return {
    ...counter,
    count: newCount,
    lastDoneDay: todayKey,
    streak: newStreak,
    history: {
      ...(counter.history || {}),
      [todayKey]: (counter.history?.[todayKey] ?? 0) + 1,
    },
  };
}

/**
 * Pure reducer: marks the counter as done today.
 * If already done today, does not increment twice; otherwise increments count and updates streak.
 */
export function markDoneToday(
  counter: CustomCounter,
  todayKey: string = toDayKey()
): CustomCounter {
  if (counter.lastDoneDay === todayKey) {
    return counter;
  }
  return incrementCounter(counter, todayKey);
}

/**
 * Pure reducer: decrements counter count (clamped to 0).
 */
export function decrementCounter(counter: CustomCounter): CustomCounter {
  return {
    ...counter,
    count: Math.max(0, counter.count - 1),
  };
}

/**
 * Pure reducer: resets counter count and streak.
 */
export function resetCounter(counter: CustomCounter): CustomCounter {
  return {
    ...counter,
    count: 0,
    streak: 0,
    lastDoneDay: undefined,
  };
}

/**
 * Pure reducer: adds a new counter to the array.
 */
export function addCounter(
  counters: CustomCounter[],
  name: string,
  initialCount: number = 0
): CustomCounter[] {
  const trimmed = name.trim();
  if (!trimmed) return counters;

  const newId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `counter-${Date.now()}`;
  const newCounter: CustomCounter = {
    id: newId,
    name: trimmed,
    title: trimmed,
    count: Math.max(0, initialCount),
    streak: 0,
    lastDoneDay: undefined,
    history: {},
  };

  return [...counters, newCounter];
}

/**
 * Pure reducer: deletes a counter by id.
 */
export function deleteCounter(counters: CustomCounter[], id: string): CustomCounter[] {
  return counters.filter((c) => c.id !== id);
}

