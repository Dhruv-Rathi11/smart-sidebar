import { useState, useEffect, useMemo, useRef } from 'preact/hooks';
import {
  PlatformProvider,
  ClockWidget,
  MusicWidget,
  PomodoroWidget,
  TasksWidget,
  NotesWidget,
} from '@slimbar/ui';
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
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // 1. Check first-run onboarding
    ports.storage.get<boolean>('desktop:onboarded').then((onboarded) => {
      if (!onboarded) {
        setOnboardingOpen(true);
      }
    });

    // 2. Listen for Rust hot-edge state machine transitions
    let unlistenState: (() => void) | null = null;
    listen<BarStatePayload>('bar://state', (event) => {
      setBarState(event.payload.state);
      if (event.payload.state === 'visible' && containerRef.current) {
        containerRef.current.focus();
      }
    }).then((unsub) => {
      unlistenState = unsub;
    });

    // 3. Listen for shortcut triggered
    let unlistenShortcut: (() => void) | null = null;
    listen<string>('shortcut://triggered', (event) => {
      if (event.payload === 'toggle-bar') {
        invoke('toggle_bar').catch(() => {});
      }
    }).then((unsub) => {
      unlistenShortcut = unsub;
    });

    // 4. Keyboard accessibility: Esc to close, Dev shortcut F8
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        invoke('toggle_bar').catch(() => {});
        setBarState('hidden');
      } else if (e.key === 'F8' || (e.ctrlKey && e.shiftKey && e.key === 'B')) {
        invoke('force_show_bar').catch(() => {});
        setBarState('visible');
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (unlistenState) unlistenState();
      if (unlistenShortcut) unlistenShortcut();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [ports]);

  const completeOnboarding = async () => {
    await ports.storage.set('desktop:onboarded', true);
    setOnboardingOpen(false);
  };

  const isVisible = barState === 'visible' || barState === 'leaving';

  return (
    <PlatformProvider platform={ports}>
      <div
        ref={containerRef}
        tabIndex={0}
        role="region"
        aria-label="SlimBar Floating Navigation"
        className={`slimbar-window ${isVisible ? 'visible' : 'hidden'} ${
          barState === 'leaving' ? 'leaving' : ''
        }`}
      >
        <ClockWidget size="compact" />
        <MusicWidget size="compact" />
        <PomodoroWidget size="compact" />
        <TasksWidget size="compact" />
        <NotesWidget size="compact" />
      </div>

      {onboardingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to SlimBar"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: '#18181b',
              border: '1px solid #27272a',
              borderRadius: '12px',
              padding: '24px',
              maxWidth: '360px',
              color: '#f4f4f5',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
            }}
          >
            {onboardingStep === 0 && (
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
                  Welcome to SlimBar
                </h2>
                <p style={{ fontSize: '13px', color: '#a1a1aa', lineHeight: 1.5, marginBottom: '16px' }}>
                  SlimBar docks invisibly at the top edge of your screen. Move your cursor to the top center or press <strong>Alt+S</strong> anytime to reveal it.
                </p>
                <button
                  type="button"
                  onClick={() => setOnboardingStep(1)}
                  style={{
                    background: '#3b82f6',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: 500,
                    width: '100%',
                  }}
                >
                  Next: Widgets
                </button>
              </div>
            )}

            {onboardingStep === 1 && (
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
                  Everyday Productivity
                </h2>
                <p style={{ fontSize: '13px', color: '#a1a1aa', lineHeight: 1.5, marginBottom: '16px' }}>
                  Control your media (Spotify, YouTube, Media Players), run Pomodoro timers, and check tasks with zero window switching.
                </p>
                <button
                  type="button"
                  onClick={() => setOnboardingStep(2)}
                  style={{
                    background: '#3b82f6',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: 500,
                    width: '100%',
                  }}
                >
                  Next: Start at Login
                </button>
              </div>
            )}

            {onboardingStep === 2 && (
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '8px' }}>
                  Ready to Go!
                </h2>
                <p style={{ fontSize: '13px', color: '#a1a1aa', lineHeight: 1.5, marginBottom: '16px' }}>
                  Configure hotkeys, start at login, and connect Google Calendar in the Settings window.
                </p>
                <button
                  type="button"
                  onClick={completeOnboarding}
                  style={{
                    background: '#10b981',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '13px',
                    fontWeight: 500,
                    width: '100%',
                  }}
                >
                  Get Started
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </PlatformProvider>
  );
}
