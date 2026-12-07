/**
 * Single clearly marked configuration for SlimBar's Chrome Extension Google OAuth 2.0 Client ID.
 *
 * To configure Google Calendar for your build:
 *   1. Follow SETUP.md to create a "Chrome Extension" OAuth Client ID in Google Cloud Console.
 *   2. Either set the `GOOGLE_CLIENT_ID` environment variable at build time, OR replace
 *      `PLACEHOLDER_GOOGLE_CLIENT_ID` below with your client ID.
 */
export const PLACEHOLDER_GOOGLE_CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com';

const PLACEHOLDER_PREFIXES = [
  'YOUR_GOOGLE_CLIENT_ID',
  '738291049281-slimbarcalendar',
  'placeholder-',
];

/**
 * Returns true if the given client_id looks like a real Google OAuth client ID
 * and not one of the placeholder defaults.
 */
export function isGoogleClientIdConfigured(clientId: unknown): boolean {
  if (typeof clientId !== 'string') return false;
  const trimmed = clientId.trim();
  if (!trimmed) return false;
  if (!trimmed.endsWith('.apps.googleusercontent.com')) return false;
  return !PLACEHOLDER_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

/**
 * Reads the active `oauth2.client_id` compiled into the extension manifest.
 */
export function getManifestOAuthClientId(): string {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getManifest) {
      const manifest = chrome.runtime.getManifest();
      const id = manifest?.oauth2?.client_id;
      if (typeof id === 'string' && id.trim()) {
        return id.trim();
      }
    }
  } catch {
    // Fallback if runtime manifest is unavailable (e.g. unit tests)
  }
  return PLACEHOLDER_GOOGLE_CLIENT_ID;
}
