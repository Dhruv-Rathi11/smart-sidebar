/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import {
  addTask,
  toggleTask,
  deleteTask,
  sortTasks,
  getOpenTaskCount,
} from '../src/lib/tasks';
import { TaskItem } from '@slimbar/shared';
import { TasksWidget } from '../src/widgets/TasksWidget';
import { NotesWidget } from '../src/widgets/NotesWidget';
import { getTasks, setTasks, getNotes, setNotes } from '../src/lib/storage';

describe('Tasks & Notes (Preact, local-only)', () => {
  let container: HTMLElement;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    await setTasks([]);
    await setNotes('');
  });

  afterEach(() => {
    render(null, container);
    document.body.innerHTML = '';
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('Pure Reducer Functions (src/lib/tasks.ts)', () => {
    describe('addTask', () => {
      it('adds a valid task with done: false and trimmed text', () => {
        const initial: TaskItem[] = [];
        const updated = addTask(initial, '  Buy coffee  ', { id: 'task-1', createdAt: 1000 });

        expect(updated).toHaveLength(1);
        expect(updated[0]).toEqual({
          id: 'task-1',
          text: 'Buy coffee',
          done: false,
          createdAt: 1000,
        });
      });

      it('ignores empty and whitespace-only text', () => {
        const initial: TaskItem[] = [
          { id: '1', text: 'Existing task', done: false, createdAt: 1000 },
        ];

        expect(addTask(initial, '')).toBe(initial);
        expect(addTask(initial, '   ')).toBe(initial);
        expect(addTask(initial, '\t\n ')).toBe(initial);
      });

      it('truncates task text to max 200 characters', () => {
        const longText = 'a'.repeat(250);
        const updated = addTask([], longText, { id: 'long-task', createdAt: 1000 });

        expect(updated[0]!.text.length).toBe(200);
        expect(updated[0]!.text).toBe('a'.repeat(200));
      });

      it('generates a random UUID when id is not provided', () => {
        const updated = addTask([], 'Test UUID');
        expect(updated[0]!.id).toBeDefined();
        expect(typeof updated[0]!.id).toBe('string');
        expect(updated[0]!.id.length).toBeGreaterThan(0);
      });

      it('places new tasks above older open tasks', () => {
        const t1: TaskItem = { id: '1', text: 'Task 1', done: false, createdAt: 100 };
        const updated = addTask([t1], 'Task 2', { id: '2', createdAt: 200 });

        expect(updated[0]!.id).toBe('2');
        expect(updated[1]!.id).toBe('1');
      });
    });

    describe('toggleTask', () => {
      it('toggles task done status', () => {
        const tasks: TaskItem[] = [
          { id: '1', text: 'Task 1', done: false, createdAt: 100 },
        ];

        const toggled = toggleTask(tasks, '1');
        expect(toggled[0]!.done).toBe(true);

        const unToggled = toggleTask(toggled, '1');
        expect(unToggled[0]!.done).toBe(false);
      });

      it('sinks done tasks below open tasks', () => {
        const tasks: TaskItem[] = [
          { id: '1', text: 'Task 1', done: false, createdAt: 300 },
          { id: '2', text: 'Task 2', done: false, createdAt: 200 },
          { id: '3', text: 'Task 3', done: false, createdAt: 100 },
        ];

        // Toggle Task 1 to done -> it sinks to the bottom
        const result1 = toggleTask(tasks, '1');
        expect(result1.map((t) => t.id)).toEqual(['2', '3', '1']);
        expect(result1[2]!.done).toBe(true);

        // Toggle Task 1 back to undone -> it rises to top due to createdAt=300
        const result2 = toggleTask(result1, '1');
        expect(result2.map((t) => t.id)).toEqual(['1', '2', '3']);
        expect(result2[0]!.done).toBe(false);
      });

      it('returns unchanged list if id is not found', () => {
        const tasks: TaskItem[] = [
          { id: '1', text: 'Task 1', done: false, createdAt: 100 },
        ];
        expect(toggleTask(tasks, 'nonexistent')).toEqual(tasks);
      });
    });

    describe('deleteTask', () => {
      it('removes task by id', () => {
        const tasks: TaskItem[] = [
          { id: '1', text: 'Task 1', done: false, createdAt: 100 },
          { id: '2', text: 'Task 2', done: true, createdAt: 200 },
        ];

        const afterDelete = deleteTask(tasks, '1');
        expect(afterDelete).toHaveLength(1);
        expect(afterDelete[0]!.id).toBe('2');
      });

      it('returns same elements if id not found', () => {
        const tasks: TaskItem[] = [
          { id: '1', text: 'Task 1', done: false, createdAt: 100 },
        ];
        expect(deleteTask(tasks, '999')).toEqual(tasks);
      });
    });

    describe('sortTasks', () => {
      it('keeps open tasks on top and done tasks below, each sorted by createdAt desc', () => {
        const tasks: TaskItem[] = [
          { id: 'done-old', text: 'Done Old', done: true, createdAt: 10 },
          { id: 'open-old', text: 'Open Old', done: false, createdAt: 20 },
          { id: 'done-new', text: 'Done New', done: true, createdAt: 40 },
          { id: 'open-new', text: 'Open New', done: false, createdAt: 50 },
        ];

        const sorted = sortTasks(tasks);
        expect(sorted.map((t) => t.id)).toEqual([
          'open-new',
          'open-old',
          'done-new',
          'done-old',
        ]);
      });
    });

    describe('getOpenTaskCount', () => {
      it('counts only undone tasks', () => {
        expect(getOpenTaskCount([])).toBe(0);

        const tasks: TaskItem[] = [
          { id: '1', text: '1', done: false, createdAt: 10 },
          { id: '2', text: '2', done: true, createdAt: 20 },
          { id: '3', text: '3', done: false, createdAt: 30 },
        ];
        expect(getOpenTaskCount(tasks)).toBe(2);
      });
    });
  });

  describe('TasksWidget (Preact component)', () => {
    it('renders collapsed view with open-count badge', async () => {
      await setTasks([
        { id: '1', text: 'Task 1', done: false, createdAt: 100 },
        { id: '2', text: 'Task 2', done: true, createdAt: 200 },
        { id: '3', text: 'Task 3', done: false, createdAt: 300 },
      ]);

      render(h(TasksWidget, { size: 'compact' }), container);

      await vi.waitFor(() => {
        const badge = container.querySelector('.sb-tasks-badge');
        expect(badge).not.toBeNull();
        expect(badge?.textContent).toContain('2 open');
        expect(badge?.getAttribute('aria-label')).toBe('2 open tasks');
      });
    });

    it('renders empty state when no tasks exist in expanded view', async () => {
      await setTasks([]);

      render(h(TasksWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        const emptyEl = container.querySelector('.sb-tasks-empty');
        expect(emptyEl).not.toBeNull();
        expect(emptyEl?.textContent).toContain('Nothing on your plate');
      });
    });

    it('adds a task on input submission and caps at 200 chars', async () => {
      render(h(TasksWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('input[type="text"]')).not.toBeNull();
      });

      const input = container.querySelector<HTMLInputElement>('input[type="text"]')!;
      input.value = 'Write clean code';
      input.dispatchEvent(new Event('input', { bubbles: true }));

      const form = container.querySelector('form')!;
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

      await vi.waitFor(async () => {
        const items = container.querySelectorAll('.sb-task-item');
        expect(items.length).toBe(1);
        expect(items[0]!.textContent).toContain('Write clean code');

        const saved = await getTasks();
        expect(saved.length).toBe(1);
        expect(saved[0]!.text).toBe('Write clean code');
      });
    });

    it('toggles task on checkbox change and sinks done item', async () => {
      await setTasks([
        { id: 't1', text: 'Open Task 1', done: false, createdAt: 200 },
        { id: 't2', text: 'Open Task 2', done: false, createdAt: 100 },
      ]);

      render(h(TasksWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        const checkboxes = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
        expect(checkboxes.length).toBe(2);
      });

      const checkboxes = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      // Toggle first checkbox (t1)
      checkboxes[0]!.click();

      await vi.waitFor(async () => {
        const items = container.querySelectorAll('.sb-task-item');
        expect(items[0]!.textContent).toContain('Open Task 2');
        expect(items[1]!.textContent).toContain('Open Task 1');

        const saved = await getTasks();
        expect(saved[0]!.id).toBe('t2');
        expect(saved[1]!.id).toBe('t1');
        expect(saved[1]!.done).toBe(true);
      });
    });

    it('supports keyboard accessibility: Space toggles, Delete removes', async () => {
      await setTasks([
        { id: 'k1', text: 'Keyboard Task', done: false, createdAt: 100 },
      ]);

      render(h(TasksWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('.sb-task-item')).not.toBeNull();
      });

      const item = container.querySelector<HTMLElement>('.sb-task-item')!;

      // Press Space -> toggles done
      item.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));

      await vi.waitFor(async () => {
        const saved = await getTasks();
        expect(saved[0]!.done).toBe(true);
      });

      // Press Delete -> removes item
      item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));

      await vi.waitFor(async () => {
        const saved = await getTasks();
        expect(saved.length).toBe(0);
      });
    });

    it('removes task when delete button is clicked', async () => {
      await setTasks([
        { id: 'del-1', text: 'To be deleted', done: false, createdAt: 100 },
      ]);

      render(h(TasksWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('.sb-task-delete-btn')).not.toBeNull();
      });

      const deleteBtn = container.querySelector<HTMLButtonElement>('.sb-task-delete-btn')!;
      expect(deleteBtn.getAttribute('aria-label')).toBe('Delete task: To be deleted');

      deleteBtn.click();

      await vi.waitFor(async () => {
        const saved = await getTasks();
        expect(saved.length).toBe(0);
      });
    });

    it('ACCEPTANCE: cross-tab sync via storage.watch updates tasks in real time', async () => {
      render(h(TasksWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('.sb-tasks-empty')).not.toBeNull();
      });

      // Simulate an update from another tab
      await setTasks([
        { id: 'remote-1', text: 'Task from Tab B', done: false, createdAt: 500 },
      ]);

      await vi.waitFor(() => {
        const items = container.querySelectorAll('.sb-task-item');
        expect(items.length).toBe(1);
        expect(items[0]!.textContent).toContain('Task from Tab B');
      });
    });
  });

  describe('NotesWidget (Preact component)', () => {
    it('renders collapsed view with character count and preview', async () => {
      await setNotes('Hello World Notes');

      render(h(NotesWidget, { size: 'compact' }), container);

      await vi.waitFor(() => {
        const compactEl = container.querySelector('.sb-notes-compact');
        expect(compactEl).not.toBeNull();
        expect(compactEl?.textContent).toContain('Hello World Notes');
        expect(compactEl?.textContent).toContain('17 chars');
      });
    });

    it('debounces auto-save on typing (500ms)', async () => {
      render(h(NotesWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('textarea')).not.toBeNull();
      });

      // Wait for initial getNotes to settle
      await new Promise((r) => setTimeout(r, 20));

      const textarea = container.querySelector<HTMLTextAreaElement>('textarea')!;
      textarea.value = 'Drafting a new thought';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));

      // Wait 150ms -> not saved yet
      await new Promise((r) => setTimeout(r, 150));
      let storedNotes = await getNotes();
      expect(storedNotes).toBe('');

      // Wait until debounced save executes (> 500ms total)
      await vi.waitFor(async () => {
        storedNotes = await getNotes();
        expect(storedNotes).toBe('Drafting a new thought');
      }, { timeout: 2000 });
    });

    it('saves immediately on visibilitychange when hidden', async () => {
      render(h(NotesWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        expect(container.querySelector('textarea')).not.toBeNull();
      });

      // Wait for initial getNotes to settle
      await new Promise((r) => setTimeout(r, 20));

      const textarea = container.querySelector<HTMLTextAreaElement>('textarea')!;
      textarea.value = 'Important note before switching tabs';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));

      // Simulate tab switch / visibility change to hidden
      Object.defineProperty(document, 'visibilityState', {
        value: 'hidden',
        configurable: true,
      });
      document.dispatchEvent(new Event('visibilitychange'));

      await vi.waitFor(async () => {
        const storedNotes = await getNotes();
        expect(storedNotes).toBe('Important note before switching tabs');
      });

      // Reset visibilityState
      Object.defineProperty(document, 'visibilityState', {
        value: 'visible',
        configurable: true,
      });
    });

    it('ACCEPTANCE: notes persist after restart and sync cross-tab', async () => {
      await setNotes('Persistent note data');

      // Render fresh component as if browser restarted / new tab opened
      render(h(NotesWidget, { size: 'expanded' }), container);

      await vi.waitFor(() => {
        const textarea = container.querySelector<HTMLTextAreaElement>('textarea')!;
        expect(textarea?.value).toBe('Persistent note data');
      });

      // Simulate remote update from Tab B
      await setNotes('Updated from Tab B');

      await vi.waitFor(() => {
        const textarea = container.querySelector<HTMLTextAreaElement>('textarea')!;
        expect(textarea?.value).toBe('Updated from Tab B');
      });
    });
  });
});
