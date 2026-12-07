import { render } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import {
  Sparkles,
  Music,
  Timer,
  CheckSquare,
  FileText,
  Clock,
  Calendar,
  Github,
  Code2,
  ArrowRight,
  ArrowLeft,
  Check,
  ExternalLink,
} from 'lucide-preact';
import { layoutItem, settingsItem } from '@/lib/storage';

interface WidgetChoice {
  id: string;
  name: string;
  desc: string;
  icon: any;
  defaultEnabled: boolean;
}

const AVAILABLE_WIDGETS: WidgetChoice[] = [
  {
    id: 'music',
    name: 'Universal Music Hub',
    desc: 'Control Spotify, YouTube, Soundcloud from any tab with one click.',
    icon: Music,
    defaultEnabled: true,
  },
  {
    id: 'pomodoro',
    name: 'Pomodoro Focus Timer',
    desc: 'Clean 25/5 intervals with gentle chime and cross-tab background sync.',
    icon: Timer,
    defaultEnabled: true,
  },
  {
    id: 'tasks',
    name: 'Local Tasks & Todos',
    desc: 'Distraction-free checklist saved strictly on this machine.',
    icon: CheckSquare,
    defaultEnabled: true,
  },
  {
    id: 'notes',
    name: 'Quick Scratchpad',
    desc: 'Instant notes per session that never leave your browser.',
    icon: FileText,
    defaultEnabled: true,
  },
  {
    id: 'clock',
    name: 'World Clocks & Timezones',
    desc: 'Live dual timezones for remote and global workflows.',
    icon: Clock,
    defaultEnabled: true,
  },
  {
    id: 'calendar',
    name: 'Google Calendar (Read-Only)',
    desc: 'At-a-glance view of your meetings today without tab switching.',
    icon: Calendar,
    defaultEnabled: false,
  },
  {
    id: 'dev-github',
    name: 'GitHub Contributions Streak',
    desc: 'Daily commit counter and streak tracker for developers.',
    icon: Github,
    defaultEnabled: false,
  },
  {
    id: 'dev-leetcode',
    name: 'LeetCode Problem Counter',
    desc: 'Track daily problem counts and stay consistent.',
    icon: Code2,
    defaultEnabled: false,
  },
];

function OnboardingApp() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedWidgets, setSelectedWidgets] = useState<Record<string, boolean>>({
    music: true,
    pomodoro: true,
    tasks: true,
    notes: true,
    clock: true,
    calendar: false,
    'dev-github': false,
    'dev-leetcode': false,
  });
  const [calendarConnecting, setCalendarConnecting] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [anonymousTelemetry, setAnonymousTelemetry] = useState(false);

  useEffect(() => {
    // Load existing layout if present
    layoutItem.getValue().then((layout) => {
      const studyProfile = layout?.profiles?.study;
      if (studyProfile && studyProfile.enabled) {
        setSelectedWidgets((prev) => ({
          ...prev,
          ...studyProfile.enabled,
        }));
      }
    });
  }, []);

  const toggleWidget = (id: string) => {
    setSelectedWidgets((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const applyPreset = (preset: 'focus' | 'developer' | 'all') => {
    if (preset === 'focus') {
      setSelectedWidgets({
        music: true,
        pomodoro: true,
        tasks: true,
        notes: true,
        clock: true,
        calendar: false,
        'dev-github': false,
        'dev-leetcode': false,
      });
    } else if (preset === 'developer') {
      setSelectedWidgets({
        music: true,
        pomodoro: true,
        tasks: true,
        notes: true,
        clock: true,
        calendar: false,
        'dev-github': true,
        'dev-leetcode': true,
      });
    } else {
      setSelectedWidgets({
        music: true,
        pomodoro: true,
        tasks: true,
        notes: true,
        clock: true,
        calendar: true,
        'dev-github': true,
        'dev-leetcode': true,
      });
    }
  };

  const handleConnectCalendar = async () => {
    setCalendarConnecting(true);
    setCalendarError(null);
    try {
      const res = await chrome.runtime.sendMessage({ type: 'CONNECT_CALENDAR' });
      if (res?.success) {
        setCalendarConnected(true);
        setSelectedWidgets((prev) => ({ ...prev, calendar: true }));
      } else if (res?.notConfigured) {
        setCalendarError('Calendar not configured in this build. See SETUP.md to add a Google OAuth Client ID.');
      } else {
        setCalendarError(res?.error || 'Calendar authorization was cancelled or failed.');
      }
    } catch (err: any) {
      setCalendarError(err?.message || 'Failed to communicate with background service worker.');
    } finally {
      setCalendarConnecting(false);
    }
  };

  const handleFinish = async () => {
    // Save choices to layoutItem
    const current = await layoutItem.getValue();
    const updatedProfiles = { ...current.profiles };
    if (updatedProfiles.study) {
      updatedProfiles.study = {
        ...updatedProfiles.study,
        enabled: {
          ...updatedProfiles.study.enabled,
          ...selectedWidgets,
        },
      };
    }
    await layoutItem.setValue({
      ...current,
      profiles: updatedProfiles,
    });

    // Save opt-in telemetry setting (default OFF)
    const currentSettings = await settingsItem.getValue();
    await settingsItem.setValue({
      ...currentSettings,
      anonymousTelemetry,
    });

    // Close onboarding tab and let user enjoy SlimBar
    window.close();
  };

  return (
    <main
      role="region"
      aria-label="SlimBar Setup Wizard"
      style={{
        width: '100%',
        maxWidth: '680px',
        backgroundColor: 'var(--sb-card)',
        borderRadius: '16px',
        border: '1px solid var(--sb-border)',
        padding: '36px',
        boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.2)',
      }}
    >
      {/* Progress Indicator */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '28px',
          borderBottom: '1px solid var(--sb-border)',
          paddingBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              backgroundColor: 'var(--sb-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '16px',
            }}
          >
            S
          </div>
          <span style={{ fontWeight: 600, fontSize: '18px', color: 'var(--sb-text)' }}>
            SlimBar
          </span>
        </div>
        <div
          role="status"
          aria-live="polite"
          style={{ fontSize: '14px', color: 'var(--sb-muted)', fontWeight: 500 }}
        >
          Step {step} of 3
        </div>
      </div>

      {/* Screen 1: Welcome & Alt+S Introduction */}
      {step === 1 && (
        <section aria-labelledby="step-1-heading">
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <h1
              id="step-1-heading"
              style={{
                fontSize: '24px',
                fontWeight: 700,
                color: 'var(--sb-text)',
                marginBottom: '10px',
              }}
            >
              Meet your new distraction-free sidebar
            </h1>
            <p
              style={{
                fontSize: '15px',
                color: 'var(--sb-muted)',
                maxWidth: '520px',
                margin: '0 auto',
              }}
            >
              SlimBar docks quietly to the edge of every webpage. Control music playing in other
              tabs, track your focus with Pomodoro, and take notes without leaving your flow.
            </p>
          </div>

          <div
            style={{
              backgroundColor: 'var(--sb-bg)',
              borderRadius: '12px',
              border: '1px solid var(--sb-border)',
              padding: '24px',
              marginBottom: '28px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
              <div
                style={{
                  padding: '10px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(59, 130, 246, 0.1)',
                  color: 'var(--sb-accent)',
                }}
              >
                <Sparkles size={24} />
              </div>
              <div>
                <h2 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--sb-text)' }}>
                  Global Toggle Shortcut
                </h2>
                <p style={{ fontSize: '13px', color: 'var(--sb-muted)' }}>
                  Press anytime on any webpage to expand or collapse SlimBar.
                </p>
              </div>
              <div
                style={{
                  marginLeft: 'auto',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <kbd
                  style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--sb-card)',
                    border: '1px solid var(--sb-border)',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: 'var(--sb-text)',
                  }}
                >
                  Alt
                </kbd>
                <span style={{ color: 'var(--sb-muted)' }}>+</span>
                <kbd
                  style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    backgroundColor: 'var(--sb-card)',
                    border: '1px solid var(--sb-border)',
                    fontSize: '13px',
                    fontWeight: 700,
                    color: 'var(--sb-text)',
                  }}
                >
                  S
                </kbd>
              </div>
            </div>

            <div
              style={{
                borderTop: '1px solid var(--sb-border)',
                paddingTop: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                fontSize: '13px',
                color: 'var(--sb-muted)',
              }}
            >
              <span>💡 On macOS you can also use <kbd>Option + S</kbd>, or click the SlimBar pin in your Chrome toolbar.</span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              onClick={() => setStep(2)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: 'var(--sb-accent)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '12px 24px',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Choose Widgets <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* Screen 2: Choose Widgets & Presets */}
      {step === 2 && (
        <section aria-labelledby="step-2-heading">
          <div style={{ marginBottom: '20px' }}>
            <h1
              id="step-2-heading"
              style={{
                fontSize: '22px',
                fontWeight: 700,
                color: 'var(--sb-text)',
                marginBottom: '6px',
              }}
            >
              Pick your active widgets
            </h1>
            <p style={{ fontSize: '14px', color: 'var(--sb-muted)' }}>
              Choose what appears on your sidebar. You can customize, reorder, and resize these
              anytime in Settings.
            </p>
          </div>

          {/* Quick Presets */}
          <div
            style={{
              display: 'flex',
              gap: '10px',
              marginBottom: '18px',
            }}
          >
            <button
              type="button"
              onClick={() => applyPreset('focus')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                backgroundColor: 'var(--sb-bg)',
                border: '1px solid var(--sb-border)',
                color: 'var(--sb-text)',
                cursor: 'pointer',
              }}
            >
              Preset: Focus & Study
            </button>
            <button
              type="button"
              onClick={() => applyPreset('developer')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                backgroundColor: 'var(--sb-bg)',
                border: '1px solid var(--sb-border)',
                color: 'var(--sb-text)',
                cursor: 'pointer',
              }}
            >
              Preset: Developer
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              style={{
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                backgroundColor: 'var(--sb-bg)',
                border: '1px solid var(--sb-border)',
                color: 'var(--sb-text)',
                cursor: 'pointer',
              }}
            >
              Preset: All Widgets
            </button>
          </div>

          {/* Widget Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
              marginBottom: '28px',
              maxHeight: '340px',
              overflowY: 'auto',
              paddingRight: '4px',
            }}
          >
            {AVAILABLE_WIDGETS.map((w) => {
              const isChecked = !!selectedWidgets[w.id];
              const IconComp = w.icon;
              return (
                <div
                  key={w.id}
                  onClick={() => toggleWidget(w.id)}
                  role="checkbox"
                  aria-checked={isChecked}
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === ' ' || e.key === 'Enter') {
                      e.preventDefault();
                      toggleWidget(w.id);
                    }
                  }}
                  style={{
                    backgroundColor: isChecked ? 'rgba(59, 130, 246, 0.08)' : 'var(--sb-bg)',
                    borderColor: isChecked ? 'var(--sb-accent)' : 'var(--sb-border)',
                    borderWidth: '1px',
                    borderStyle: 'solid',
                    borderRadius: '10px',
                    padding: '12px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <div
                    style={{
                      marginTop: '2px',
                      color: isChecked ? 'var(--sb-accent)' : 'var(--sb-muted)',
                    }}
                  >
                    <IconComp size={18} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        color: 'var(--sb-text)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span>{w.name}</span>
                      <div
                        style={{
                          width: '16px',
                          height: '16px',
                          borderRadius: '4px',
                          border: isChecked ? 'none' : '1px solid var(--sb-border)',
                          backgroundColor: isChecked ? 'var(--sb-accent)' : 'transparent',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#ffffff',
                        }}
                      >
                        {isChecked && <Check size={12} />}
                      </div>
                    </div>
                    <div
                      style={{
                        fontSize: '11px',
                        color: 'var(--sb-muted)',
                        marginTop: '2px',
                        lineHeight: 1.3,
                      }}
                    >
                      {w.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              onClick={() => setStep(1)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: 'transparent',
                color: 'var(--sb-text)',
                border: '1px solid var(--sb-border)',
                borderRadius: '8px',
                padding: '10px 18px',
                fontSize: '14px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={16} /> Back
            </button>
            <button
              onClick={() => setStep(3)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: 'var(--sb-accent)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '10px 22px',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Next: Calendar <ArrowRight size={16} />
            </button>
          </div>
        </section>
      )}

      {/* Screen 3: Connect Calendar (Optional) & Finish */}
      {step === 3 && (
        <section aria-labelledby="step-3-heading">
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                color: 'var(--sb-accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 12px auto',
              }}
            >
              <Calendar size={26} />
            </div>
            <h1
              id="step-3-heading"
              style={{
                fontSize: '22px',
                fontWeight: 700,
                color: 'var(--sb-text)',
                marginBottom: '8px',
              }}
            >
              Connect Google Calendar (Optional)
            </h1>
            <p
              style={{
                fontSize: '14px',
                color: 'var(--sb-muted)',
                maxWidth: '480px',
                margin: '0 auto',
              }}
            >
              See your daily meetings and upcoming events directly on your floating bar without
              opening a separate Google Calendar tab.
            </p>
          </div>

          <div
            style={{
              backgroundColor: 'var(--sb-bg)',
              borderRadius: '12px',
              border: '1px solid var(--sb-border)',
              padding: '20px',
              marginBottom: '24px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--sb-text)' }}>
                  Google Calendar Integration
                </div>
                <div style={{ fontSize: '12px', color: 'var(--sb-muted)', marginTop: '2px' }}>
                  Read-only access (<code style={{ fontSize: '11px' }}>calendar.readonly</code>).
                  Data stays 100% local on your device.
                </div>
              </div>

              {calendarConnected ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: 'var(--sb-success)',
                    fontSize: '13px',
                    fontWeight: 600,
                  }}
                >
                  <Check size={16} /> Connected
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectCalendar}
                  disabled={calendarConnecting}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--sb-accent)',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: calendarConnecting ? 'wait' : 'pointer',
                    opacity: calendarConnecting ? 0.7 : 1,
                  }}
                >
                  {calendarConnecting ? 'Connecting...' : 'Connect Calendar'}
                </button>
              )}
            </div>

            {calendarError && (
              <div
                style={{
                  marginTop: '12px',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  backgroundColor: 'rgba(239, 68, 68, 0.1)',
                  color: '#ef4444',
                  fontSize: '12px',
                }}
              >
                {calendarError}
              </div>
            )}
          </div>

          <div
            style={{
              backgroundColor: 'rgba(59, 130, 246, 0.05)',
              border: '1px solid rgba(59, 130, 246, 0.2)',
              borderRadius: '8px',
              padding: '12px 16px',
              marginBottom: '20px',
              fontSize: '12px',
              color: 'var(--sb-muted)',
              lineHeight: 1.4,
            }}
          >
            🔒 <strong>Privacy Guarantee</strong>: SlimBar has zero remote servers for your calendar
            events. Tokens and event titles are stored only in your browser's local sandbox and are
            never transferred to third parties or used for profiling.
          </div>

          {/* Opt-In Anonymous Usage Statistics (OFF by default) */}
          <div
            style={{
              backgroundColor: 'var(--sb-bg)',
              borderRadius: '10px',
              border: '1px solid var(--sb-border)',
              padding: '14px 16px',
              marginBottom: '28px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
            }}
          >
            <div>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--sb-text)' }}>
                Share Anonymous Usage Stats (Optional)
              </div>
              <div style={{ fontSize: '12px', color: 'var(--sb-muted)', marginTop: '2px' }}>
                OFF by default. Helps us improve with batched daily counts (bar expands & widget usage). Zero user ID, zero URLs, zero IP storage.
              </div>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={anonymousTelemetry}
                onChange={(e) => setAnonymousTelemetry((e.target as HTMLInputElement).checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--sb-accent)', cursor: 'pointer' }}
              />
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              onClick={() => setStep(2)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: 'transparent',
                color: 'var(--sb-text)',
                border: '1px solid var(--sb-border)',
                borderRadius: '8px',
                padding: '10px 18px',
                fontSize: '14px',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={16} /> Back
            </button>
            <button
              onClick={handleFinish}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: 'var(--sb-accent)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '10px 24px',
                fontSize: '14px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Start Using SlimBar <Check size={16} />
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

const rootEl = document.getElementById('onboarding-root');
if (rootEl) {
  render(<OnboardingApp />, rootEl);
}
