import { LeetCodeState } from '@slimbar/shared';
import { getPreviousDayKey, toDayKey } from '../counters';

export type ProblemDifficulty = 'easy' | 'medium' | 'hard';

/**
 * Checks the effective streak based on last completion day and daily target.
 * If a day was missed, returns 0.
 */
export function getEffectiveLeetCodeStreak(
  state: Pick<LeetCodeState, 'lastDoneDay' | 'streak'>,
  todayKey: string = toDayKey()
): number {
  if (!state.lastDoneDay || (state.streak ?? 0) <= 0) return 0;
  if (state.lastDoneDay === todayKey) {
    return state.streak;
  }
  if (state.lastDoneDay === getPreviousDayKey(todayKey)) {
    return state.streak;
  }
  // Missed day
  return 0;
}

/**
 * Pure reducer: records a solved problem and updates daily target progress and streak.
 */
export function incrementLeetCodeSolved(
  state: LeetCodeState,
  difficulty: ProblemDifficulty = 'medium',
  todayKey: string = toDayKey()
): LeetCodeState {
  const isSameDay = state.dayKey === todayKey || state.lastDoneDay === todayKey;
  const currentSolvedToday = isSameDay ? state.solvedToday : 0;
  const newSolvedToday = currentSolvedToday + 1;
  const newTotalSolved = state.totalSolved + 1;

  // Track difficulty counts
  const easySolved = state.easySolved + (difficulty === 'easy' ? 1 : 0);
  const mediumSolved = state.mediumSolved + (difficulty === 'medium' ? 1 : 0);
  const hardSolved = state.hardSolved + (difficulty === 'hard' ? 1 : 0);

  let newStreak = state.streak;
  let newLastDoneDay = state.lastDoneDay;

  // Check if daily target is achieved
  if (newSolvedToday >= state.dailyTarget) {
    if (state.lastDoneDay === todayKey) {
      // Already met today: streak remains unchanged
      newStreak = Math.max(1, state.streak);
    } else if (state.lastDoneDay === getPreviousDayKey(todayKey)) {
      // Consecutive day from yesterday: advance streak
      newStreak = (state.streak || 0) + 1;
      newLastDoneDay = todayKey;
    } else {
      // First time or missed day: start/reset streak to 1
      newStreak = 1;
      newLastDoneDay = todayKey;
    }
  }

  return {
    ...state,
    totalSolved: newTotalSolved,
    solvedToday: newSolvedToday,
    easySolved,
    mediumSolved,
    hardSolved,
    streak: newStreak,
    lastDoneDay: newLastDoneDay,
    dayKey: todayKey,
    fetchedAt: Date.now(),
  };
}

/**
 * Pure reducer: decrements solved count (clamped to 0).
 */
export function decrementLeetCodeSolved(
  state: LeetCodeState,
  difficulty: ProblemDifficulty = 'medium'
): LeetCodeState {
  const newTotal = Math.max(0, state.totalSolved - 1);
  const newToday = Math.max(0, state.solvedToday - 1);

  return {
    ...state,
    totalSolved: newTotal,
    solvedToday: newToday,
    easySolved: difficulty === 'easy' ? Math.max(0, state.easySolved - 1) : state.easySolved,
    mediumSolved: difficulty === 'medium' ? Math.max(0, state.mediumSolved - 1) : state.mediumSolved,
    hardSolved: difficulty === 'hard' ? Math.max(0, state.hardSolved - 1) : state.hardSolved,
  };
}

/**
 * Pure reducer: updates daily goal target (e.g. 1 to 50 problems/day).
 */
export function setLeetCodeDailyTarget(state: LeetCodeState, target: number): LeetCodeState {
  return {
    ...state,
    dailyTarget: Math.max(1, Math.min(50, target)),
  };
}
