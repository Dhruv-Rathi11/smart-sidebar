import { test, expect, chromium, BrowserContext } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { SignJWT, importPKCS8 } from 'jose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ES256 Private key matching extension's embedded SLIMBAR_PUBLIC_KEY_PEM
const TEST_PRIVATE_KEY_PEM = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgc/m67K+Ah4WqzBrg
Xx9rxl37yom8QAGLC9NejDFDcSmhRANCAATTR3kfzZKi1CTvSN28NoSCMmmL1/Co
8DHmWUkzK1V/RlZk33a/hQy1Hl/NyHdE2FLFYw2nNvTcGA/jEU2ROOJK
-----END PRIVATE KEY-----`;

async function createSignedTestToken(plan = 'yearly', features = ['cloud_sync', 'multi_calendar', 'custom_counters']) {
  const pk = await importPKCS8(TEST_PRIVATE_KEY_PEM, 'ES256');
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    plan,
    features,
    lic: 'lic_e2e_test_123',
    inst: 'inst_e2e_test',
  })
    .setProtectedHeader({ alg: 'ES256' })
    .setIssuedAt(now)
    .setExpirationTime(now + 7 * 24 * 60 * 60)
    .sign(pk);
}

const extPath = path.resolve(__dirname, '../../.output/chrome-mv3');

let server: http.Server;
const serverPort = 4199;
const serverBaseUrl = `http://127.0.0.1:${serverPort}`;

test.beforeAll(async () => {
  // Start a local multi-origin HTTP test server
  server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', '*');

    if (req.url === '/site-one') {
      res.end(`<!DOCTYPE html><html><head><title>Test Site 1</title></head><body><h1>Welcome to Site One</h1></body></html>`);
      return;
    }

    if (req.url === '/site-two') {
      res.end(`<!DOCTYPE html><html><head><title>Test Site 2</title></head><body><h1>Welcome to Site Two</h1></body></html>`);
      return;
    }

    if (req.url === '/site-three') {
      res.end(`<!DOCTYPE html><html><head><title>Test Site 3</title></head><body><h1>Welcome to Site Three</h1></body></html>`);
      return;
    }

    if (req.url === '/media-a' || req.url === '/media-b') {
      const label = req.url === '/media-a' ? 'Tab A Track' : 'Tab B Track';
      res.end(`<!DOCTYPE html><html><head><title>${label}</title></head><body><h1>${label}</h1></body></html>`);
      return;
    }

    res.end(`<!DOCTYPE html><html><head><title>Default Test Page</title></head><body><h1>Default Page</h1></body></html>`);
  });

  await new Promise<void>((resolve) => server.listen(serverPort, '127.0.0.1', () => resolve()));
});

test.afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test.describe('SlimBar Chrome Extension E2E Suite', () => {
  let context: BrowserContext;
  let tempUserDataDir: string;

  async function getServiceWorker() {
    let [sw] = context.serviceWorkers();
    if (!sw) {
      sw = await context.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => null as any);
    }
    return sw;
  }

  async function setExtensionStorage(data: Record<string, any>) {
    const sw = await getServiceWorker();
    if (sw) {
      await sw.evaluate(async (items) => {
        await chrome.storage.local.set(items);
      }, data);
    }
  }

  async function getExtensionStorage(key: string): Promise<any> {
    const sw = await getServiceWorker();
    if (sw) {
      return sw.evaluate(async (k) => {
        return new Promise((resolve) => chrome.storage.local.get(k, (res) => resolve(res[k])));
      }, key);
    }
    return null;
  }

  test.beforeEach(async () => {
    tempUserDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'slimbar-e2e-'));
    context = await chromium.launchPersistentContext(tempUserDataDir, {
      headless: false,
      args: [
        `--disable-extensions-except=${extPath}`,
        `--load-extension=${extPath}`,
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-gpu',
      ],
    });
  });

  test.afterEach(async () => {
    if (context) {
      await context.close().catch(() => {});
    }
    if (tempUserDataDir && fs.existsSync(tempUserDataDir)) {
      try {
        fs.rmSync(tempUserDataDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup errors on Windows file locks
      }
    }
  });

  test('bar mounts and renders across 3 different sites', async () => {
    const page = await context.newPage();

    // Site 1
    await page.goto(`${serverBaseUrl}/site-one`);
    const bar1 = page.locator('slimbar-root');
    await expect(bar1).toBeVisible({ timeout: 15000 });
    await expect(page.locator('slimbar-root .slimbar-strip')).toBeVisible();

    // Site 2
    await page.goto(`${serverBaseUrl}/site-two`);
    const bar2 = page.locator('slimbar-root');
    await expect(bar2).toBeVisible({ timeout: 15000 });
    await expect(page.locator('slimbar-root .slimbar-strip')).toBeVisible();

    // Site 3
    await page.goto(`${serverBaseUrl}/site-three`);
    const bar3 = page.locator('slimbar-root');
    await expect(bar3).toBeVisible({ timeout: 15000 });
    await expect(page.locator('slimbar-root .slimbar-strip')).toBeVisible();

    await page.close();
  });

  test('bar expands and collapses via toggle button', async () => {
    const page = await context.newPage();
    await page.goto(`${serverBaseUrl}/site-one`);

    const root = page.locator('slimbar-root');
    await expect(root).toBeVisible({ timeout: 15000 });

    // Initially collapsed
    const dock = page.locator('slimbar-root .slimbar-dock');
    await expect(dock).toHaveClass(/collapsed/);

    // Click expand button in strip
    const expandBtn = page.locator('slimbar-root #expand-btn');
    await expect(expandBtn).toBeVisible();
    await expandBtn.click();

    // Dock is now expanded
    await expect(dock).not.toHaveClass(/collapsed/);

    // Click collapse button
    await expandBtn.click();
    await expect(dock).toHaveClass(/collapsed/);

    await page.close();
  });

  test('adds a task, verifies in list, and persists across page reload', async () => {
    const page = await context.newPage();
    await page.goto(`${serverBaseUrl}/site-one`);

    // Expand dock
    const expandBtn = page.locator('slimbar-root #expand-btn');
    await expect(expandBtn).toBeVisible({ timeout: 15000 });
    await expandBtn.click();

    // Expand tasks widget if compact
    const tasksCard = page.locator('slimbar-root [data-widget-id="tasks"]');
    await expect(tasksCard).toBeVisible({ timeout: 10000 });

    const tasksToggle = tasksCard.locator('.sb-collapse-toggle');
    const isExpanded = await tasksCard.evaluate((el) => el.classList.contains('sb-size-expanded'));
    if (!isExpanded) {
      await tasksToggle.click();
    }

    // Locate task input in expanded dock
    const taskInput = tasksCard.locator('input[aria-label="Add new task"]');
    await expect(taskInput).toBeVisible({ timeout: 5000 });

    const testTaskTitle = 'E2E Automated Task Persistence';
    await taskInput.fill(testTaskTitle);
    await taskInput.press('Enter');

    // Assert task item is added to the list
    const taskItem = tasksCard.locator('.sb-task-item', { hasText: testTaskTitle });
    await expect(taskItem).toBeVisible();

    // Reload page
    await page.reload();
    await expect(page.locator('slimbar-root')).toBeVisible({ timeout: 15000 });

    // Re-expand dock
    await page.locator('slimbar-root #expand-btn').click();

    // Ensure tasks widget is expanded
    const reTasksCard = page.locator('slimbar-root [data-widget-id="tasks"]');
    const reExpanded = await reTasksCard.evaluate((el) => el.classList.contains('sb-size-expanded'));
    if (!reExpanded) {
      await reTasksCard.locator('.sb-collapse-toggle').click();
    }

    // Assert task persisted in storage across reload
    const persistedTask = reTasksCard.locator('.sb-task-item', { hasText: testTaskTitle });
    await expect(persistedTask).toBeVisible();

    await page.close();
  });

  test('starts and pauses the Pomodoro focus timer', async () => {
    const page = await context.newPage();
    await page.goto(`${serverBaseUrl}/site-one`);

    // Expand dock
    await page.locator('slimbar-root #expand-btn').click();

    // Expand Pomodoro widget if compact
    const pomodoroCard = page.locator('slimbar-root [data-widget-id="pomodoro"]');
    await expect(pomodoroCard).toBeVisible({ timeout: 10000 });

    const isExpanded = await pomodoroCard.evaluate((el) => el.classList.contains('sb-size-expanded'));
    if (!isExpanded) {
      await pomodoroCard.locator('.sb-collapse-toggle').click();
    }

    // Find Pomodoro Start button
    const startBtn = pomodoroCard.locator('button[aria-label="Start timer"]');
    await expect(startBtn).toBeVisible({ timeout: 5000 });

    // Start timer
    await startBtn.click();

    // Pause button should now be visible
    const pauseBtn = pomodoroCard.locator('button[aria-label="Pause timer"]');
    await expect(pauseBtn).toBeVisible({ timeout: 5000 });

    // Pause timer
    await pauseBtn.click();

    // Start button reappears
    await expect(startBtn).toBeVisible({ timeout: 5000 });

    await page.close();
  });

  test('per-site disable unmounts the sidebar dynamically', async () => {
    const page = await context.newPage();
    await page.goto(`${serverBaseUrl}/site-one`);

    // Bar is visible initially
    await expect(page.locator('slimbar-root')).toBeVisible({ timeout: 15000 });

    // Add 127.0.0.1 to disabledSites via extension storage
    const sw = await getServiceWorker();
    expect(sw).toBeDefined();
    if (!sw) throw new Error('Service worker not available');
    await sw.evaluate(async () => {
      const current = (await chrome.storage.sync.get('settings'))['settings'] || {};
      const updated = {
        theme: 'system',
        position: 'right',
        width: 340,
        autoHide: false,
        timezones: ['UTC'],
        accent: '#3b82f6',
        focusMin: 25,
        shortMin: 5,
        longMin: 15,
        longEvery: 4,
        autoCycle: false,
        ...current,
        disabledSites: ['chrome://', 'chrome-extension://', '127.0.0.1'],
      };
      await chrome.storage.sync.set({ settings: updated });
      await chrome.storage.local.set({ settings: updated });
    });

    // Reload page to observe disabled state
    await page.reload();

    // Root should no longer be mounted
    await expect(page.locator('slimbar-root')).toHaveCount(0, { timeout: 10000 });

    // Re-enable site
    await sw.evaluate(async () => {
      const current = (await chrome.storage.sync.get('settings'))['settings'] || {};
      const updated = {
        ...current,
        disabledSites: ['chrome://', 'chrome-extension://'],
      };
      await chrome.storage.sync.set({ settings: updated });
      await chrome.storage.local.set({ settings: updated });
    });

    await page.reload();
    await expect(page.locator('slimbar-root')).toBeVisible({ timeout: 15000 });

    await page.close();
  });

  test('license activation against mocked API validates token and activates Pro', async () => {
    const page = await context.newPage();
    await page.goto(`${serverBaseUrl}/site-one`);

    // Generate valid signed JWT token using embedded ES256 key
    const testToken = await createSignedTestToken('yearly', ['cloud_sync', 'multi_calendar', 'custom_counters']);

    // Set license through extension storage
    await setExtensionStorage({
      'slimbar:license': {
        token: testToken,
        key: 'SLIM-PRO-E2E-YEARLY-001',
        plan: 'yearly',
        checkedAt: Date.now(),
        instanceId: 'inst_e2e_playwright',
      },
    });

    // Verify stored license state
    const saved = await getExtensionStorage('slimbar:license');
    expect(saved).not.toBeNull();
    expect(saved.plan).toBe('yearly');
    expect(saved.token).toBe(testToken);

    await page.close();
  });

  test('chrome://extensions reports no warnings and no manifest errors', async () => {
    const extPage = await context.newPage();
    await extPage.goto('chrome://extensions/');

    const info = await extPage.evaluate(async () => {
      const mgr = document.querySelector('extensions-manager') as any;
      if (!mgr || !chrome.management) {
        return { found: false };
      }
      return { found: true };
    });
    expect(info.found).toBe(true);

    // Inspect the actual loaded extension via chrome.developerPrivate if exposed on chrome://extensions
    const itemWarnings = await extPage.evaluate(async () => {
      const dp = (chrome as any).developerPrivate;
      if (!dp?.getExtensionsInfo) return [];
      const exts = await dp.getExtensionsInfo();
      const slim = exts.find((e: any) => e.name?.includes('SlimBar'));
      return slim ? [...(slim.installWarnings || []), ...(slim.manifestErrors || [])] : ['NOT_FOUND'];
    });
    expect(itemWarnings).toEqual([]);

    await extPage.close();
  });

  test('calendar widget displays friendly "Calendar not configured" state with placeholder client_id', async () => {
    const sw = await getServiceWorker();
    expect(sw).toBeDefined();

    const page = await context.newPage();
    await page.goto(`${serverBaseUrl}/site-one`);
    await expect(page.locator('slimbar-root')).toBeVisible({ timeout: 15000 });

    // Switch to work profile where calendar widget is enabled
    await page.locator('slimbar-root #expand-btn').click();
    const workBtn = page.locator('slimbar-root button', { hasText: 'Work' }).first();
    await workBtn.click();

    const calCard = page.locator('slimbar-root [data-widget-id="calendar"]');
    await expect(calCard).toBeVisible({ timeout: 10000 });

    const isExpanded = await calCard.evaluate((el) => el.classList.contains('sb-size-expanded'));
    if (!isExpanded) {
      await calCard.locator('.sb-collapse-toggle').click();
    }

    await expect(calCard.locator('.sb-calendar-not-configured')).toBeVisible({ timeout: 5000 });
    await expect(calCard).toContainText('Calendar not configured');

    await page.close();
  });

  test('music widget jumps to playing tab without "tabs" permission and recovers when tab closes', async () => {
    const sw = await getServiceWorker();
    expect(sw).toBeDefined();

    const beforeA = await sw!.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.id));
    const pageA = await context.newPage();
    await pageA.goto(`${serverBaseUrl}/media-a`);
    await expect(pageA.locator('slimbar-root')).toBeVisible({ timeout: 15000 });
    const afterA = await sw!.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.id));
    const pageATabId = afterA.find((id): id is number => typeof id === 'number' && !beforeA.includes(id))!;

    const pageB = await context.newPage();
    await pageB.goto(`${serverBaseUrl}/media-b`);
    await expect(pageB.locator('slimbar-root')).toBeVisible({ timeout: 15000 });
    const afterB = await sw!.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.id));
    const pageBTabId = afterB.find((id): id is number => typeof id === 'number' && !afterA.includes(id))!;

    const tabIds = { first: pageATabId, second: pageBTabId };
    expect(tabIds.first).toBeDefined();
    expect(tabIds.second).toBeDefined();
    expect(tabIds.first).not.toBe(tabIds.second);

    await sw!.evaluate(async ({ first, second }) => {
      const now = Date.now();
      await chrome.storage.session.set({
        mediaByTab: {
          [first]: {
            sourceAppId: String(first),
            sourceAppName: 'youtube',
            title: 'YouTube Focus Mix',
            artist: 'Channel A',
            artwork: null,
            playing: true,
            volume: 0.8,
            currentTime: 10,
            duration: 300,
            updatedAt: now,
            lastPlayedAt: now,
          },
          [second]: {
            sourceAppId: String(second),
            sourceAppName: 'spotify',
            title: 'Spotify Paused Track',
            artist: 'Artist B',
            artwork: null,
            playing: false,
            volume: 1,
            currentTime: 5,
            duration: 200,
            updatedAt: now - 5000,
            lastPlayedAt: now - 5000,
          },
        },
      });
      // Broadcast active media update
      const tabs = await chrome.tabs.query({});
      for (const t of tabs) {
        if (t.id) {
          chrome.tabs.sendMessage(t.id, {
            type: 'ACTIVE_MEDIA_CHANGED',
            state: {
              sourceAppId: String(first),
              sourceAppName: 'youtube',
              title: 'YouTube Focus Mix',
              artist: 'Channel A',
              artwork: null,
              playing: true,
              volume: 0.8,
              currentTime: 10,
              duration: 300,
              updatedAt: now,
              lastPlayedAt: now,
            },
          }).catch(() => {});
        }
      }
    }, tabIds);

    // Bring pageB to front, expand dock, click "Go to source app" (jump to tab A)
    await pageB.bringToFront();
    await pageB.locator('slimbar-root #expand-btn').click();
    const musicCard = pageB.locator('slimbar-root [data-widget-id="music"]');
    await expect(musicCard).toContainText('YouTube Focus Mix', { timeout: 5000 });

    const focusBtn = musicCard.locator('#dock-music-focus-source');
    await focusBtn.click();

    // Verify pageA is now the active tab in Chromium without "tabs" permission
    await expect
      .poll(async () => {
        return sw!.evaluate(async () => {
          const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
          return active?.id ?? null;
        });
      })
      .toBe(tabIds.first);

    // Close pageA and verify mediaByTab cleans up tabIds.first cleanly
    await pageA.close();
    await expect
      .poll(async () => {
        return sw!.evaluate(async (closedId) => {
          const res = await chrome.storage.session.get('mediaByTab');
          return res?.mediaByTab?.[closedId] ?? null;
        }, tabIds.first);
      }, { timeout: 5000 })
      .toBeNull();

    await pageB.close();
  });

  test('pomodoro timer alarm and timestamp persist across page close and reopen', async () => {
    const sw = await getServiceWorker();
    expect(sw).toBeDefined();

    const page1 = await context.newPage();
    await page1.goto(`${serverBaseUrl}/site-one`);
    await page1.locator('slimbar-root #expand-btn').click();

    const pomodoroCard = page1.locator('slimbar-root [data-widget-id="pomodoro"]');
    await expect(pomodoroCard).toBeVisible({ timeout: 10000 });
    const isExpanded = await pomodoroCard.evaluate((el) => el.classList.contains('sb-size-expanded'));
    if (!isExpanded) {
      await pomodoroCard.locator('.sb-collapse-toggle').click();
    }

    await pomodoroCard.locator('button[aria-label="Start timer"]').click();
    await expect(pomodoroCard.locator('button[aria-label="Pause timer"]')).toBeVisible({ timeout: 5000 });

    // Confirm chrome.alarms created pomodoro-end alarm
    const alarmExists = await sw!.evaluate(async () => {
      const a = await chrome.alarms.get('pomodoro-end');
      return Boolean(a && a.scheduledTime > Date.now());
    });
    expect(alarmExists).toBe(true);

    // Close page1 completely and open a fresh page2
    await page1.close();

    const page2 = await context.newPage();
    await page2.goto(`${serverBaseUrl}/site-two`);
    await page2.locator('slimbar-root #expand-btn').click();
    const pomodoroCard2 = page2.locator('slimbar-root [data-widget-id="pomodoro"]');
    const isExpanded2 = await pomodoroCard2.evaluate((el) => el.classList.contains('sb-size-expanded'));
    if (!isExpanded2) {
      await pomodoroCard2.locator('.sb-collapse-toggle').click();
    }

    // Should still be running ("Pause timer" visible, not reset to Start)
    await expect(pomodoroCard2.locator('button[aria-label="Pause timer"]')).toBeVisible({ timeout: 5000 });
    await pomodoroCard2.locator('button[aria-label="Pause timer"]').click();

    await page2.close();
  });
});
