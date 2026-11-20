import { useEffect, useState, useRef } from 'preact/hooks';
import { TaskItem } from '@slimbar/shared';
import { getTasks, setTasks, watchTasks } from '../lib/storage';
import { addTask, toggleTask, deleteTask, getOpenTaskCount } from '../lib/tasks';
import { WidgetProps } from '../registry/types';

export function TasksWidget({ size = 'compact' }: WidgetProps) {
  const [tasks, setTasksState] = useState<TaskItem[]>([]);
  const [inputText, setInputText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isMounted = true;
    getTasks().then((loaded) => {
      if (isMounted) {
        setTasksState(loaded || []);
      }
    });

    // Cross-tab sync via storage.watch
    const unwatch = watchTasks((newTasks) => {
      if (isMounted && newTasks) {
        setTasksState(newTasks);
      }
    });

    return () => {
      isMounted = false;
      if (typeof unwatch === 'function') unwatch();
    };
  }, []);

  const handleAddTask = async (e: Event) => {
    e.preventDefault();
    const raw = inputRef.current ? inputRef.current.value : inputText;
    const trimmed = raw.trim();
    if (!trimmed) return;

    const updated = addTask(tasks, trimmed);
    setTasksState(updated);
    setInputText('');
    if (inputRef.current) inputRef.current.value = '';
    await setTasks(updated);
  };

  const handleToggle = async (id: string) => {
    const updated = toggleTask(tasks, id);
    setTasksState(updated);
    await setTasks(updated);
  };

  const handleDelete = async (id: string) => {
    const updated = deleteTask(tasks, id);
    setTasksState(updated);
    await setTasks(updated);
  };

  const handleTaskKeyDown = (e: KeyboardEvent, id: string) => {
    if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      handleToggle(id);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      handleDelete(id);
    }
  };

  const openCount = getOpenTaskCount(tasks);

  // Collapsed view (compact / icon)
  if (size === 'compact' || size === 'icon') {
    return (
      <div
        class="sb-tasks-compact"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '2px 0',
          fontSize: '12px',
        }}
      >
        <span style={{ color: 'var(--fg, #f8fafc)' }}>
          {tasks.length === 0 ? 'No tasks' : `${tasks.length} total`}
        </span>
        <div
          class="sb-tasks-badge"
          aria-label={`${openCount} open tasks`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 600,
            padding: '2px 8px',
            borderRadius: '10px',
            background: openCount > 0 ? 'var(--accent, #3b82f6)' : 'var(--surface-subtle, #172033)',
            color: openCount > 0 ? 'var(--accent-contrast, #ffffff)' : 'var(--fg-muted, #94a3b8)',
          }}
        >
          {openCount} open
        </div>
      </div>
    );
  }

  // Expanded view
  return (
    <div class="sb-tasks-expanded" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {/* Input */}
      <form onSubmit={handleAddTask} style={{ display: 'flex', gap: '6px' }}>
        <input
          ref={inputRef}
          type="text"
          placeholder="Add a task... (Press Enter)"
          value={inputText}
          maxLength={200}
          aria-label="Add new task"
          onInput={(e) => setInputText((e.target as HTMLInputElement).value)}
          style={{
            flex: 1,
            padding: '6px 10px',
            borderRadius: '6px',
            border: '1px solid var(--border, rgba(51, 65, 85, 0.7))',
            background: 'var(--surface-subtle, #172033)',
            color: 'var(--fg, #f8fafc)',
            fontSize: '12px',
            outline: 'none',
          }}
        />
      </form>

      {/* Task list or empty state */}
      <div
        class="sb-tasks-list"
        role="list"
        aria-label="Tasks list"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          maxHeight: '220px',
          overflowY: 'auto',
        }}
      >
        {tasks.length === 0 ? (
          <div
            class="sb-tasks-empty"
            style={{
              padding: '16px 8px',
              textAlign: 'center',
              fontSize: '12px',
              color: 'var(--fg-muted, #94a3b8)',
            }}
          >
            <div style={{ fontSize: '18px', marginBottom: '4px' }}>✨</div>
            Nothing on your plate! Type above and press Enter.
          </div>
        ) : (
          tasks.map((task) => (
            <div
              key={task.id}
              class="sb-task-item"
              role="listitem"
              tabIndex={0}
              onKeyDown={(e) => handleTaskKeyDown(e, task.id)}
              aria-label={`Task: ${task.text}, ${task.done ? 'completed' : 'incomplete'}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '5px 8px',
                borderRadius: '6px',
                gap: '8px',
                cursor: 'pointer',
                background: 'transparent',
              }}
            >
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flex: 1,
                  cursor: 'pointer',
                  minWidth: 0,
                }}
              >
                <input
                  type="checkbox"
                  checked={task.done}
                  onChange={() => handleToggle(task.id)}
                  aria-label={`Mark "${task.text}" as ${task.done ? 'incomplete' : 'complete'}`}
                  style={{
                    accentColor: 'var(--accent, #3b82f6)',
                    cursor: 'pointer',
                    width: '14px',
                    height: '14px',
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: '12px',
                    color: task.done ? 'var(--fg-muted, #94a3b8)' : 'var(--fg, #f8fafc)',
                    textDecoration: task.done ? 'line-through' : 'none',
                    opacity: task.done ? 0.65 : 1,
                    wordBreak: 'break-word',
                  }}
                >
                  {task.text}
                </span>
              </label>

              <button
                type="button"
                class="sb-task-delete-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(task.id);
                }}
                aria-label={`Delete task: ${task.text}`}
                title="Delete task (Delete key)"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--fg-muted, #94a3b8)',
                  cursor: 'pointer',
                  fontSize: '14px',
                  lineHeight: '1',
                  padding: '2px 6px',
                  borderRadius: '4px',
                }}
              >
                ×
              </button>
            </div>
          ))
        )}
      </div>

      {tasks.length > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '11px',
            color: 'var(--fg-muted, #94a3b8)',
            paddingTop: '4px',
            borderTop: '1px solid var(--border, rgba(51, 65, 85, 0.4))',
          }}
        >
          <span>{openCount} remaining</span>
          <span>Space: toggle • Del: remove</span>
        </div>
      )}
    </div>
  );
}
