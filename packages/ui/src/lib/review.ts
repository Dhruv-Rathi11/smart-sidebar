import { getActiveStoragePort } from './storage';
import type { StoragePort } from '@slimbar/shared';

export interface ReviewState {
  requested: boolean;
  pomodorosCompleted: number;
  installedAt: number;
}

export async function getReviewState(
  storage: StoragePort = getActiveStoragePort()
): Promise<ReviewState> {
  const val = await storage.get<ReviewState>('local:review_state');
  return val || {
    requested: false,
    pomodorosCompleted: 0,
    installedAt: Date.now(),
  };
}

export async function setReviewState(
  state: ReviewState,
  storage: StoragePort = getActiveStoragePort()
): Promise<void> {
  await storage.set('local:review_state', state);
}

// Backward compatible shim
export const reviewStateItem = {
  getValue: (storage?: StoragePort) => getReviewState(storage),
  setValue: (val: ReviewState, storage?: StoragePort) => setReviewState(val, storage),
};

/**
 * Check whether the user has reached meaningful engagement criteria:
 * - Not previously requested
 * - At least 5 completed Pomodoro sessions OR 3+ days since install
 */
export async function checkShouldPromptReview(
  storage: StoragePort = getActiveStoragePort()
): Promise<boolean> {
  try {
    const state = await getReviewState(storage);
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

export async function markReviewPrompted(
  storage: StoragePort = getActiveStoragePort()
): Promise<void> {
  try {
    const state = await getReviewState(storage);
    await setReviewState(
      {
        ...state,
        requested: true,
      },
      storage
    );
  } catch {
    // Fail silently
  }
}

export async function recordPomodoroCompleted(
  storage: StoragePort = getActiveStoragePort()
): Promise<void> {
  try {
    const state = await getReviewState(storage);
    await setReviewState(
      {
        ...state,
        pomodorosCompleted: state.pomodorosCompleted + 1,
      },
      storage
    );
  } catch {
    // Fail silently
  }
}
