import { useEffect, useState, useRef, useCallback } from 'preact/hooks';
import { WidgetProps } from '../registry/types';
import { getNotes, setNotes, watchNotes } from '../lib/storage';

export function NotesWidget({ size = 'compact' }: WidgetProps) {
  const [notes, setNotesState] = useState<string>('');
  const [charCount, setCharCount] = useState<number>(0);
  const debounceTimerRef = useRef<any>(null);
  const notesRef = useRef<string>('');
  const lastSavedRef = useRef<string>('');
  const isTouchedRef = useRef<boolean>(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Flush pending changes to local storage
  const flushSave = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const currentVal = textareaRef.current ? textareaRef.current.value : notesRef.current;
    if (currentVal !== lastSavedRef.current) {
      lastSavedRef.current = currentVal;
      await setNotes(currentVal);
      isTouchedRef.current = false;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    getNotes().then((loaded) => {
      if (isMounted && !isTouchedRef.current) {
        const text = loaded || '';
        setNotesState(text);
        setCharCount(text.length);
        notesRef.current = text;
        lastSavedRef.current = text;
      }
    });

    // Cross-tab sync via storage.watch
    const unwatch = watchNotes((newNotes) => {
      if (isMounted && typeof newNotes === 'string') {
        // If textarea is not currently active and not dirty, sync external edits
        if (document.activeElement !== textareaRef.current && !isTouchedRef.current) {
          setNotesState(newNotes);
          setCharCount(newNotes.length);
          notesRef.current = newNotes;
          lastSavedRef.current = newNotes;
        }
      }
    });

    // Save immediately on visibilitychange if page hides (e.g. user switches tabs)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushSave();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', flushSave);

    return () => {
      isMounted = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', flushSave);
      if (typeof unwatch === 'function') unwatch();
      flushSave();
    };
  }, [flushSave]);

  const handleInput = (e: Event) => {
    isTouchedRef.current = true;
    const val = (e.target as HTMLTextAreaElement).value;
    setNotesState(val);
    setCharCount(val.length);
    notesRef.current = val;

    // Debounce 500ms auto-save
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      flushSave();
    }, 500);
  };

  // Collapsed view (compact / icon)
  if (size === 'compact' || size === 'icon') {
    const preview = notes.trim() ? notes.trim().slice(0, 32) : '';
    return (
      <div
        class="sb-notes-compact"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '2px 0',
          fontSize: '12px',
          color: 'var(--fg, #f8fafc)',
        }}
      >
        <span
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '180px',
            color: preview ? 'var(--fg, #f8fafc)' : 'var(--fg-muted, #94a3b8)',
          }}
        >
          {preview || 'Empty notes'}
        </span>
        <span
          style={{
            fontSize: '11px',
            color: 'var(--fg-muted, #94a3b8)',
            marginLeft: '8px',
            flexShrink: 0,
          }}
          aria-label={`${charCount} characters`}
        >
          {charCount} {charCount === 1 ? 'char' : 'chars'}
        </span>
      </div>
    );
  }

  // Expanded view
  return (
    <div class="sb-notes-expanded" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <textarea
        ref={textareaRef}
        class="sb-notes-textarea"
        value={notes}
        onInput={handleInput}
        onChange={handleInput}
        onBlur={flushSave}
        placeholder="Type quick notes, ideas, links... (auto-saved locally)"
        aria-label="Notes scratchpad"
        rows={5}
        style={{
          width: '100%',
          minHeight: '110px',
          boxSizing: 'border-box',
          padding: '8px 10px',
          borderRadius: '6px',
          border: '1px solid var(--border, rgba(51, 65, 85, 0.7))',
          background: 'var(--surface-subtle, #172033)',
          color: 'var(--fg, #f8fafc)',
          fontSize: '12px',
          lineHeight: '1.5',
          resize: 'vertical',
          outline: 'none',
          fontFamily: 'inherit',
        }}
      />
      <div
        class="sb-notes-footer"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11px',
          color: 'var(--fg-muted, #94a3b8)',
        }}
      >
        <span>Auto-saved locally</span>
        <span aria-label={`${charCount} characters`}>
          {charCount} {charCount === 1 ? 'character' : 'characters'}
        </span>
      </div>
    </div>
  );
}
