import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
  BUILT_IN_WIDGETS,
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  LayoutSync,
  LicenseLocal,
  SettingsSync,
} from '@slimbar/shared';
import {
  getLayout,
  getLicense,
  getSettings,
  setLayout,
  setLicense,
  setSettings,
} from '../../lib/storage';

function OptionsApp() {
  const [settings, setSettingsState] = useState<SettingsSync>(DEFAULT_SETTINGS);
  const [layout, setLayoutState] = useState<LayoutSync>(DEFAULT_LAYOUT);
  const [license, setLicenseState] = useState<LicenseLocal | null>(null);
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseStatusMsg, setLicenseStatusMsg] = useState('');
  const [activeTab, setActiveTab] = useState<'general' | 'widgets' | 'license'>('general');

  useEffect(() => {
    getSettings().then(setSettingsState);
    getLayout().then(setLayoutState);
    getLicense().then((lic) => {
      setLicenseState(lic);
      if (lic.key) setLicenseInput(lic.key);
    });
  }, []);

  const handleUpdateSetting = async <K extends keyof SettingsSync>(key: K, val: SettingsSync[K]) => {
    const updated = { ...settings, [key]: val };
    setSettingsState(updated);
    await setSettings(updated);
  };

  const handleToggleWidget = async (widgetId: string) => {
    const profName = layout.profile;
    const prof = layout.profiles[profName];
    if (!prof) return;

    const currentEnabled = prof.enabled[widgetId] ?? false;
    const updatedLayout: LayoutSync = {
      ...layout,
      profiles: {
        ...layout.profiles,
        [profName]: {
          ...prof,
          enabled: {
            ...prof.enabled,
            [widgetId]: !currentEnabled,
          },
        },
      },
    };

    setLayoutState(updatedLayout);
    await setLayout(updatedLayout);
  };

  const handleActivateLicense = async () => {
    if (!licenseInput.trim()) return;
    setLicenseStatusMsg('Validating key with SlimBar server...');

    try {
      const res = await fetch('https://api.slimbar.dev/v1/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: licenseInput.trim(),
          instanceId: license?.instanceId || crypto.randomUUID(),
          deviceName: navigator.userAgent.slice(0, 50),
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const updated: LicenseLocal = {
          token: data.token,
          key: licenseInput.trim(),
          plan: data.plan,
          checkedAt: Date.now(),
          instanceId: license?.instanceId || crypto.randomUUID(),
        };
        setLicenseState(updated);
        await setLicense(updated);
        setLicenseStatusMsg('✅ License activated successfully! Pro features unlocked.');
      } else {
        setLicenseStatusMsg('❌ Invalid license key or activation limit reached.');
      }
    } catch {
      setLicenseStatusMsg('⚠️ Could not connect to license server. Check network connection.');
    }
  };

  const handleResetData = async () => {
    if (confirm('Are you sure you want to reset all SlimBar settings, tasks, and notes?')) {
      await chrome.storage.local.clear();
      await chrome.storage.sync.clear();
      window.location.reload();
    }
  };

  return (
    <div style={{ maxWidth: '800px', margin: '40px auto', padding: '0 20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #334155', paddingBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            ⚡ SlimBar Preferences
          </h1>
          <p style={{ color: '#94a3b8', fontSize: '13px', margin: '4px 0 0 0' }}>
            Configure sidebar behavior, widgets, profiles, and Pro licensing.
          </p>
        </div>

        <button
          onClick={handleResetData}
          style={{ background: '#334155', color: '#f8fafc', border: 'none', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}
        >
          Reset All Data
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '10px', margin: '24px 0 16px 0', borderBottom: '1px solid #334155' }}>
        {(['general', 'widgets', 'license'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '10px 16px',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === tab ? '2px solid #3b82f6' : '2px solid transparent',
              color: activeTab === tab ? '#3b82f6' : '#94a3b8',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              textTransform: 'capitalize',
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab 1: General */}
      {activeTab === 'general' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Theme</div>
              <div style={{ color: '#94a3b8', fontSize: '12px' }}>Choose visual appearance</div>
            </div>
            <select
              value={settings.theme}
              onChange={(e) => handleUpdateSetting('theme', (e.target as HTMLSelectElement).value as any)}
              style={{ background: '#0f172a', color: '#fff', border: '1px solid #475569', padding: '6px 12px', borderRadius: '6px' }}
            >
              <option value="system">System Default</option>
              <option value="dark">Dark Theme</option>
              <option value="light">Light Theme</option>
            </select>
          </div>

          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Screen Position</div>
              <div style={{ color: '#94a3b8', fontSize: '12px' }}>Side of screen where SlimBar attaches</div>
            </div>
            <select
              value={settings.position}
              onChange={(e) => handleUpdateSetting('position', (e.target as HTMLSelectElement).value as any)}
              style={{ background: '#0f172a', color: '#fff', border: '1px solid #475569', padding: '6px 12px', borderRadius: '6px' }}
            >
              <option value="right">Right Side</option>
              <option value="left">Left Side</option>
            </select>
          </div>

          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px' }}>
            <div style={{ fontWeight: 600, marginBottom: '6px' }}>Keyboard Shortcuts</div>
            <div style={{ color: '#94a3b8', fontSize: '12px' }}>
              Toggle Bar: <kbd style={{ background: '#0f172a', padding: '2px 6px', borderRadius: '4px', border: '1px solid #475569' }}>Alt+S</kbd> &nbsp;|&nbsp;
              Play/Pause Media: <kbd style={{ background: '#0f172a', padding: '2px 6px', borderRadius: '4px', border: '1px solid #475569' }}>Alt+P</kbd>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Widgets Gallery */}
      {activeTab === 'widgets' && (
        <div>
          <div style={{ marginBottom: '16px', color: '#94a3b8', fontSize: '13px' }}>
            Customize widgets for profile: <strong style={{ color: '#fff' }}>{layout.profile}</strong>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '14px' }}>
            {BUILT_IN_WIDGETS.map((widget) => {
              const currentProf = layout.profiles[layout.profile] || layout.profiles.study;
              const isEnabled = currentProf?.enabled[widget.id] ?? false;

              return (
                <div
                  key={widget.id}
                  style={{
                    background: '#1e293b',
                    padding: '14px',
                    borderRadius: '8px',
                    border: isEnabled ? '1px solid #3b82f6' : '1px solid #334155',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 600, fontSize: '13px' }}>{widget.name}</span>
                      <span style={{ fontSize: '10px', background: '#334155', padding: '2px 6px', borderRadius: '4px', textTransform: 'uppercase' }}>
                        {widget.category}
                      </span>
                    </div>
                    <p style={{ color: '#94a3b8', fontSize: '11px', margin: 0, minHeight: '32px' }}>
                      {widget.description}
                    </p>
                  </div>

                  <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      onClick={() => handleToggleWidget(widget.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontWeight: 600,
                        background: isEnabled ? '#ef4444' : '#3b82f6',
                        color: '#fff',
                      }}
                    >
                      {isEnabled ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 3: License */}
      {activeTab === 'license' && (
        <div style={{ background: '#1e293b', padding: '20px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '16px' }}>SlimBar Pro Activation</h3>
            <p style={{ color: '#94a3b8', fontSize: '12px', margin: 0 }}>
              Enter your license key received from Lemon Squeezy to unlock end-to-end encrypted layout sync, multi-calendar support, and advanced stats.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              placeholder="SLIM-XXXX-XXXX-XXXX"
              value={licenseInput}
              onInput={(e) => setLicenseInput((e.target as HTMLInputElement).value)}
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: '6px',
                border: '1px solid #475569',
                background: '#0f172a',
                color: '#fff',
                fontFamily: 'monospace',
                fontSize: '13px',
              }}
            />
            <button
              onClick={handleActivateLicense}
              style={{
                padding: '10px 18px',
                borderRadius: '6px',
                background: '#3b82f6',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Activate Key
            </button>
          </div>

          {licenseStatusMsg && (
            <div style={{ fontSize: '12px', color: licenseStatusMsg.startsWith('✅') ? '#10b981' : '#f59e0b' }}>
              {licenseStatusMsg}
            </div>
          )}

          {license?.plan && (
            <div style={{ borderTop: '1px solid #334155', paddingTop: '10px', fontSize: '12px', color: '#94a3b8' }}>
              Active Plan: <strong style={{ color: '#fff', textTransform: 'capitalize' }}>{license.plan}</strong>
              &nbsp;|&nbsp; Device ID: <code>{license.instanceId.slice(0, 8)}...</code>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const root = document.getElementById('options-root');
if (root) {
  render(<OptionsApp />, root);
}

