import { CountdownItem } from '@slimbar/shared';

export interface CountdownRemaining {
  isCompleted: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
}

/**
 * Pure function: calculates remaining time or completed state for a countdown target date.
 */
export function getCountdownRemaining(
  targetDateStr: string,
  nowMs: number = Date.now()
): CountdownRemaining {
  const targetTime = new Date(targetDateStr).getTime();
  if (isNaN(targetTime)) {
    return {
      isCompleted: true,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: 'Invalid date',
    };
  }

  const diffMs = targetTime - nowMs;
  if (diffMs <= 0) {
    return {
      isCompleted: true,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: 'Completed',
    };
  }

  const seconds = Math.floor((diffMs / 1000) % 60);
  const minutes = Math.floor((diffMs / (1000 * 60)) % 60);
  const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  let formatted = '';
  if (days > 0) {
    formatted = `${days}d ${hours}h ${minutes}m`;
  } else if (hours > 0) {
    formatted = `${hours}h ${minutes}m ${seconds}s`;
  } else {
    formatted = `${minutes}m ${seconds}s`;
  }

  return {
    isCompleted: false,
    totalMs: diffMs,
    days,
    hours,
    minutes,
    seconds,
    formatted,
  };
}

/**
 * Pure reducer: adds a new countdown item.
 */
export function addCountdown(
  countdowns: CountdownItem[],
  label: string,
  targetDate: string
): CountdownItem[] {
  const trimmed = label.trim();
  if (!trimmed || !targetDate) return countdowns;

  const newId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `countdown-${Date.now()}`;
  const newItem: CountdownItem = {
    id: newId,
    label: trimmed,
    title: trimmed,
    targetDate,
  };

  return [...countdowns, newItem];
}

/**
 * Pure reducer: deletes a countdown item by id.
 */
export function deleteCountdown(countdowns: CountdownItem[], id: string): CountdownItem[] {
  return countdowns.filter((item) => item.id !== id);
}

