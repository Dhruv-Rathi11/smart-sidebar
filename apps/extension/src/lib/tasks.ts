import { TaskItem } from '@slimbar/shared';

/**
 * Sorts tasks so open (undone) tasks come first, sorted by createdAt descending (newest first).
 * Completed (done) tasks sink below open tasks, also sorted by createdAt descending.
 */
export function sortTasks(tasks: TaskItem[]): TaskItem[] {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) {
      return a.done ? 1 : -1;
    }
    return b.createdAt - a.createdAt;
  });
}

/**
 * Pure reducer: Adds a new task.
 * Trims text, ignores empty/whitespace-only, caps text at 200 chars.
 * Assigns crypto.randomUUID() and marks done = false.
 */
export function addTask(
  tasks: TaskItem[],
  text: string,
  options?: { id?: string; createdAt?: number }
): TaskItem[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return tasks;
  }

  const boundedText = trimmed.slice(0, 200);
  const id =
    options?.id ??
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `task-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);
  const createdAt = options?.createdAt ?? Date.now();

  const newTask: TaskItem = {
    id,
    text: boundedText,
    done: false,
    createdAt,
  };

  return sortTasks([newTask, ...tasks]);
}

/**
 * Pure reducer: Toggles the done state of a task by ID.
 * When marked done, the task sinks below open tasks.
 */
export function toggleTask(tasks: TaskItem[], id: string): TaskItem[] {
  let found = false;
  const mapped = tasks.map((t) => {
    if (t.id === id) {
      found = true;
      return { ...t, done: !t.done };
    }
    return t;
  });

  if (!found) return tasks;
  return sortTasks(mapped);
}

/**
 * Pure reducer: Deletes a task by ID.
 */
export function deleteTask(tasks: TaskItem[], id: string): TaskItem[] {
  return tasks.filter((t) => t.id !== id);
}

/**
 * Counts the number of open (undone) tasks.
 */
export function getOpenTaskCount(tasks: TaskItem[]): number {
  return tasks.filter((t) => !t.done).length;
}

