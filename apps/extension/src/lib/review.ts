import { storage } from 'wxt/utils/storage';

export interface ReviewState {
  requested: boolean;
  pomodorosCompleted: number;
  installedAt: number;
}

export const reviewStateItem = storage.defineItem<ReviewState>('local:review_state', {
  fallback: {
    requested: false,
    pomodorosCompleted: 0,
    installedAt: Date.now(),
  },
});

/**
 * Check whether the user has reached meaningful engagement criteria:
 * - Not previously requested
 * - At least 5 completed Pomodoro sessions OR 3+ days since install
 */
export async function checkShouldPromptReview(): Promise<boolean> {
  try {
    const state = await reviewStateItem.getValue();
    if (state.requested) return false;

    const daysSinceInstall = (Date.now() - state.installedAt) / (1000 * 60 * 60 * 24);
    if (state.pomodorosCompleted >= 5 || daysSinceInstall >= 3) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function markReviewPrompted(): Promise<void> {
  try {
    const state = await reviewStateItem.getValue();
    await reviewStateItem.setValue({
      ...state,
      requested: true,
    });
  } catch {
    // Fail silently
  }
}

export async function recordPomodoroCompleted(): Promise<void> {
  try {
    const state = await reviewStateItem.getValue();
    await reviewStateItem.setValue({
      ...state,
      pomodorosCompleted: state.pomodorosCompleted + 1,
    });
  } catch {
    // Fail silently
  }
}

