import { useState, useEffect, useMemo } from 'preact/hooks';
import { PlatformProvider, ClockWidget, MusicWidget, PomodoroWidget } from '@slimbar/ui';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { createDesktopPorts } from './platform';
import './App.css';

interface BarStatePayload {
  state: 'visible' | 'hidden' | 'leaving';
}

export function App() {
  const ports = useMemo(() => createDesktopPorts(), []);
  const [barState, setBarState] = useState<'visible' | 'hidden' | 'leaving'>('hidden');

  useEffect(() => {
    // 1. Listen for Rust hot-edge state machine transitions
    let unlistenState: (() => void) | null = null;
    listen<BarStatePayload>('bar://state', (event) => {
      setBarState(event.payload.state);
    }).then((unsub) => {
      unlistenState = unsub;
    });

    // 2. Dev mode inspection shortcut: F8 or Ctrl+Shift+B forces bar visibility
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F8' || (e.ctrlKey && e.shiftKey && e.key === 'B')) {
        invoke('force_show_bar').catch(() => {});
        setBarState('visible');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (unlistenState) unlistenState();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const isVisible = barState === 'visible' || barState === 'leaving';

  return (
    <PlatformProvider platform={ports}>
      <div
        className={`slimbar-window ${isVisible ? 'visible' : 'hidden'} ${
          barState === 'leaving' ? 'leaving' : ''
        }`}
      >
        <ClockWidget size="compact" />
        <MusicWidget size="compact" />
        <PomodoroWidget size="compact" />
      </div>
    </PlatformProvider>
  );
}
