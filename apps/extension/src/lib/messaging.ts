import { GlobalMediaState, MediaCommand, TabMediaState } from '@slimbar/shared';

export type ExtensionMessage =
  | { type: 'TAB_MEDIA_UPDATE'; payload: Omit<TabMediaState, 'tabId'> }
  | { type: 'EXECUTE_MEDIA_COMMAND'; payload: MediaCommand }
  | { type: 'GET_GLOBAL_MEDIA_STATE' }
  | { type: 'GLOBAL_MEDIA_STATE_CHANGED'; payload: GlobalMediaState }
  | { type: 'PLAY_CHIME'; payload: { sound: 'pomodoro-complete' | 'tick' } }
  | { type: 'FOCUS_MEDIA_TAB'; payload: { tabId: number } }
  | { type: 'SYNC_CALENDAR_REQUEST' }
  | { type: 'TOGGLE_SIDEBAR_VISIBILITY' };

export async function sendToBackground<T = any>(message: ExtensionMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          // May happen if service worker is inactive or shutting down
          resolve(null as any);
        } else {
          resolve(response);
        }
      });
    } catch (err) {
      reject(err);
    }
  });
}

export function sendToTab<T = any>(tabId: number, message: ExtensionMessage): Promise<T> {
  return new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, message, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null as any);
        } else {
          resolve(response);
        }
      });
    } catch {
      resolve(null as any);
    }
  });
}

