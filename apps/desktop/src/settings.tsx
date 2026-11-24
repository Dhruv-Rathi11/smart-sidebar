import { render } from 'preact';
import { useMemo } from 'preact/hooks';
import { PlatformProvider } from '@slimbar/ui';
import { createDesktopPorts } from './platform';

function SettingsApp() {
  const ports = useMemo(() => createDesktopPorts(), []);

  return (
    <PlatformProvider platform={ports}>
      <div style={{ padding: '24px', maxWidth: '600px', margin: '0 auto' }}>
        <h1 style={{ fontSize: '20px', fontWeight: 600, marginBottom: '8px' }}>
          SlimBar Settings
        </h1>
        <p style={{ color: '#94a3b8', fontSize: '14px', marginBottom: '24px' }}>
          Configure hot-edge triggers, appearance, and widget preferences.
        </p>

        <section
          style={{
            background: 'rgba(255, 255, 255, 0.05)',
            padding: '16px',
            borderRadius: '8px',
            marginBottom: '16px',
          }}
        >
          <h2 style={{ fontSize: '16px', fontWeight: 500, marginBottom: '8px' }}>
            Hot-Edge Activation
          </h2>
          <div style={{ fontSize: '13px', color: '#cbd5e1', lineHeight: '1.6' }}>
            <div>Position: <strong>Top Edge (Centered)</strong></div>
            <div>Trigger Width: <strong>400 px</strong></div>
            <div>Dwell Time: <strong>200 ms</strong></div>
            <div>Hide Delay: <strong>400 ms</strong></div>
            <div>Global Shortcut: <strong>Alt + S</strong></div>
          </div>
        </section>
      </div>
    </PlatformProvider>
  );
}

const root = document.getElementById('settings-root');
if (root) {
  render(<SettingsApp />, root);
}
