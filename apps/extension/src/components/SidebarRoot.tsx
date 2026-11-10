import { useEffect, useRef, useState } from 'preact/hooks';
import {
  DEFAULT_LAYOUT,
  DEFAULT_SETTINGS,
  LayoutSync,
  SettingsSync,
  WidgetId,
} from '@slimbar/shared';
import { getLayout, getSettings, setLayout } from '../lib/storage';
import { WIDGET_REGISTRY } from '../registry/registry';
import { WidgetErrorBoundary } from '../registry/ErrorBoundary';

export function SidebarRoot() {
  const [isExpanded, setIsExpanded] = useState(false);
  const [settings, setSettingsState] = useState<SettingsSync>(DEFAULT_SETTINGS);
  const [layout, setLayoutState] = useState<LayoutSync>(DEFAULT_LAYOUT);
  const [currentTimeStr, setCurrentTimeStr] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getSettings().then(setSettingsState);
    getLayout().then(setLayoutState);

    // Update time for collapsed strip
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeStr(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 10000);

    // Keyboard shortcut / background message
    const listener = (msg: any) => {
      if (msg.type === 'TOGGLE_SIDEBAR_VISIBILITY') {
        setIsExpanded((prev) => !prev);
      }
    };
    chrome.runtime.onMessage.addListener(listener);

    // Click outside to collapse
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !e.composedPath().includes(containerRef.current)) {
        setIsExpanded(false);
      }
    };
    document.addEventListener('click', handleOutsideClick);

    return () => {
      clearInterval(timer);
      chrome.runtime.onMessage.removeListener(listener);
      document.removeEventListener('click', handleOutsideClick);
    };
  }, []);

  const handleSwitchProfile = async (profileName: string) => {
    if (!layout.profiles[profileName]) return;
    const updated: LayoutSync = { ...layout, profile: profileName };
    setLayoutState(updated);
    await setLayout(updated);
  };

  const handleOpenOptions = () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL('options.html'));
    }
  };

  const currentProfile = layout.profiles[layout.profile] || layout.profiles.study;
  const activeWidgetIds = (currentProfile?.order || []).filter(
    (id: string) => currentProfile?.enabled[id] !== false && WIDGET_REGISTRY[id as WidgetId]
  ) as WidgetId[];

  return (
    <div
      ref={containerRef}
      class={`sb-container ${isExpanded ? 'expanded' : ''}`}
      data-position={settings.position}
      data-theme={settings.theme}
    >
      {/* Collapsed Trigger Pill */}
      <div
        class="sb-trigger-pill"
        onClick={() => setIsExpanded(!isExpanded)}
        title="SlimBar (Alt+S)"
        role="button"
        tabIndex={0}
        aria-label="Toggle SlimBar"
      >
        <div class="sb-pill-indicator active" />
        <div class="sb-pill-time">{currentTimeStr}</div>
        <div style={{ fontSize: '13px', opacity: 0.7 }}>⚡</div>
      </div>

      {/* Expanded Dock Panel */}
      <div class="sb-panel" role="region" aria-label="SlimBar Widgets Dock">
        {/* Header */}
        <div class="sb-header">
          <div class="sb-header-brand">
            <span style={{ fontSize: '15px' }}>⚡</span>
            <span>SlimBar</span>
          </div>

          <div class="sb-header-actions">
            <button
              onClick={handleOpenOptions}
              class="sb-btn-icon"
              title="Open Settings & Widget Gallery"
              aria-label="Settings"
            >
              ⚙️
            </button>
            <button
              onClick={() => setIsExpanded(false)}
              class="sb-btn-icon"
              title="Collapse (Alt+S)"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Profile Switcher Tabs */}
        <div class="sb-profile-tabs">
          {Object.keys(layout.profiles).map((name) => (
            <button
              key={name}
              onClick={() => handleSwitchProfile(name)}
              class={`sb-tab-btn ${layout.profile === name ? 'active' : ''}`}
            >
              {name}
            </button>
          ))}
        </div>

        {/* Active Widgets Scroll List */}
        <div class="sb-widget-list">
          {activeWidgetIds.map((widgetId) => {
            const entry = WIDGET_REGISTRY[widgetId];
            const size = currentProfile?.sizes[widgetId] || 'compact';
            const Component = entry.component;

            return (
              <WidgetErrorBoundary key={widgetId} widgetName={entry.name}>
                <Component size={size} />
              </WidgetErrorBoundary>
            );
          })}
        </div>
      </div>
    </div>
  );
}

