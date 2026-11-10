import { useEffect, useState } from 'preact/hooks';
import { TaskItem } from '@slimbar/shared';
import { getNotes, getTasks, setNotes, setTasks } from '../lib/storage';
import { WidgetProps } from '../registry/types';

export function TasksWidget({ size }: WidgetProps) {
  const [tasks, setTasksState] = useState<TaskItem[]>([]);
  const [inputText, setInputText] = useState('');
  const [notes, setNotesState] = useState('');
  const [showNotes, setShowNotes] = useState(false);

  useEffect(() => {
    getTasks().then(setTasksState);
    getNotes().then(setNotesState);
  }, []);

  const handleAddTask = async (e: Event) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const newTask: TaskItem = {
      id: crypto.randomUUID(),
      text: inputText.trim(),
      done: false,
      createdAt: Date.now(),
    };

    const updated = [newTask, ...tasks];
    setTasksState(updated);
    setInputText('');
    await setTasks(updated);
  };

  const handleToggleTask = async (id: string) => {
    const updated = tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
    setTasksState(updated);
    await setTasks(updated);
  };

  const handleDeleteTask = async (id: string) => {
    const updated = tasks.filter((t) => t.id !== id);
    setTasksState(updated);
    await setTasks(updated);
  };

  const handleNotesChange = async (val: string) => {
    setNotesState(val);
    await setNotes(val);
  };

  return (
    <div class="sb-widget-card">
      <div class="sb-widget-header">
        <div class="sb-widget-title-group">
          <span>Tasks</span>
        </div>
        <button
          onClick={() => setShowNotes(!showNotes)}
          class="sb-btn-icon"
          style={{ fontSize: '11px', padding: '2px 6px', color: showNotes ? 'var(--sb-accent)' : 'inherit' }}
        >
          {showNotes ? 'Tasks view' : 'Scratchpad'}
        </button>
      </div>

      {!showNotes ? (
        <>
          <form onSubmit={handleAddTask} style={{ display: 'flex', gap: '6px' }}>
            <input
              type="text"
              placeholder="Add quick task... (Enter)"
              value={inputText}
              onInput={(e) => setInputText((e.target as HTMLInputElement).value)}
              style={{
                flex: 1,
                padding: '6px 8px',
                borderRadius: '6px',
                border: '1px solid var(--sb-border)',
                background: 'var(--sb-surface-subtle)',
                color: 'var(--sb-text-main)',
                fontSize: '12px',
                outline: 'none',
              }}
            />
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '140px', overflowY: 'auto' }}>
            {tasks.length === 0 ? (
              <div style={{ fontSize: '11px', color: 'var(--sb-text-subtle)', textAlign: 'center', padding: '8px 0' }}>
                All clear! No pending tasks.
              </div>
            ) : (
              tasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '3px 0',
                    fontSize: '12px',
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', flex: 1 }}>
                    <input
                      type="checkbox"
                      checked={task.done}
                      onChange={() => handleToggleTask(task.id)}
                      style={{ accentColor: 'var(--sb-accent)' }}
                    />
                    <span
                      style={{
                        color: task.done ? 'var(--sb-text-subtle)' : 'var(--sb-text-main)',
                        textDecoration: task.done ? 'line-through' : 'none',
                        wordBreak: 'break-word',
                      }}
                    >
                      {task.text}
                    </span>
                  </label>
                  <button
                    onClick={() => handleDeleteTask(task.id)}
                    class="sb-btn-icon"
                    style={{ fontSize: '12px', opacity: 0.6 }}
                  >
                    ×
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <textarea
          placeholder="Scratchpad note... (auto-saves locally)"
          value={notes}
          onInput={(e) => handleNotesChange((e.target as HTMLTextAreaElement).value)}
          rows={5}
          style={{
            width: '100%',
            padding: '6px 8px',
            borderRadius: '6px',
            border: '1px solid var(--sb-border)',
            background: 'var(--sb-surface-subtle)',
            color: 'var(--sb-text-main)',
            fontSize: '12px',
            resize: 'vertical',
            outline: 'none',
            fontFamily: 'monospace',
          }}
        />
      )}
    </div>
  );
}

