import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
  BUILT_IN_WIDGETS,
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  LayoutSync,
  LicenseLocal,
  SettingsSync,
  WidgetSize,
} from '@slimbar/shared';
import {
  getLayout,
  getLicense,
  getSettings,
  setLayout,
  setLicense,
  setSettings,
  getSyncPassphrase,
  setSyncPassphrase,
  getSyncMeta,
  watchSyncMeta,
  SyncMeta,
} from '../../lib/storage';
import {
  getAllWidgets,
  getWidget,
  reorderWidgets,
  toggleWidget,
  setWidgetSize,
  exportLayoutToJson,
  importLayoutFromJson,
  WidgetDef,
} from '../../registry';
import { requestGitHubPermission } from '../../lib/github';
import {
  activateLicense,
  deactivateLicense,
  isPro,
  verifyTokenSignature,
} from '../../lib/license';
import { syncLayout } from '../../lib/sync';
import { ProGate } from '../../components/ProGate';

const ACCENT_PRESETS = [
  '#3b82f6', // Blue
  '#8b5cf6', // Purple
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#ef4444', // Red
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#14b8a6', // Teal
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

function formatRelativeTime(timestamp: number | null): string {
  if (!timestamp) return 'Never synced';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec} seconds ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin === 1) return '1 minute ago';
  if (diffMin < 60) return `${diffMin} minutes ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours === 1) return '1 hour ago';
  if (diffHours < 24) return `${diffHours} hours ago`;
  return new Date(timestamp).toLocaleDateString();
}

function OptionsApp() {
  const [settings, setSettingsState] = useState<SettingsSync>(DEFAULT_SETTINGS);
  const [layout, setLayoutState] = useState<LayoutSync>(DEFAULT_LAYOUT);
  const [license, setLicenseState] = useState<LicenseLocal | null>(null);
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseStatusMsg, setLicenseStatusMsg] = useState('');
  const [proActive, setProActive] = useState<boolean>(false);
  const [tokenExp, setTokenExp] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'general' | 'widgets' | 'sync' | 'license'>('general');

  // Cloud Sync state
  const [syncPassphrase, setSyncPassphraseState] = useState('');
  const [syncPassphraseInput, setSyncPassphraseInput] = useState('');
  const [syncMeta, setSyncMetaState] = useState<SyncMeta | null>(null);
  const [syncStatusMsg, setSyncStatusMsg] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);

  // Input states for list editors
  const [newSiteInput, setNewSiteInput] = useState('');
  const [newTzInput, setNewTzInput] = useState('UTC');

  // Customization & Profiles state
  const [selectedProfile, setSelectedProfile] = useState<string>('study');
  const [editingWidget, setEditingWidget] = useState<WidgetDef | null>(null);
  const [widgetSettingsDraft, setWidgetSettingsDraft] = useState<Record<string, any>>({});
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importInputText, setImportInputText] = useState('');
  const [importFeedback, setImportFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  const refreshProStatus = async () => {
    const lic = await getLicense();
    setLicenseState(lic);
    if (lic.key) setLicenseInput(lic.key);

    const active = await isPro();
    setProActive(active);

    if (lic.token) {
      const payload = await verifyTokenSignature(lic.token);
      if (payload?.exp) {
        setTokenExp(payload.exp * 1000);
      } else {
        setTokenExp(null);
      }
    } else {
      setTokenExp(null);
    }
  };

  useEffect(() => {
    getSettings().then(setSettingsState);
    getLayout().then((l) => {
      if (l) {
        setLayoutState(l);
        if (l.profile) setSelectedProfile(l.profile);
      }
    });
    getSyncPassphrase().then((p) => {
      setSyncPassphraseState(p);
      setSyncPassphraseInput(p);
    });
    getSyncMeta().then(setSyncMetaState);
    const unwatchSync = watchSyncMeta(setSyncMetaState);
    refreshProStatus();

    return () => {
      if (typeof unwatchSync === 'function') unwatchSync();
    };
  }, []);

  const handleSavePassphrase = async () => {
    const trimmed = syncPassphraseInput.trim();
    if (!trimmed) {
      setSyncStatusMsg('❌ Passphrase cannot be empty');
      return;
    }
    await setSyncPassphrase(trimmed);
    setSyncPassphraseState(trimmed);
    setSyncStatusMsg('✅ Passphrase saved securely on this device');
    setTimeout(() => setSyncStatusMsg(''), 4000);
  };

  const handleSyncNow = async () => {
    setIsSyncing(true);
    setSyncStatusMsg('🔄 Syncing...');
    try {
      const res = await syncLayout({ forceUpload: true });
      if (res.ok) {
        setSyncStatusMsg('✅ Sync complete!');
        const meta = await getSyncMeta();
        setSyncMetaState(meta);
      } else {
        setSyncStatusMsg(`❌ Sync failed: ${res.error || 'Unknown error'}`);
      }
    } catch (err: any) {
      setSyncStatusMsg(`❌ Error: ${err.message || 'Failed'}`);
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncStatusMsg(''), 6000);
    }
  };

  const handleUpdateSetting = async <K extends keyof SettingsSync>(key: K, val: SettingsSync[K]) => {
    const updated = { ...settings, [key]: val };
    setSettingsState(updated);
    await setSettings(updated);
  };

  const handleAddDisabledSite = async () => {
    const trimmed = newSiteInput.trim();
    if (!trimmed) return;
    if (settings.disabledSites.includes(trimmed)) {
      setNewSiteInput('');
      return;
    }
    const updatedSites = [...settings.disabledSites, trimmed];
    setNewSiteInput('');
    await handleUpdateSetting('disabledSites', updatedSites);
  };

  const handleRemoveDisabledSite = async (siteToRemove: string) => {
    const updatedSites = settings.disabledSites.filter((s) => s !== siteToRemove);
    await handleUpdateSetting('disabledSites', updatedSites);
  };

  const handleAddTimezone = async () => {
    const trimmed = newTzInput.trim();
    if (!trimmed) return;
    if (settings.timezones.includes(trimmed)) return;
    const updatedTz = [...settings.timezones, trimmed];
    await handleUpdateSetting('timezones', updatedTz);
  };

  const handleRemoveTimezone = async (tzToRemove: string) => {
    const updatedTz = settings.timezones.filter((t) => t !== tzToRemove);
    await handleUpdateSetting('timezones', updatedTz);
  };

  const handleSwitchProfile = async (profName: string) => {
    setSelectedProfile(profName);
    const updatedLayout: LayoutSync = {
      ...layout,
      profile: profName,
    };
    setLayoutState(updatedLayout);
    await setLayout(updatedLayout);
  };

  const handleToggleWidget = async (widgetId: string) => {
    const prof = layout.profiles[selectedProfile] || layout.profiles.study;
    if (!prof) return;

    const currentEnabled = prof.enabled[widgetId] ?? false;

    // Prompt for optional permission on enabling GitHub
    if (widgetId === 'dev-github' && !currentEnabled) {
      const granted = await requestGitHubPermission();
      if (!granted) {
        return;
      }
    }

    const currentOrder = prof.order || [];
    const newOrder = currentOrder.includes(widgetId) ? currentOrder : [...currentOrder, widgetId];

    const updatedLayout: LayoutSync = {
      ...layout,
      profiles: {
        ...layout.profiles,
        [selectedProfile]: {
          ...prof,
          order: newOrder,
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

  const handleSizeChange = async (widgetId: string, size: WidgetSize) => {
    const prof = layout.profiles[selectedProfile] || layout.profiles.study;
    if (!prof) return;

    const updatedLayout: LayoutSync = {
      ...layout,
      profiles: {
        ...layout.profiles,
        [selectedProfile]: {
          ...prof,
          sizes: {
            ...prof.sizes,
            [widgetId]: size,
          },
        },
      },
    };

    setLayoutState(updatedLayout);
    await setLayout(updatedLayout);
  };

  const handleMoveUp = async (index: number) => {
    if (index <= 0) return;
    const prof = layout.profiles[selectedProfile] || layout.profiles.study;
    if (!prof) return;

    const newOrder = [...prof.order];
    const item = newOrder.splice(index, 1)[0];
    if (item) {
      newOrder.splice(index - 1, 0, item);
    }

    const updatedLayout: LayoutSync = {
      ...layout,
      profiles: {
        ...layout.profiles,
        [selectedProfile]: {
          ...prof,
          order: newOrder,
        },
      },
    };

    setLayoutState(updatedLayout);
    await setLayout(updatedLayout);
  };

  const handleMoveDown = async (index: number) => {
    const prof = layout.profiles[selectedProfile] || layout.profiles.study;
    if (!prof || index >= prof.order.length - 1) return;

    const newOrder = [...prof.order];
    const item = newOrder.splice(index, 1)[0];
    if (item) {
      newOrder.splice(index + 1, 0, item);
    }

    const updatedLayout: LayoutSync = {
      ...layout,
      profiles: {
        ...layout.profiles,
        [selectedProfile]: {
          ...prof,
          order: newOrder,
        },
      },
    };

    setLayoutState(updatedLayout);
    await setLayout(updatedLayout);
  };

  const handleOpenSettings = (widget: WidgetDef) => {
    setEditingWidget(widget);
    const existing = layout.widgetSettings?.[widget.id] || {};
    const defaults: Record<string, any> = {};
    if (widget.settingsSchema) {
      for (const [k, v] of Object.entries(widget.settingsSchema)) {
        defaults[k] = existing[k] !== undefined ? existing[k] : v.default;
      }
    }
    setWidgetSettingsDraft(defaults);
  };

  const handleSaveSettings = async () => {
    if (!editingWidget) return;
    const updatedLayout: LayoutSync = {
      ...layout,
      widgetSettings: {
        ...(layout.widgetSettings || {}),
        [editingWidget.id]: widgetSettingsDraft,
      },
    };

    setLayoutState(updatedLayout);
    await setLayout(updatedLayout);
    setEditingWidget(null);
  };

  const handleExportLayout = () => {
    const jsonStr = exportLayoutToJson(layout);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `slimbar-layout-${selectedProfile}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = async (jsonText: string) => {
    setImportFeedback(null);
    const imported = importLayoutFromJson(jsonText);
    if (!imported) {
      setImportFeedback({
        type: 'error',
        msg: 'Failed to import layout: Invalid format, unknown widget IDs, or exceeded 100KB limit.',
      });
      return;
    }

    setLayoutState(imported);
    if (imported.profile) {
      setSelectedProfile(imported.profile);
    }
    await setLayout(imported);
    setImportFeedback({
      type: 'success',
      msg: 'Layout successfully imported and applied!',
    });
    setTimeout(() => {
      setImportModalOpen(false);
      setImportFeedback(null);
      setImportInputText('');
    }, 1200);
  };

  const handleFileUpload = (e: Event) => {
    const input = e.target as HTMLInputElement;
    if (!input.files || !input.files[0]) return;
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        setImportInputText(text);
        handleImportSubmit(text);
      }
    };
    reader.readAsText(file);
  };

  const handleActivateLicense = async () => {
    if (!licenseInput.trim()) return;
    setLicenseStatusMsg('Validating key with SlimBar server...');

    const res = await activateLicense(licenseInput.trim());
    if (res.ok) {
      setLicenseStatusMsg('✅ License activated successfully! Pro features unlocked.');
      await refreshProStatus();
    } else {
      setLicenseStatusMsg('❌ ' + (res.error || 'Invalid license'));
    }
  };

  const handleDeactivateLicense = async () => {
    if (confirm('Are you sure you want to deactivate this device? It will free up an activation slot for another browser.')) {
      setLicenseStatusMsg('Deactivating device...');
      await deactivateLicense();
      setLicenseInput('');
      setLicenseStatusMsg('Device deactivated successfully.');
      await refreshProStatus();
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
    <div style={{ maxWidth: '800px', margin: '40px auto', padding: '0 20px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #334155', paddingBottom: '20px' }}>
        <div>
          <h1 style={{ fontSize: '24px', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            ⚡ SlimBar Preferences
          </h1>
          <p style={{ color: '#94a3b8', fontSize: '13px', margin: '4px 0 0 0' }}>
            Configure appearance, position, custom width, disabled sites, timezones, and licensing.
          </p>
        </div>

        <button
          onClick={handleResetData}
          style={{ background: '#334155', color: '#f8fafc', border: 'none', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px' }}
        >
          Reset All Data
        </button>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '10px', margin: '24px 0 16px 0', borderBottom: '1px solid #334155' }}>
        {(['general', 'widgets', 'sync', 'license'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            style={{
              padding: '10px 16px',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === tab ? `2px solid ${settings.accent || '#3b82f6'}` : '2px solid transparent',
              color: activeTab === tab ? (settings.accent || '#3b82f6') : '#94a3b8',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              textTransform: 'capitalize',
            }}
          >
            {tab === 'sync' ? 'Cloud Sync' : tab}
          </button>
        ))}
      </div>

      {/* Tab 1: General Preferences */}
      {activeTab === 'general' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Theme */}
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Theme Mode</div>
              <div style={{ color: '#94a3b8', fontSize: '12px' }}>Choose visual appearance (System automatically follows OS theme)</div>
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

          {/* Screen Position */}
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Screen Position</div>
              <div style={{ color: '#94a3b8', fontSize: '12px' }}>Choose where SlimBar sits: Right, Left, or Top (horizontal strip)</div>
            </div>
            <select
              value={settings.position}
              onChange={(e) => handleUpdateSetting('position', (e.target as HTMLSelectElement).value as any)}
              style={{ background: '#0f172a', color: '#fff', border: '1px solid #475569', padding: '6px 12px', borderRadius: '6px' }}
            >
              <option value="right">Right Side (Vertical Strip)</option>
              <option value="left">Left Side (Vertical Strip)</option>
              <option value="top">Top (Horizontal 44px Strip)</option>
            </select>
          </div>

          {/* Expanded Dock Width */}
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600 }}>Expanded Dock Width</div>
                <div style={{ color: '#94a3b8', fontSize: '12px' }}>Adjust sidebar width when expanded (280px - 500px)</div>
              </div>
              <div style={{ fontWeight: 700, fontSize: '14px', color: settings.accent || '#3b82f6' }}>
                {settings.width}px
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '11px', color: '#94a3b8' }}>280px</span>
              <input
                type="range"
                min="280"
                max="500"
                step="5"
                value={settings.width}
                onInput={(e) => handleUpdateSetting('width', Number((e.target as HTMLInputElement).value))}
                style={{ flex: 1, accentColor: settings.accent || '#3b82f6', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '11px', color: '#94a3b8' }}>500px</span>
            </div>
          </div>

          {/* Accent Colour */}
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600 }}>Accent Colour</div>
                <div style={{ color: '#94a3b8', fontSize: '12px' }}>Highlight color used across controls, indicators, and buttons</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="color"
                  value={settings.accent || '#3b82f6'}
                  onChange={(e) => handleUpdateSetting('accent', (e.target as HTMLInputElement).value)}
                  style={{ width: '36px', height: '36px', border: 'none', borderRadius: '6px', background: 'transparent', cursor: 'pointer' }}
                />
                <input
                  type="text"
                  value={settings.accent || '#3b82f6'}
                  onChange={(e) => {
                    const val = (e.target as HTMLInputElement).value;
                    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
                      handleUpdateSetting('accent', val);
                    }
                  }}
                  style={{ width: '85px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: '12px', fontFamily: 'monospace' }}
                />
              </div>
            </div>
            {/* Color Presets */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>Presets:</span>
              {ACCENT_PRESETS.map((color) => (
                <button
                  key={color}
                  onClick={() => handleUpdateSetting('accent', color)}
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '50%',
                    backgroundColor: color,
                    border: settings.accent === color ? '2px solid #fff' : '1px solid rgba(255,255,255,0.2)',
                    cursor: 'pointer',
                    boxShadow: settings.accent === color ? `0 0 6px ${color}` : 'none',
                  }}
                  title={color}
                  aria-label={`Select accent color ${color}`}
                />
              ))}
            </div>
          </div>

          {/* Per-Site Disable List */}
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Disabled Websites</div>
              <div style={{ color: '#94a3b8', fontSize: '12px' }}>
                SlimBar will not mount or show on these domains or URLs (e.g. accounts.google.com, docs.google.com)
              </div>
            </div>

            {/* Input row */}
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder="e.g. mail.google.com or https://example.com"
                value={newSiteInput}
                onInput={(e) => setNewSiteInput((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddDisabledSite();
                }}
                style={{ flex: 1, padding: '8px 12px', borderRadius: '6px', border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: '13px' }}
              />
              <button
                onClick={handleAddDisabledSite}
                style={{ padding: '8px 16px', borderRadius: '6px', background: settings.accent || '#3b82f6', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer', fontSize: '13px' }}
              >
                Add Site
              </button>
            </div>

            {/* List of disabled sites */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
              {settings.disabledSites.length === 0 ? (
                <span style={{ fontSize: '12px', color: '#64748b' }}>No disabled sites configured.</span>
              ) : (
                settings.disabledSites.map((site) => (
                  <span
                    key={site}
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>{site}</span>
                    <button
                      onClick={() => handleRemoveDisabledSite(site)}
                      style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px', padding: 0 }}
                      title={`Remove ${site}`}
                      aria-label={`Remove ${site}`}
                    >
                      ✕
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Timezones Configuration */}
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Active Timezones</div>
              <div style={{ color: '#94a3b8', fontSize: '12px' }}>
                Used in the clock strip and calendar widgets for multi-timezone tracking
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <select
                value={newTzInput}
                onChange={(e) => setNewTzInput((e.target as HTMLSelectElement).value)}
                style={{ flex: 1, padding: '8px 12px', borderRadius: '6px', border: '1px solid #475569', background: '#0f172a', color: '#fff', fontSize: '13px' }}
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              <button
                onClick={handleAddTimezone}
                style={{ padding: '8px 16px', borderRadius: '6px', background: settings.accent || '#3b82f6', color: '#fff', border: 'none', fontWeight: 600, cursor: 'pointer', fontSize: '13px' }}
              >
                Add Timezone
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
              {settings.timezones.length === 0 ? (
                <span style={{ fontSize: '12px', color: '#64748b' }}>No custom timezones added.</span>
              ) : (
                settings.timezones.map((tz) => (
                  <span
                    key={tz}
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      padding: '4px 10px',
                      borderRadius: '16px',
                      fontSize: '12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <span>{tz}</span>
                    <button
                      onClick={() => handleRemoveTimezone(tz)}
                      style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '12px', padding: 0 }}
                      title={`Remove ${tz}`}
                      aria-label={`Remove ${tz}`}
                    >
                      ✕
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Keyboard Shortcuts Info */}
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px' }}>
            <div style={{ fontWeight: 600, marginBottom: '6px' }}>Keyboard Shortcuts</div>
            <div style={{ color: '#94a3b8', fontSize: '12px' }}>
              Toggle Bar: <kbd style={{ background: '#0f172a', padding: '2px 6px', borderRadius: '4px', border: '1px solid #475569' }}>Alt+S</kbd> &nbsp;|&nbsp;
              Play/Pause Media: <kbd style={{ background: '#0f172a', padding: '2px 6px', borderRadius: '4px', border: '1px solid #475569' }}>Alt+P</kbd>
            </div>
          </div>

          {/* Privacy & Anonymous Telemetry */}
          <div style={{ background: '#1e293b', padding: '16px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
            <div>
              <div style={{ fontWeight: 600 }}>Anonymous Usage Statistics</div>
              <div style={{ color: '#94a3b8', fontSize: '12px', marginTop: '2px' }}>
                Opt-in only (OFF by default). Sends batched aggregate daily counts (bar expands & widget clicks). Zero user ID, zero URLs, zero IP storage.
              </div>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={!!settings.anonymousTelemetry}
                onChange={(e) => handleUpdateSetting('anonymousTelemetry', (e.target as HTMLInputElement).checked)}
                style={{ width: '18px', height: '18px', accentColor: settings.accent || '#3b82f6', cursor: 'pointer' }}
              />
            </label>
          </div>
        </div>
      )}

      {/* Tab 2: Widgets Gallery & Customization */}
      {activeTab === 'widgets' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Header Row: Profile Switcher & Layout Export/Import */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              background: '#1e293b',
              padding: '14px 16px',
              borderRadius: '8px',
            }}
          >
            {/* Profiles */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '13px', color: '#94a3b8', fontWeight: 600 }}>Profile:</span>
              <div style={{ display: 'flex', gap: '6px' }}>
                {(['study', 'work', 'chill'] as const).map((prof) => (
                  <button
                    key={prof}
                    onClick={() => handleSwitchProfile(prof)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      background: selectedProfile === prof ? (settings.accent || '#3b82f6') : '#0f172a',
                      color: selectedProfile === prof ? '#fff' : '#94a3b8',
                      textTransform: 'capitalize',
                      transition: 'all 120ms ease',
                    }}
                  >
                    {prof}
                    {prof === 'chill' && <span style={{ fontSize: '10px', marginLeft: '4px', opacity: 0.8 }}>★</span>}
                  </button>
                ))}
              </div>
            </div>

            {/* Export & Import JSON Actions */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                onClick={handleExportLayout}
                style={{
                  background: '#334155',
                  color: '#f8fafc',
                  border: 'none',
                  padding: '7px 12px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
                title="Export layout and widget settings to JSON"
              >
                <span>💾</span> Export JSON
              </button>

              <button
                onClick={() => setImportModalOpen(true)}
                style={{
                  background: '#334155',
                  color: '#f8fafc',
                  border: 'none',
                  padding: '7px 12px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
                title="Import layout JSON (max 100KB)"
              >
                <span>📥</span> Import JSON
              </button>
            </div>
          </div>

          {/* Widgets List Ordered by Active Profile */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {(() => {
              const currentProf = layout.profiles[selectedProfile] || layout.profiles.study;
              const orderedIds = currentProf?.order || [];
              const allRegistered = getAllWidgets();

              // Combine ordered and remaining registered widgets
              const widgetCards: Array<{
                id: string;
                name: string;
                description: string;
                icon: string;
                sizes: WidgetSize[];
                def?: WidgetDef;
                settingsSchema?: any;
              }> = [];
              const visited = new Set<string>();

              orderedIds.forEach((id) => {
                const reg = getWidget(id);
                const builtin = BUILT_IN_WIDGETS.find((b) => b.id === id);
                if (reg || builtin) {
                  widgetCards.push({
                    id,
                    name: reg?.name || builtin?.name || id,
                    description: builtin?.description || `${reg?.name || id} widget for SlimBar`,
                    icon: reg?.icon || '📦',
                    sizes: reg?.sizes || (builtin?.supportedSizes as any) || ['compact', 'expanded'],
                    def: reg,
                    settingsSchema: reg?.settingsSchema,
                  });
                  visited.add(id);
                }
              });

              allRegistered.forEach((reg) => {
                if (!visited.has(reg.id)) {
                  const builtin = BUILT_IN_WIDGETS.find((b) => b.id === reg.id);
                  widgetCards.push({
                    id: reg.id,
                    name: reg.name,
                    description: builtin?.description || `${reg.name} widget for SlimBar`,
                    icon: reg.icon || '📦',
                    sizes: reg.sizes || ['compact', 'expanded'],
                    def: reg,
                    settingsSchema: reg.settingsSchema,
                  });
                }
              });

              return widgetCards.map((widget, idx) => {
                const isEnabled = currentProf?.enabled[widget.id] ?? false;
                const currentSize: WidgetSize = (currentProf?.sizes[widget.id] as WidgetSize) || 'compact';

                return (
                  <div
                    key={widget.id}
                    style={{
                      background: '#1e293b',
                      padding: '14px 16px',
                      borderRadius: '8px',
                      border: isEnabled ? `1px solid ${settings.accent || '#3b82f6'}` : '1px solid #334155',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                    }}
                  >
                    {/* Left: Reorder buttons, Icon, Name, Description */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '240px' }}>
                      {/* Reorder Buttons */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <button
                          onClick={() => handleMoveUp(idx)}
                          disabled={idx === 0}
                          style={{
                            background: '#0f172a',
                            color: idx === 0 ? '#475569' : '#f8fafc',
                            border: '1px solid #334155',
                            borderRadius: '4px',
                            width: '24px',
                            height: '20px',
                            fontSize: '10px',
                            cursor: idx === 0 ? 'default' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          aria-label={`Move ${widget.name} up`}
                          title="Move up in order"
                        >
                          ▲
                        </button>
                        <button
                          onClick={() => handleMoveDown(idx)}
                          disabled={idx >= widgetCards.length - 1}
                          style={{
                            background: '#0f172a',
                            color: idx >= widgetCards.length - 1 ? '#475569' : '#f8fafc',
                            border: '1px solid #334155',
                            borderRadius: '4px',
                            width: '24px',
                            height: '20px',
                            fontSize: '10px',
                            cursor: idx >= widgetCards.length - 1 ? 'default' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          aria-label={`Move ${widget.name} down`}
                          title="Move down in order"
                        >
                          ▼
                        </button>
                      </div>

                      {/* Icon & Details */}
                      <div style={{ fontSize: '24px', width: '32px', textAlign: 'center' }}>
                        {widget.icon}
                      </div>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 600, fontSize: '14px', color: '#f8fafc' }}>{widget.name}</span>
                          {widget.def?.proOnly && (
                            <span style={{ fontSize: '10px', background: '#f59e0b', color: '#000', padding: '1px 5px', borderRadius: '4px', fontWeight: 700 }}>
                              PRO
                            </span>
                          )}
                        </div>
                        <div style={{ color: '#94a3b8', fontSize: '12px', marginTop: '2px' }}>
                          {widget.description}
                        </div>
                      </div>
                    </div>

                    {/* Right: Size selector, Settings button, ON/OFF Toggle */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {/* Size Selector */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '11px', color: '#94a3b8' }}>Size:</span>
                        <select
                          value={currentSize}
                          onChange={(e) => handleSizeChange(widget.id, (e.target as HTMLSelectElement).value as WidgetSize)}
                          style={{
                            background: '#0f172a',
                            color: '#fff',
                            border: '1px solid #475569',
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '12px',
                          }}
                          aria-label={`Select size for ${widget.name}`}
                        >
                          {widget.sizes.map((sz) => (
                            <option key={sz} value={sz}>
                              {sz}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Settings Button */}
                      {widget.settingsSchema && (
                        <button
                          onClick={() => widget.def && handleOpenSettings(widget.def)}
                          style={{
                            background: '#334155',
                            color: '#f8fafc',
                            border: 'none',
                            padding: '5px 10px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                          aria-label={`Settings for ${widget.name}`}
                        >
                          ⚙️ Settings
                        </button>
                      )}

                      {/* ON/OFF Toggle Button */}
                      <button
                        onClick={() => handleToggleWidget(widget.id)}
                        style={{
                          padding: '6px 14px',
                          borderRadius: '6px',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: 700,
                          background: isEnabled ? '#10b981' : '#475569',
                          color: '#fff',
                          minWidth: '55px',
                          textAlign: 'center',
                          transition: 'background 120ms ease',
                        }}
                        aria-label={`Toggle ${widget.name}`}
                      >
                        {isEnabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        </div>
      )}

      {/* Settings Form Modal */}
      {editingWidget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
          }}
          onClick={() => setEditingWidget(null)}
        >
          <div
            style={{
              background: '#1e293b',
              border: '1px solid #475569',
              borderRadius: '10px',
              maxWidth: '500px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>{editingWidget.icon}</span> Configure {editingWidget.name} Settings
              </h3>
              <button
                onClick={() => setEditingWidget(null)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '16px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {editingWidget.settingsSchema &&
                Object.entries(editingWidget.settingsSchema).map(([fieldKey, schema]) => {
                  const currentVal = widgetSettingsDraft[fieldKey] ?? schema.default;

                  return (
                    <div key={fieldKey} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '13px', fontWeight: 600, color: '#f8fafc' }}>
                        {schema.label}
                      </label>

                      {schema.type === 'number' && (
                        <input
                          type="number"
                          value={currentVal}
                          onInput={(e) =>
                            setWidgetSettingsDraft({
                              ...widgetSettingsDraft,
                              [fieldKey]: Number((e.target as HTMLInputElement).value),
                            })
                          }
                          style={{
                            background: '#0f172a',
                            border: '1px solid #475569',
                            borderRadius: '6px',
                            padding: '8px 12px',
                            color: '#fff',
                            fontSize: '13px',
                          }}
                        />
                      )}

                      {schema.type === 'string' && (
                        <input
                          type="text"
                          value={currentVal}
                          onInput={(e) =>
                            setWidgetSettingsDraft({
                              ...widgetSettingsDraft,
                              [fieldKey]: (e.target as HTMLInputElement).value,
                            })
                          }
                          style={{
                            background: '#0f172a',
                            border: '1px solid #475569',
                            borderRadius: '6px',
                            padding: '8px 12px',
                            color: '#fff',
                            fontSize: '13px',
                          }}
                        />
                      )}

                      {schema.type === 'list' && (
                        <textarea
                          rows={3}
                          value={Array.isArray(currentVal) ? currentVal.join('\n') : String(currentVal)}
                          onInput={(e) => {
                            const lines = (e.target as HTMLTextAreaElement).value
                              .split('\n')
                              .map((s) => s.trim())
                              .filter(Boolean);
                            setWidgetSettingsDraft({
                              ...widgetSettingsDraft,
                              [fieldKey]: lines,
                            });
                          }}
                          placeholder="One item per line"
                          style={{
                            background: '#0f172a',
                            border: '1px solid #475569',
                            borderRadius: '6px',
                            padding: '8px 12px',
                            color: '#fff',
                            fontSize: '13px',
                            resize: 'vertical',
                          }}
                        />
                      )}
                    </div>
                  );
                })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '20px' }}>
              <button
                onClick={() => setEditingWidget(null)}
                style={{
                  background: 'transparent',
                  color: '#94a3b8',
                  border: '1px solid #475569',
                  borderRadius: '6px',
                  padding: '8px 16px',
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleSaveSettings}
                style={{
                  background: settings.accent || '#3b82f6',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '8px 18px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Layout Modal */}
      {importModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px',
          }}
          onClick={() => {
            setImportModalOpen(false);
            setImportFeedback(null);
          }}
        >
          <div
            style={{
              background: '#1e293b',
              border: '1px solid #475569',
              borderRadius: '10px',
              maxWidth: '540px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '16px' }}>Import SlimBar Layout</h3>
              <button
                onClick={() => {
                  setImportModalOpen(false);
                  setImportFeedback(null);
                }}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '16px', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <p style={{ color: '#94a3b8', fontSize: '12px', margin: '0 0 12px 0' }}>
              Upload a <code>.json</code> layout file or paste the exported layout JSON below. Max file size: <strong>100KB</strong>.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* File Upload Button */}
              <div>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  style={{ fontSize: '12px', color: '#94a3b8' }}
                />
              </div>

              {/* Textarea for JSON paste */}
              <textarea
                rows={8}
                placeholder="Paste layout JSON here..."
                value={importInputText}
                onInput={(e) => setImportInputText((e.target as HTMLTextAreaElement).value)}
                style={{
                  background: '#0f172a',
                  border: '1px solid #475569',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  color: '#fff',
                  fontFamily: 'monospace',
                  fontSize: '11px',
                  resize: 'vertical',
                }}
              />

              {importFeedback && (
                <div
                  style={{
                    fontSize: '12px',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    background: importFeedback.type === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    color: importFeedback.type === 'success' ? '#10b981' : '#ef4444',
                    border: importFeedback.type === 'success' ? '1px solid #10b981' : '1px solid #ef4444',
                  }}
                >
                  {importFeedback.msg}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                <button
                  onClick={() => {
                    setImportModalOpen(false);
                    setImportFeedback(null);
                  }}
                  style={{
                    background: 'transparent',
                    color: '#94a3b8',
                    border: '1px solid #475569',
                    borderRadius: '6px',
                    padding: '8px 16px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  disabled={!importInputText.trim()}
                  onClick={() => handleImportSubmit(importInputText)}
                  style={{
                    background: settings.accent || '#3b82f6',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '8px 18px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: !importInputText.trim() ? 'not-allowed' : 'pointer',
                    opacity: !importInputText.trim() ? 0.6 : 1,
                  }}
                >
                  Validate & Apply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Cloud Sync */}
      {activeTab === 'sync' && (
        <div style={{ background: '#1e293b', padding: '24px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div>
            <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
              🔒 End-to-End Encrypted Sync
            </h3>
            <p style={{ color: '#94a3b8', fontSize: '13px', margin: 0, lineHeight: 1.5 }}>
              Seamlessly sync widget layouts, preferences, and custom counters across your devices.
              All data is encrypted with <strong>AES-GCM-256</strong> using your secret passphrase before leaving your browser.
              The SlimBar cloud server only stores zero-knowledge ciphertext and can never inspect your content.
            </p>
          </div>

          {!proActive ? (
            <ProGate feature="cloud_sync" />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Security Warning Alert */}
              <div style={{ background: 'rgba(234, 179, 8, 0.1)', border: '1px solid rgba(234, 179, 8, 0.3)', padding: '14px 16px', borderRadius: '6px', fontSize: '12px', color: '#facc15', lineHeight: 1.6 }}>
                ⚠️ <strong>Important Security Notice:</strong> Your sync passphrase is never sent to any server. If you forget or lose your passphrase, your synced cloud data is mathematically unrecoverable. Keep it safe!
              </div>

              {/* Passphrase Input */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '13px', fontWeight: 600, color: '#e2e8f0' }}>
                  Sync Passphrase
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="password"
                    placeholder="Enter your secret encryption passphrase..."
                    value={syncPassphraseInput}
                    onInput={(e) => setSyncPassphraseInput((e.target as HTMLInputElement).value)}
                    style={{
                      flex: 1,
                      padding: '10px 12px',
                      borderRadius: '6px',
                      border: '1px solid #475569',
                      background: '#0f172a',
                      color: '#fff',
                      fontSize: '13px',
                    }}
                  />
                  <button
                    onClick={handleSavePassphrase}
                    style={{
                      padding: '10px 18px',
                      borderRadius: '6px',
                      background: settings.accent || '#3b82f6',
                      color: '#fff',
                      border: 'none',
                      fontWeight: 600,
                      cursor: 'pointer',
                      fontSize: '13px',
                    }}
                  >
                    Save Passphrase
                  </button>
                </div>
              </div>

              {/* Sync Status Card */}
              <div style={{ background: '#0f172a', padding: '16px', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Sync Status
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {syncMeta?.lastSyncStatus === 'syncing' || isSyncing ? (
                      <span style={{ color: '#38bdf8' }}>🔄 Syncing with cloud...</span>
                    ) : syncMeta?.lastSyncStatus === 'error' ? (
                      <span style={{ color: '#ef4444' }}>⚠️ Sync Error: {syncMeta.lastSyncError}</span>
                    ) : syncMeta?.lastSyncedAt ? (
                      <span style={{ color: '#10b981' }}>✓ Synced {formatRelativeTime(syncMeta.lastSyncedAt)}</span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>Never synced</span>
                    )}
                  </div>
                  {syncMeta?.remoteVersion ? (
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
                      Cloud Snapshot Version: {syncMeta.remoteVersion}
                    </div>
                  ) : null}
                </div>

                <button
                  onClick={handleSyncNow}
                  disabled={isSyncing || !syncPassphrase}
                  style={{
                    padding: '8px 18px',
                    borderRadius: '6px',
                    background: syncPassphrase ? '#334155' : '#1e293b',
                    color: syncPassphrase ? '#fff' : '#64748b',
                    border: '1px solid #475569',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: syncPassphrase ? 'pointer' : 'not-allowed',
                  }}
                >
                  {isSyncing ? 'Syncing...' : 'Sync Now'}
                </button>
              </div>

              {syncStatusMsg && (
                <div style={{ fontSize: '12px', color: syncStatusMsg.startsWith('✅') ? '#10b981' : syncStatusMsg.startsWith('🔄') ? '#38bdf8' : '#f59e0b' }}>
                  {syncStatusMsg}
                </div>
              )}

              {/* What is synced vs what is not */}
              <div style={{ borderTop: '1px solid #334155', paddingTop: '14px', fontSize: '12px', color: '#94a3b8', lineHeight: 1.6 }}>
                <strong style={{ color: '#cbd5e1' }}>What is synced:</strong> Widget positions, active profiles, widget settings, counters, and bar preferences.<br />
                <strong style={{ color: '#cbd5e1' }}>Strictly local (never synced):</strong> Current tab media, page history, notes, tasks, and Google Calendar OAuth tokens stay private on this machine.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: License */}
      {activeTab === 'license' && (
        <div style={{ background: '#1e293b', padding: '24px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: 600 }}>SlimBar Pro License</h3>
              <p style={{ color: '#94a3b8', fontSize: '13px', margin: 0 }}>
                Manage your Pro license, devices, and activation status.
              </p>
            </div>
            <div>
              {proActive ? (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    borderRadius: '20px',
                    background: 'rgba(16, 185, 129, 0.2)',
                    color: '#34d399',
                    fontSize: '13px',
                    fontWeight: 600,
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                  }}
                >
                  Active Pro ⚡
                </span>
              ) : (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    borderRadius: '20px',
                    background: 'rgba(148, 163, 184, 0.15)',
                    color: '#94a3b8',
                    fontSize: '13px',
                    fontWeight: 500,
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                  }}
                >
                  Free Edition
                </span>
              )}
            </div>
          </div>

          {/* Activation Form */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <input
              type="text"
              placeholder="SLIM-XXXX-XXXX-XXXX-XXXX"
              value={licenseInput}
              onInput={(e) => setLicenseInput((e.target as HTMLInputElement).value)}
              style={{
                flex: 1,
                padding: '12px 14px',
                borderRadius: '6px',
                border: '1px solid #475569',
                background: '#0f172a',
                color: '#fff',
                fontFamily: 'monospace',
                fontSize: '14px',
                letterSpacing: '1px',
              }}
            />
            <button
              onClick={handleActivateLicense}
              style={{
                padding: '12px 20px',
                borderRadius: '6px',
                background: settings.accent || '#3b82f6',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Activate Key
            </button>
          </div>

          {licenseStatusMsg && (
            <div
              style={{
                fontSize: '13px',
                padding: '10px 14px',
                borderRadius: '6px',
                background: licenseStatusMsg.startsWith('✅') ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                color: licenseStatusMsg.startsWith('✅') ? '#34d399' : '#f87171',
                border: `1px solid ${licenseStatusMsg.startsWith('✅') ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              }}
            >
              {licenseStatusMsg}
            </div>
          )}

          {/* Active License Info & Deactivate */}
          {proActive && (
            <div
              style={{
                borderTop: '1px solid #334155',
                paddingTop: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px' }}>
                <div style={{ background: '#0f172a', padding: '12px', borderRadius: '6px' }}>
                  <div style={{ color: '#94a3b8', fontSize: '11px', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Plan Type
                  </div>
                  <strong style={{ color: '#fff', textTransform: 'capitalize' }}>
                    {license?.plan || 'Pro'}
                  </strong>
                </div>
                <div style={{ background: '#0f172a', padding: '12px', borderRadius: '6px' }}>
                  <div style={{ color: '#94a3b8', fontSize: '11px', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Access Expiry
                  </div>
                  <strong style={{ color: '#fff' }}>
                    {license?.plan === 'lifetime'
                      ? 'Never (Lifetime Access)'
                      : tokenExp
                      ? new Date(tokenExp).toLocaleDateString()
                      : 'Active'}
                  </strong>
                </div>
              </div>

              {/* Manage Devices Info */}
              <div style={{ background: '#0f172a', padding: '14px', borderRadius: '6px', fontSize: '12px', color: '#94a3b8', lineHeight: 1.6 }}>
                <strong style={{ color: '#e2e8f0', display: 'block', marginBottom: '4px' }}>Manage Devices:</strong>
                Each SlimBar Pro license allows activation on up to <strong>3 browser instances</strong> simultaneously. Deactivate this device if you need to free a slot for another browser.
                <div style={{ marginTop: '10px' }}>
                  Device ID: <code style={{ color: '#38bdf8' }}>{license?.instanceId || 'Unknown'}</code>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                <button
                  onClick={handleDeactivateLicense}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '6px',
                    background: 'transparent',
                    color: '#ef4444',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Deactivate This Device
                </button>
              </div>
            </div>
          )}

          {!proActive && (
            <div style={{ borderTop: '1px solid #334155', paddingTop: '14px', fontSize: '12px', color: '#94a3b8' }}>
              Don't have a license key yet?{' '}
              <a
                href="https://slimbar.dev/#pricing"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#38bdf8', textDecoration: 'none', fontWeight: 600 }}
              >
                Upgrade to SlimBar Pro on slimbar.dev ⚡
              </a>
            </div>
          )}
        </div>
      )}

      {/* Footer Navigation */}
      <div style={{ marginTop: '32px', paddingTop: '16px', borderTop: '1px solid #334155', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#94a3b8' }}>
        <div>SlimBar v1.0.0 • Privacy-first floating workspace</div>
        <div style={{ display: 'flex', gap: '16px' }}>
          <a
            href="https://slimbar.app/feedback"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: settings.accent || '#3b82f6', textDecoration: 'none', fontWeight: 600 }}
          >
            Send Feedback ↗
          </a>
          <a
            href="https://slimbar.app/privacy"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#94a3b8', textDecoration: 'none' }}
          >
            Privacy Policy
          </a>
        </div>
      </div>
    </div>
  );
}

const root = document.getElementById('options-root');
if (root) {
  render(<OptionsApp />, root);
}
