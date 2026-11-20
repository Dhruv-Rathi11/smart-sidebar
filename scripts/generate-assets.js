import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from '../apps/extension/node_modules/@playwright/test/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const iconSvg = `
<svg width="512" height="512" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#090d16" />
      <stop offset="100%" stop-color="#182234" />
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="0" y2="340" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#38bdf8" />
      <stop offset="50%" stop-color="#3b82f6" />
      <stop offset="100%" stop-color="#8b5cf6" />
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="16" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>
  <!-- Background Rounded Base -->
  <rect x="16" y="16" width="480" height="480" rx="108" fill="url(#bg)" stroke="#334155" stroke-width="8" />
  
  <!-- Sleek Slim Sidebar Rail Indicator -->
  <rect x="340" y="86" width="44" height="340" rx="22" fill="url(#bar)" filter="url(#glow)" />
  <rect x="348" y="196" width="28" height="120" rx="14" fill="#ffffff" opacity="0.9" />

  <!-- Media & Focus Waveform Accent -->
  <rect x="120" y="276" width="28" height="90" rx="14" fill="#38bdf8" />
  <rect x="168" y="216" width="28" height="150" rx="14" fill="#60a5fa" />
  <rect x="216" y="146" width="28" height="220" rx="14" fill="#818cf8" />
  <rect x="264" y="236" width="28" height="130" rx="14" fill="#a78bfa" />
  
  <!-- Glowing Dot Indicator -->
  <circle cx="230" cy="116" r="14" fill="#38bdf8" filter="url(#glow)" />
</svg>
`;

async function main() {
  console.log('Generating SlimBar icons and marketing screenshots...');

  const iconDir = path.join(rootDir, 'apps', 'extension', 'public', 'icons');
  fs.mkdirSync(iconDir, { recursive: true });

  const screenshotsDir = path.join(rootDir, 'docs', 'assets', 'screenshots');
  fs.mkdirSync(screenshotsDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  // 1. Generate Icons: 16, 32, 48, 128
  const iconSizes = [16, 32, 48, 128];
  for (const size of iconSizes) {
    const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:transparent;display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;">
      <div style="width:${size}px;height:${size}px;">${iconSvg}</div>
    </body></html>`;
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(html);
    const dest = path.join(iconDir, `icon-${size}.png`);
    await page.screenshot({ path: dest, omitBackground: true });
    console.log(`Saved icon: ${dest} (${size}x${size})`);
  }

  // 2. Generate 5 Screenshots: 1280x800
  const screenshots = [
    {
      id: 'screenshot-1-music',
      title: 'Universal Media Control',
      badge: 'AUDIO & VIDEO HUB',
      desc: 'Control Spotify, YouTube, SoundCloud and video streams from any tab without switching windows.',
      sidebarContent: `
        <div style="background:#1e293b;border-radius:12px;padding:16px;border:1px solid #334155;margin-bottom:12px;">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
            <div style="width:48px;height:48px;border-radius:8px;background:linear-gradient(135deg,#ec4899,#8b5cf6);display:flex;align-items:center;justify-content:center;font-size:24px;">🎵</div>
            <div>
              <div style="font-weight:700;font-size:15px;color:#f8fafc;">Midnight City</div>
              <div style="font-size:12px;color:#94a3b8;">M83 • YouTube Music</div>
            </div>
          </div>
          <div style="background:#0f172a;height:6px;border-radius:3px;margin:12px 0;position:relative;">
            <div style="background:#3b82f6;height:6px;width:65%;border-radius:3px;"></div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px;">
            <span style="font-size:20px;cursor:pointer;">⏮️</span>
            <span style="font-size:28px;cursor:pointer;">⏸️</span>
            <span style="font-size:20px;cursor:pointer;">⏭️</span>
            <span style="font-size:16px;background:#3b82f6;color:white;padding:3px 8px;border-radius:6px;font-weight:600;">Tab 2</span>
          </div>
        </div>
      `,
    },
    {
      id: 'screenshot-2-compact',
      title: 'Ultra-Slim Floating Rail',
      badge: 'ZERO DISTRACTION',
      desc: 'Docks discreetly to the screen edge. Expand with Alt+S or hover when you need it.',
      sidebarContent: `
        <div style="background:#1e293b;border-radius:12px;padding:20px;border:1px solid #334155;text-align:center;">
          <div style="display:inline-block;padding:8px 16px;background:#0f172a;border-radius:8px;border:1px solid #334155;margin-bottom:14px;">
            <kbd style="font-weight:800;font-size:16px;color:#38bdf8;">Alt + S</kbd>
          </div>
          <div style="font-weight:600;font-size:15px;color:#f8fafc;margin-bottom:6px;">Instant Global Shortcut</div>
          <div style="font-size:12px;color:#94a3b8;line-height:1.4;">Never breaks page scrolling. Disappears completely when you want 100% focus.</div>
        </div>
      `,
    },
    {
      id: 'screenshot-3-focus',
      title: 'Pomodoro Timer & Notes',
      badge: 'STAY IN THE ZONE',
      desc: 'Built-in 25/5 focus intervals with gentle audio alerts, quick todos, and scratchpad notes.',
      sidebarContent: `
        <div style="background:#1e293b;border-radius:12px;padding:16px;border:1px solid #334155;margin-bottom:12px;text-align:center;">
          <div style="font-size:36px;font-weight:800;color:#38bdf8;font-family:monospace;">21:42</div>
          <div style="font-size:12px;color:#10b981;font-weight:600;margin-top:2px;">FOCUS SESSION (2 of 4)</div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:12px;">
            <button style="background:#3b82f6;color:white;border:none;padding:6px 16px;border-radius:6px;font-weight:600;">Pause</button>
            <button style="background:#334155;color:white;border:none;padding:6px 12px;border-radius:6px;">Reset</button>
          </div>
        </div>
        <div style="background:#1e293b;border-radius:12px;padding:14px;border:1px solid #334155;">
          <div style="font-weight:600;font-size:13px;color:#94a3b8;margin-bottom:8px;">TASKS FOR TODAY</div>
          <div style="font-size:13px;color:#f8fafc;display:flex;align-items:center;gap:8px;margin-bottom:6px;"><span style="color:#10b981;">✓</span> Review pull request #18</div>
          <div style="font-size:13px;color:#f8fafc;display:flex;align-items:center;gap:8px;margin-bottom:6px;"><span style="color:#3b82f6;">○</span> Complete quarterly demo slides</div>
        </div>
      `,
    },
    {
      id: 'screenshot-4-calendar',
      title: 'Google Calendar At A Glance',
      badge: 'READ-ONLY PRIVACY',
      desc: 'View your upcoming meetings and countdowns directly on the webpage. 100% local, no cloud storage.',
      sidebarContent: `
        <div style="background:#1e293b;border-radius:12px;padding:16px;border:1px solid #334155;margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <span style="font-weight:700;font-size:14px;color:#f8fafc;">UPCOMING TODAY</span>
            <span style="font-size:11px;background:#10b981;color:white;padding:2px 6px;border-radius:4px;">In 12m</span>
          </div>
          <div style="background:#0f172a;border-radius:8px;padding:10px;border-left:4px solid #3b82f6;margin-bottom:8px;">
            <div style="font-weight:600;font-size:13px;color:#f8fafc;">Team Sprint Review</div>
            <div style="font-size:11px;color:#94a3b8;">4:00 PM – 4:45 PM • Google Meet</div>
          </div>
          <div style="background:#0f172a;border-radius:8px;padding:10px;border-left:4px solid #8b5cf6;">
            <div style="font-weight:600;font-size:13px;color:#f8fafc;">Design System Sync</div>
            <div style="font-size:11px;color:#94a3b8;">5:30 PM – 6:00 PM</div>
          </div>
        </div>
      `,
    },
    {
      id: 'screenshot-5-privacy',
      title: 'Privacy-First Architecture',
      badge: 'CLIENT-SIDE ENCRYPTED',
      desc: 'Zero telemetry. Zero ad tracking. Client-side PBKDF2 + AES-GCM encrypted sync. Your data stays yours.',
      sidebarContent: `
        <div style="background:#1e293b;border-radius:12px;padding:18px;border:1px solid #334155;text-align:center;">
          <div style="font-size:32px;margin-bottom:8px;">🛡️</div>
          <div style="font-weight:700;font-size:15px;color:#f8fafc;margin-bottom:6px;">Zero Analytics & Telemetry</div>
          <div style="font-size:12px;color:#94a3b8;line-height:1.5;">
            SlimBar never reads page content, keystrokes, or browsing history. Local tasks and notes are encrypted with your secret passphrase.
          </div>
        </div>
      `,
    },
  ];

  await page.setViewportSize({ width: 1280, height: 800 });

  for (const item of screenshots) {
    const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
          background: #090d16;
          color: #f8fafc;
          width: 1280px;
          height: 800px;
          display: flex;
          position: relative;
          overflow: hidden;
        }
        .backdrop {
          position: absolute;
          inset: 0;
          background: radial-gradient(circle at 80% 20%, rgba(59, 130, 246, 0.15) 0%, transparent 60%),
                      radial-gradient(circle at 20% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%);
        }
        .main-content {
          flex: 1;
          padding: 80px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          z-index: 2;
          max-width: 650px;
        }
        .badge {
          display: inline-block;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.1em;
          color: #38bdf8;
          background: rgba(56, 189, 248, 0.12);
          border: 1px solid rgba(56, 189, 248, 0.3);
          padding: 6px 14px;
          border-radius: 999px;
          margin-bottom: 24px;
          align-self: flex-start;
        }
        h1 {
          font-size: 46px;
          font-weight: 800;
          line-height: 1.15;
          margin-bottom: 20px;
          background: linear-gradient(135deg, #ffffff 40%, #94a3b8 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        p {
          font-size: 20px;
          color: #94a3b8;
          line-height: 1.6;
        }
        .preview-pane {
          width: 480px;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          padding-right: 60px;
          z-index: 2;
        }
        .mock-window {
          width: 360px;
          background: #111827;
          border-radius: 16px;
          border: 1px solid #334155;
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.6);
          overflow: hidden;
        }
        .window-header {
          background: #1e293b;
          padding: 12px 16px;
          display: flex;
          align-items: center;
          gap: 8px;
          border-bottom: 1px solid #334155;
        }
        .dot { width: 10px; height: 10px; border-radius: 50%; }
        .window-body {
          padding: 20px;
        }
      </style>
    </head>
    <body>
      <div class="backdrop"></div>
      <div class="main-content">
        <div class="badge">${item.badge}</div>
        <h1>${item.title}</h1>
        <p>${item.desc}</p>
      </div>
      <div class="preview-pane">
        <div class="mock-window">
          <div class="window-header">
            <div class="dot" style="background:#ef4444;"></div>
            <div class="dot" style="background:#f59e0b;"></div>
            <div class="dot" style="background:#10b981;"></div>
            <span style="font-size:12px;font-weight:600;color:#94a3b8;margin-left:auto;">SlimBar</span>
          </div>
          <div class="window-body">
            ${item.sidebarContent}
          </div>
        </div>
      </div>
    </body>
    </html>
    `;
    await page.setContent(html);
    const dest = path.join(screenshotsDir, `${item.id}.png`);
    await page.screenshot({ path: dest });
    console.log(`Saved screenshot: ${dest} (1280x800)`);
  }

  await browser.close();
  console.log('All icons and screenshots generated successfully!');
}

main().catch((err) => {
  console.error('Asset generation failed:', err);
  process.exit(1);
});
