/**
 * Helper to manage dynamic host permissions and scripting registration
 * for users selecting "Run only on these sites" mode.
 */

export async function requestHostPermission(originPattern: string): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.permissions) {
    return false;
  }
  try {
    return await chrome.permissions.request({
      origins: [originPattern],
    });
  } catch (err) {
    console.warn('[SlimBar] Permission request error:', err);
    return false;
  }
}

export async function hasHostPermission(originPattern: string): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.permissions) {
    return false;
  }
  try {
    return await chrome.permissions.contains({
      origins: [originPattern],
    });
  } catch {
    return false;
  }
}

export async function registerDynamicAllowedSites(patterns: string[]): Promise<boolean> {
  if (typeof chrome === 'undefined' || !chrome.scripting?.registerContentScripts) {
    return false;
  }
  try {
    // Clean up any previously registered dynamic scripts
    await chrome.scripting.unregisterContentScripts({ ids: ['slimbar-user-sites'] }).catch(() => {});

    const validPatterns = patterns
      .map((p) => p.trim())
      .filter((p) => p.length > 0)
      .map((p) => {
        if (!p.startsWith('http://') && !p.startsWith('https://') && !p.startsWith('*://')) {
          return `https://*${p.startsWith('.') ? '' : '.'}${p}/*`;
        }
        return p;
      });

    if (validPatterns.length === 0) {
      return true;
    }

    await chrome.scripting.registerContentScripts([
      {
        id: 'slimbar-user-sites',
        matches: validPatterns,
        js: ['content-scripts/content.js'],
        runAt: 'document_idle',
        allFrames: false,
      },
    ]);
    return true;
  } catch (err) {
    console.warn('[SlimBar] Dynamic content script registration error:', err);
    return false;
  }
}

