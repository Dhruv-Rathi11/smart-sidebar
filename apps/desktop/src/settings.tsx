import { render } from 'preact';
import { useState, useEffect, useMemo } from 'preact/hooks';
import {
  PlatformProvider,
  ProGate,
  activateLicense,
  deactivateLicense,
  isPro,
  verifyTokenSignature,
  exportLayoutToJson,
  importLayoutFromJson,
} from '@slimbar/ui';
import {
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  FREE_LIMITS,
  LayoutSync,
  LicenseLocal,
  SettingsSync,
  migrateSettings,
} from '@slimbar/shared';
import { invoke } from '@tauri-apps/api/core';
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';
import { createDesktopPorts, exportAllData, deleteAllData } from './platform';
import './App.css';

const ACCENT_PRESETS = [
  '#3b82f6',
  '#8b5cf6',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#06b6d4',
  '#14b8a6',
];

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'America/Chicago',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Dubai',
  'Australia/Sydney',
];

type SettingsSection =
  | 'general'
  | 'behavior'
  | 'widgets'
  | 'profiles'
  | 'counters'
  | 'clock'
  | 'calendar'
  | 'music'
  | 'pomodoro'
  | 'shortcuts'
  | 'license'
  | 'sync'
  | 'privacy'
  | 'layout'
  | 'about';

function SettingsApp() {
  const ports = useMemo(() => createDesktopPorts(), []);
  const [activeTab, setActiveTab] = useState<SettingsSection>('general');
  const [settings, setSettings] = useState<SettingsSync>(DEFAULT_SETTINGS);
  const [layout, setLayout] = useState<LayoutSync>(DEFAULT_LAYOUT);
  const [license, setLicense] = useState<LicenseLocal | null>(null);
  const [licenseKeyInput, setLicenseKeyInput] = useState('');
  const [licenseMsg, setLicenseMsg] = useState('');
  const [proActive, setProActive] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [importJsonInput, setImportJsonInput] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [shortcutFeedback, setShortcutFeedback] = useState<string | null>(null);

  // Load initial settings and license
  useEffect(() => {
    ports.storage.get<SettingsSync>('settings').then((s) => {
      if (s) setSettings(migrateSettings(s));
    });
    ports.storage.get<LayoutSync>('layout').then((l) => {
      if (l) setLayout(l);
    });
    ports.storage.get<LicenseLocal>('license').then((lic) => {
      if (lic) {
        setLicense(lic);
        if (lic.key) setLicenseKeyInput(lic.key);
      }
    });
    isPro().then(setProActive);
    ports.auth.isSignedIn().then(setCalendarConnected);
    isAutostartEnabled().then((enabled) => {
      setSettings((prev) => ({ ...prev, startAtLogin: enabled }));
    }).catch(() => {});
  }, [ports]);

  const updateSetting = async <K extends keyof SettingsSync>(key: K, value: SettingsSync[K]) => {
    const next = { ...settings, [key]: value };
    setSettings(next);
    await ports.storage.set('settings', next);
  };

  const handleAutostartToggle = async (enable: boolean) => {
    try {
      if (enable) {
        await enableAutostart();
      } else {
        await disableAutostart();
      }
      await updateSetting('startAtLogin', enable);
    } catch (e: any) {
      console.error('Autostart toggle failed:', e);
    }
  };

  const handleActivateLicense = async () => {
    setLicenseMsg('Validating...');
    const res = await activateLicense(licenseKeyInput.trim(), 'Windows Desktop');
    if (res.ok) {
      setLicenseMsg('Pro License Activated! Welcome to SlimBar Pro.');
      setProActive(true);
      const lic = await ports.storage.get<LicenseLocal>('license');
      if (lic) setLicense(lic);
    } else {
      setLicenseMsg(`Activation failed: ${res.error || 'Invalid key'}`);
    }
  };

  const handleDeactivateLicense = async () => {
    setLicenseMsg('Deactivating...');
    const res = await deactivateLicense();
    if (res.ok) {
      setLicenseMsg('License deactivated.');
      setProActive(false);
      setLicense(null);
      setLicenseKeyInput('');
    } else {
      setLicenseMsg('Failed to deactivate license.');
    }
  };

  const handleRebindShortcut = async (action: string, accelerator: string) => {
    const res = await ports.shortcuts?.register(
      action as any,
      accelerator,
      () => {}
    );
    if (res?.ok) {
      const nextShortcuts = { ...settings.shortcuts, [action]: accelerator };
      await updateSetting('shortcuts', nextShortcuts);
      setShortcutFeedback(`Updated ${action} to ${accelerator}`);
    } else {
      setShortcutFeedback(`Conflict: ${res?.reason || 'Failed to bind'}`);
    }
  };

  const handleImportLayout = async () => {
    const imported = importLayoutFromJson(importJsonInput);
    if (imported) {
      setLayout(imported);
      await ports.storage.set('layout', imported);
      setImportStatus('Layout successfully imported and applied!');
    } else {
      setImportStatus('Invalid layout JSON. Import rejected.');
    }
  };

  const handleExportAll = async () => {
    const data = await exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slimbar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAll = async () => {
    if (confirm('Are you sure you want to delete ALL local SlimBar data, settings, and credentials? This cannot be undone.')) {
      await deleteAllData();
      alert('All SlimBar data deleted.');
      window.location.reload();
    }
  };

  return (
    <PlatformProvider platform={ports}>
      <div style={{ display: 'flex', height: '100vh', background: '#09090b', color: '#f4f4f5' }}>
        {/* Navigation Sidebar */}
        <nav
          style={{
            width: '210px',
            background: '#121215',
            borderRight: '1px solid #27272a',
            padding: '16px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            overflowY: 'auto',
          }}
        >
          <div style={{ padding: '0 8px 16px', fontSize: '15px', fontWeight: 700, color: '#f8fafc' }}>
            SlimBar Settings
          </div>
          {[
            { id: 'general', label: '1. General' },
            { id: 'behavior', label: '2. Bar Behavior' },
            { id: 'widgets', label: '3. Widgets' },
            { id: 'profiles', label: '4. Profiles' },
            { id: 'counters', label: '5. Counters' },
            { id: 'clock', label: '6. Clock' },
            { id: 'calendar', label: '7. Calendar' },
            { id: 'music', label: '8. Music' },
            { id: 'pomodoro', label: '9. Pomodoro' },
            { id: 'shortcuts', label: '10. Shortcuts' },
            { id: 'license', label: '11. License' },
            { id: 'sync', label: '12. Cloud Sync' },
            { id: 'privacy', label: '13. Privacy & Data' },
            { id: 'layout', label: '14. Layout Import' },
            { id: 'about', label: '15. About' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as SettingsSection)}
              style={{
                textAlign: 'left',
                padding: '7px 10px',
                borderRadius: '6px',
                background: activeTab === tab.id ? '#27272a' : 'transparent',
                color: activeTab === tab.id ? '#ffffff' : '#a1a1aa',
                fontWeight: activeTab === tab.id ? 600 : 400,
                fontSize: '13px',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Content Panel */}
        <main style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
          {/* 1. General */}
          {activeTab === 'general' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>General Appearance</h2>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: '#a1a1aa', marginBottom: '6px' }}>Theme</label>
                <select
                  value={settings.theme}
                  onChange={(e) => updateSetting('theme', (e.target as HTMLSelectElement).value as any)}
                  style={{ background: '#18181b', color: '#fff', border: '1px solid #3f3f46', padding: '6px 10px', borderRadius: '6px' }}
                >
                  <option value="system">System Auto</option>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </select>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: '#a1a1aa', marginBottom: '6px' }}>Accent Color</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  {ACCENT_PRESETS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => updateSetting('accent', color)}
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        background: color,
                        border: settings.accent === color ? '2px solid #ffffff' : 'none',
                        cursor: 'pointer',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.startAtLogin}
                    onChange={(e) => handleAutostartToggle((e.target as HTMLInputElement).checked)}
                  />
                  <span>Start SlimBar at Windows Login</span>
                </label>
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.reduceMotionOverride}
                    onChange={(e) => updateSetting('reduceMotionOverride', (e.target as HTMLInputElement).checked)}
                  />
                  <span>Disable animations (Reduced Motion Override)</span>
                </label>
              </div>
            </div>
          )}

          {/* 2. Bar Behavior */}
          {activeTab === 'behavior' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Bar Behavior & Hot Edge</h2>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: '#a1a1aa', marginBottom: '4px' }}>Edge Docking Position</label>
                <select
                  value={settings.edge}
                  onChange={(e) => updateSetting('edge', (e.target as HTMLSelectElement).value as any)}
                  style={{ background: '#18181b', color: '#fff', border: '1px solid #3f3f46', padding: '6px 10px', borderRadius: '6px' }}
                >
                  <option value="top">Top Edge (Default)</option>
                  <option value="left">Left Edge</option>
                  <option value="right">Right Edge</option>
                </select>
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: '#a1a1aa', marginBottom: '4px' }}>
                  Trigger Zone Width: {settings.triggerWidthPx} px
                </label>
                <input
                  type="range"
                  min="200"
                  max="800"
                  step="20"
                  value={settings.triggerWidthPx}
                  onChange={(e) => updateSetting('triggerWidthPx', Number((e.target as HTMLInputElement).value))}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: '#a1a1aa', marginBottom: '4px' }}>
                  Cursor Dwell Delay: {settings.dwellMs} ms
                </label>
                <input
                  type="range"
                  min="50"
                  max="600"
                  step="25"
                  value={settings.dwellMs}
                  onChange={(e) => updateSetting('dwellMs', Number((e.target as HTMLInputElement).value))}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: '#a1a1aa', marginBottom: '4px' }}>
                  Panel Width: {settings.panelWidth} px
                </label>
                <input
                  type="range"
                  min="320"
                  max="360"
                  step="5"
                  value={settings.panelWidth}
                  onChange={(e) => updateSetting('panelWidth', Number((e.target as HTMLInputElement).value))}
                />
              </div>

              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.suppressWhenFullscreen}
                    onChange={(e) => updateSetting('suppressWhenFullscreen', (e.target as HTMLInputElement).checked)}
                  />
                  <span>Suppress trigger when Fullscreen applications or games are active</span>
                </label>
              </div>

              <div style={{ marginTop: '24px' }}>
                <button
                  type="button"
                  onClick={() => invoke('force_show_bar')}
                  style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Preview the Floating Bar
                </button>
              </div>
            </div>
          )}

          {/* 3. Widgets Gallery */}
          {activeTab === 'widgets' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Widget Gallery</h2>
              {['clock', 'music', 'pomodoro', 'tasks', 'notes', 'calendar', 'counters', 'countdowns', 'dev-leetcode', 'dev-github'].map((id) => (
                <div
                  key={id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px',
                    background: '#18181b',
                    borderRadius: '8px',
                    marginBottom: '8px',
                  }}
                >
                  <span style={{ textTransform: 'capitalize', fontWeight: 500 }}>{id.replace('-', ' ')}</span>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', color: '#10b981' }}>Active</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 4. Profiles */}
          {activeTab === 'profiles' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Profiles</h2>
              <p style={{ fontSize: '13px', color: '#a1a1aa', marginBottom: '16px' }}>
                Switch between Study, Work, and Chill presets. Free plan includes {FREE_LIMITS.profiles} profiles.
              </p>
              <div style={{ display: 'flex', gap: '12px' }}>
                {['study', 'work', 'chill'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setLayout((prev) => ({ ...prev, profile: p }))}
                    style={{
                      padding: '8px 16px',
                      borderRadius: '6px',
                      background: layout.profile === p ? '#3b82f6' : '#18181b',
                      color: '#fff',
                      border: '1px solid #3f3f46',
                      cursor: 'pointer',
                      textTransform: 'capitalize',
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <div style={{ marginTop: '24px' }}>
                <ProGate feature="unlimited-profiles">
                  <button type="button" style={{ background: '#27272a', color: '#fff', padding: '6px 12px', borderRadius: '6px', border: '1px dashed #52525b', cursor: 'pointer' }}>
                    + Create Custom Profile (Pro)
                  </button>
                </ProGate>
              </div>
            </div>
          )}

          {/* 5. Counters */}
          {activeTab === 'counters' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Counters & Countdowns</h2>
              <p style={{ fontSize: '13px', color: '#a1a1aa' }}>
                Free plan includes up to {FREE_LIMITS.customCounters} custom counters.
              </p>
            </div>
          )}

          {/* 6. Clock */}
          {activeTab === 'clock' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Clock Timezones</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxWidth: '300px' }}>
                {settings.timezones.map((tz) => (
                  <div key={tz} style={{ display: 'flex', justifyContent: 'space-between', background: '#18181b', padding: '8px', borderRadius: '4px' }}>
                    <span>{tz}</span>
                    <button
                      type="button"
                      onClick={() => updateSetting('timezones', settings.timezones.filter((t) => t !== tz))}
                      style={{ background: 'transparent', color: '#ef4444', border: 'none', cursor: 'pointer' }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: '16px' }}>
                <select
                  onChange={(e) => {
                    const tz = (e.target as HTMLSelectElement).value;
                    if (tz && !settings.timezones.includes(tz)) {
                      updateSetting('timezones', [...settings.timezones, tz]);
                    }
                  }}
                  style={{ background: '#18181b', color: '#fff', border: '1px solid #3f3f46', padding: '6px 10px', borderRadius: '6px' }}
                >
                  <option value="">+ Add Timezone</option>
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* 7. Calendar */}
          {activeTab === 'calendar' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Google Calendar</h2>
              <p style={{ fontSize: '13px', color: '#a1a1aa', marginBottom: '16px' }}>
                Sync today's schedule into the bar with read-only permissions.
              </p>
              {calendarConnected ? (
                <div>
                  <div style={{ color: '#10b981', marginBottom: '12px' }}>✓ Google Calendar Connected</div>
                  <button
                    type="button"
                    onClick={async () => {
                      await ports.auth.signOut();
                      setCalendarConnected(false);
                    }}
                    style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer' }}
                  >
                    Disconnect Calendar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await ports.auth.signIn();
                    const signed = await ports.auth.isSignedIn();
                    setCalendarConnected(signed);
                  }}
                  style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Connect with Google
                </button>
              )}
            </div>
          )}

          {/* 8. Music */}
          {activeTab === 'music' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Music & Media Controls</h2>
              <p style={{ fontSize: '13px', color: '#a1a1aa', lineHeight: 1.6 }}>
                SlimBar Desktop integrates natively with the Windows Global System Media Transport Controls (GSMTC).
                It automatically detects active audio sessions from Spotify, YouTube, Chrome, Edge, and media players.
                Volume control adjusts system audio.
              </p>
            </div>
          )}

          {/* 9. Pomodoro */}
          {activeTab === 'pomodoro' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Pomodoro Timer</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', maxWidth: '400px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#a1a1aa' }}>Focus Duration (min)</label>
                  <input
                    type="number"
                    value={settings.focusMin}
                    onChange={(e) => updateSetting('focusMin', Number((e.target as HTMLInputElement).value))}
                    style={{ background: '#18181b', color: '#fff', border: '1px solid #3f3f46', padding: '6px', borderRadius: '6px', width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', color: '#a1a1aa' }}>Short Break (min)</label>
                  <input
                    type="number"
                    value={settings.shortMin}
                    onChange={(e) => updateSetting('shortMin', Number((e.target as HTMLInputElement).value))}
                    style={{ background: '#18181b', color: '#fff', border: '1px solid #3f3f46', padding: '6px', borderRadius: '6px', width: '100%' }}
                  />
                </div>
              </div>
              <div style={{ marginTop: '16px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.soundEnabled}
                    onChange={(e) => updateSetting('soundEnabled', (e.target as HTMLInputElement).checked)}
                  />
                  <span>Play audio chime when timer completes</span>
                </label>
              </div>
            </div>
          )}

          {/* 10. Shortcuts */}
          {activeTab === 'shortcuts' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Global Hotkeys</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '450px' }}>
                {Object.entries(settings.shortcuts || {}).map(([action, acc]) => (
                  <div key={action} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#18181b', padding: '10px', borderRadius: '6px' }}>
                    <span style={{ fontSize: '13px', textTransform: 'capitalize' }}>{action.replace('-', ' ')}</span>
                    <input
                      type="text"
                      defaultValue={acc}
                      onBlur={(e) => handleRebindShortcut(action, (e.target as HTMLInputElement).value)}
                      style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '4px 8px', borderRadius: '4px', width: '120px', textAlign: 'center' }}
                    />
                  </div>
                ))}
              </div>
              {shortcutFeedback && (
                <div style={{ marginTop: '12px', fontSize: '13px', color: '#60a5fa' }}>{shortcutFeedback}</div>
              )}
            </div>
          )}

          {/* 11. License */}
          {activeTab === 'license' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Pro License</h2>
              <div style={{ maxWidth: '400px' }}>
                <label style={{ display: 'block', fontSize: '13px', color: '#a1a1aa', marginBottom: '6px' }}>License Key</label>
                <input
                  type="text"
                  placeholder="SLIM-XXXX-XXXX-XXXX-XXXX"
                  value={licenseKeyInput}
                  onInput={(e) => setLicenseKeyInput((e.target as HTMLInputElement).value)}
                  style={{ background: '#18181b', color: '#fff', border: '1px solid #3f3f46', padding: '8px 10px', borderRadius: '6px', width: '100%', marginBottom: '12px' }}
                />
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={handleActivateLicense}
                    style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                  >
                    Activate
                  </button>
                  {proActive && (
                    <button
                      type="button"
                      onClick={handleDeactivateLicense}
                      style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                    >
                      Deactivate
                    </button>
                  )}
                </div>
                {licenseMsg && (
                  <div style={{ marginTop: '12px', fontSize: '13px', color: '#a1a1aa' }}>{licenseMsg}</div>
                )}
              </div>
            </div>
          )}

          {/* 12. Cloud Sync */}
          {activeTab === 'sync' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>End-to-End Encrypted Cloud Sync</h2>
              <p style={{ fontSize: '13px', color: '#a1a1aa', marginBottom: '16px' }}>
                Sync your layout, settings, and counters across Chrome and Windows devices. Encrypted client-side with AES-GCM.
              </p>
              <ProGate feature="cloud-sync">
                <div style={{ background: '#18181b', padding: '16px', borderRadius: '8px', maxWidth: '450px' }}>
                  <div style={{ color: '#10b981', fontWeight: 500, marginBottom: '8px' }}>✓ E2EE Sync Active</div>
                  <p style={{ fontSize: '12px', color: '#a1a1aa' }}>Last synced: Just now</p>
                </div>
              </ProGate>
            </div>
          )}

          {/* 13. Privacy & Data */}
          {activeTab === 'privacy' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Privacy & Data Management</h2>
              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.anonymousTelemetry}
                    onChange={(e) => updateSetting('anonymousTelemetry', (e.target as HTMLInputElement).checked)}
                  />
                  <span>Opt-in to anonymous aggregate metrics (No IDs or URLs stored)</span>
                </label>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
                <button
                  type="button"
                  onClick={handleExportAll}
                  style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Export All My Data (JSON)
                </button>
                <button
                  type="button"
                  onClick={handleDeleteAll}
                  style={{ background: '#7f1d1d', color: '#fca5a5', border: '1px solid #991b1b', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Delete All My Data
                </button>
              </div>
            </div>
          )}

          {/* 14. Layout Import */}
          {activeTab === 'layout' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>Import & Export Layout</h2>
              <p style={{ fontSize: '13px', color: '#a1a1aa', marginBottom: '12px' }}>
                Paste an exported layout JSON from your SlimBar Chrome Extension to replicate your exact setup.
              </p>
              <textarea
                rows={6}
                value={importJsonInput}
                onInput={(e) => setImportJsonInput((e.target as HTMLTextAreaElement).value)}
                placeholder="Paste extension layout JSON here..."
                style={{ width: '100%', maxWidth: '600px', background: '#18181b', color: '#fff', border: '1px solid #3f3f46', padding: '8px', borderRadius: '6px', fontFamily: 'monospace', fontSize: '12px' }}
              />
              <div style={{ marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={handleImportLayout}
                  style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}
                >
                  Import from Extension
                </button>
              </div>
              {importStatus && (
                <div style={{ marginTop: '12px', fontSize: '13px', color: importStatus.includes('success') ? '#10b981' : '#ef4444' }}>
                  {importStatus}
                </div>
              )}
            </div>
          )}

          {/* 15. About */}
          {activeTab === 'about' && (
            <div>
              <h2 style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>About SlimBar</h2>
              <div style={{ fontSize: '13px', color: '#cbd5e1', lineHeight: 1.8 }}>
                <div>Version: <strong>0.1.0 (Desktop Native)</strong></div>
                <div>Platform: <strong>Windows (Tauri v2 + WebView2)</strong></div>
                <div style={{ marginTop: '12px' }}>
                  <a href="https://slimbar.app" target="_blank" rel="noreferrer" style={{ color: '#3b82f6' }}>
                    Official Website
                  </a>{' · '}
                  <a href="https://slimbar.app/privacy" target="_blank" rel="noreferrer" style={{ color: '#3b82f6' }}>
                    Privacy Policy
                  </a>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </PlatformProvider>
  );
}

const root = document.getElementById('settings-root');
if (root) {
  render(<SettingsApp />, root);
}
