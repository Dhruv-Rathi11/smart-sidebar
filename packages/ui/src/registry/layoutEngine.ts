import {
  DEFAULT_LAYOUT,
  ExportedLayout,
  ExportedLayoutSchema,
  LayoutSchema,
  LayoutSync,
  LayoutSyncSchema,
  WidgetId,
  WidgetSize,
} from '@slimbar/shared';
import { WIDGET_REGISTRY } from './registry';

export const CURRENT_LAYOUT_VERSION = 1;
export const MAX_LAYOUT_JSON_BYTES = 100 * 1024; // 100KB limit

export const KNOWN_WIDGET_IDS = new Set<string>([
  'clock',
  'calendar',
  'music',
  'tasks',
  'notes',
  'pomodoro',
  'dev-leetcode',
  'dev-github',
  'countdowns',
  'counters',
]);

const VALID_SIZES = new Set<WidgetSize>(['icon', 'compact', 'expanded']);

/**
 * Returns an ordered array of enabled WidgetIds for the active profile.
 */
export function getActiveWidgets(layout: LayoutSync, profileName?: string): WidgetId[] {
  const profileKey = profileName || layout.profile;
  const profile = layout.profiles[profileKey] || layout.profiles.study;

  if (!profile || !profile.order) return [];

  return profile.order.filter(
    (id: string) => profile.enabled[id] !== false && (id in WIDGET_REGISTRY || KNOWN_WIDGET_IDS.has(id))
  ) as WidgetId[];
}

/**
 * Reorders a widget within the active profile's order array.
 */
export function reorderWidgets(
  layout: LayoutSync,
  fromIndex: number,
  toIndex: number
): LayoutSync {
  const profileKey = layout.profile;
  const currentProf = layout.profiles[profileKey];
  if (!currentProf) return layout;

  const newOrder = [...currentProf.order];
  if (
    fromIndex < 0 ||
    fromIndex >= newOrder.length ||
    toIndex < 0 ||
    toIndex >= newOrder.length
  ) {
    return layout;
  }

  const movedItem = newOrder.splice(fromIndex, 1)[0];
  if (movedItem) {
    newOrder.splice(toIndex, 0, movedItem);
  }

  return {
    ...layout,
    profiles: {
      ...layout.profiles,
      [profileKey]: {
        ...currentProf,
        order: newOrder,
      },
    },
  };
}

/**
 * Toggles a widget on or off within the active profile.
 */
export function toggleWidget(
  layout: LayoutSync,
  widgetId: WidgetId,
  forcedState?: boolean
): LayoutSync {
  const profileKey = layout.profile;
  const currentProf = layout.profiles[profileKey];
  if (!currentProf) return layout;

  const currentState = currentProf.enabled[widgetId] ?? false;
  const nextState = forcedState !== undefined ? forcedState : !currentState;

  // If newly enabled and not in order list, append it
  const newOrder = currentProf.order.includes(widgetId)
    ? currentProf.order
    : [...currentProf.order, widgetId];

  return {
    ...layout,
    profiles: {
      ...layout.profiles,
      [profileKey]: {
        ...currentProf,
        order: newOrder,
        enabled: {
          ...currentProf.enabled,
          [widgetId]: nextState,
        },
      },
    },
  };
}

/**
 * Sets the display size of a widget within the active profile.
 */
export function setWidgetSize(
  layout: LayoutSync,
  widgetId: WidgetId,
  size: WidgetSize
): LayoutSync {
  const profileKey = layout.profile;
  const currentProf = layout.profiles[profileKey];
  if (!currentProf) return layout;

  return {
    ...layout,
    profiles: {
      ...layout.profiles,
      [profileKey]: {
        ...currentProf,
        sizes: {
          ...currentProf.sizes,
          [widgetId]: size,
        },
      },
    },
  };
}

/**
 * Strips dangerous prototype pollution properties from an object recursively.
 */
function sanitizePlainObject<T>(input: T): T {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return input;
  }

  const clean: Record<string, any> = {};
  for (const key of Object.keys(input as Record<string, any>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    const val = (input as Record<string, any>)[key];
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      clean[key] = sanitizePlainObject(val);
    } else {
      clean[key] = val;
    }
  }
  return clean as T;
}

/**
 * Migrates and sanitizes any version of raw layout data to current LayoutSync schema.
 * Rejects unknown widget IDs, clamps sizes and values, fills default profiles.
 */
export function migrateLayout(raw: any): LayoutSync {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_LAYOUT;
  }

  const sanitized = sanitizePlainObject(raw);
  const version = typeof sanitized.version === 'number' && sanitized.version > 0
    ? sanitized.version
    : CURRENT_LAYOUT_VERSION;

  const profile = typeof sanitized.profile === 'string' && sanitized.profile.trim()
    ? sanitized.profile.trim().slice(0, 50)
    : 'study';

  const rawProfiles = sanitized.profiles && typeof sanitized.profiles === 'object'
    ? sanitized.profiles
    : DEFAULT_LAYOUT.profiles;

  const cleanProfiles: Record<string, any> = {};

  for (const profName of Object.keys(rawProfiles)) {
    if (typeof profName !== 'string' || !profName.trim()) continue;
    const prof = rawProfiles[profName];
    if (!prof || typeof prof !== 'object') continue;

    // Filter order: reject unknown widget IDs, deduplicate, clamp to max 30
    const rawOrder = Array.isArray(prof.order) ? prof.order : [];
    const cleanOrder: string[] = [];
    for (const item of rawOrder) {
      if (typeof item === 'string' && KNOWN_WIDGET_IDS.has(item) && !cleanOrder.includes(item)) {
        cleanOrder.push(item);
      }
      if (cleanOrder.length >= 30) break;
    }

    // Filter enabled: reject unknown widget IDs
    const rawEnabled = prof.enabled && typeof prof.enabled === 'object' ? prof.enabled : {};
    const cleanEnabled: Record<string, boolean> = {};
    for (const [id, enabled] of Object.entries(rawEnabled)) {
      if (KNOWN_WIDGET_IDS.has(id)) {
        cleanEnabled[id] = Boolean(enabled);
      }
    }

    // Filter sizes: reject unknown widget IDs, clamp sizes to valid enum
    const rawSizes = prof.sizes && typeof prof.sizes === 'object' ? prof.sizes : {};
    const cleanSizes: Record<string, WidgetSize> = {};
    for (const [id, sizeVal] of Object.entries(rawSizes)) {
      if (KNOWN_WIDGET_IDS.has(id)) {
        cleanSizes[id] = VALID_SIZES.has(sizeVal as WidgetSize)
          ? (sizeVal as WidgetSize)
          : 'compact';
      }
    }

    cleanProfiles[profName] = {
      order: cleanOrder,
      enabled: cleanEnabled,
      sizes: cleanSizes,
    };
  }

  // Ensure default profiles (study, work, chill) exist
  for (const [defProfName, defProf] of Object.entries(DEFAULT_LAYOUT.profiles)) {
    if (!cleanProfiles[defProfName]) {
      cleanProfiles[defProfName] = defProf;
    }
  }

  // Sanitize widgetSettings: reject unknown widget IDs, clamp serialized size
  const rawSettings = sanitized.widgetSettings && typeof sanitized.widgetSettings === 'object'
    ? sanitized.widgetSettings
    : {};
  const cleanSettings: Record<string, Record<string, any>> = {};

  for (const [id, settingObj] of Object.entries(rawSettings)) {
    if (KNOWN_WIDGET_IDS.has(id) && settingObj && typeof settingObj === 'object') {
      cleanSettings[id] = sanitizePlainObject(settingObj);
    }
  }

  const migrated: LayoutSync = {
    version: CURRENT_LAYOUT_VERSION,
    profile,
    profiles: cleanProfiles,
    widgetSettings: cleanSettings,
  };

  return migrated;
}

/**
 * Exports the layout and widget settings ONLY (never tasks, notes, calendar, etc.) into a JSON string.
 */
export function exportLayoutToJson(layout: LayoutSync): string {
  // Strip out any accidental sensitive/local fields
  const cleanLayout: LayoutSync = {
    version: layout.version || CURRENT_LAYOUT_VERSION,
    profile: layout.profile || 'study',
    profiles: layout.profiles,
    widgetSettings: layout.widgetSettings || {},
  };

  const exportPayload: ExportedLayout = {
    format: 'slimbar-profile',
    exportVersion: CURRENT_LAYOUT_VERSION,
    exportedAt: Date.now(),
    layout: cleanLayout,
  };
  return JSON.stringify(exportPayload, null, 2);
}

/**
 * Safely parses, validates, and migrates an imported JSON layout string.
 * Strictly enforces 100KB limit, rejects malicious/unknown fields, clamps values,
 * and validates with LayoutSchema. Never executes imported content.
 */
export function importLayoutFromJson(jsonStr: string): LayoutSync | null {
  if (typeof jsonStr !== 'string' || !jsonStr.trim()) {
    return null;
  }

  // 1. Strict 100KB limit enforcement
  const byteLength = typeof TextEncoder !== 'undefined'
    ? new TextEncoder().encode(jsonStr).length
    : new Blob([jsonStr]).size;

  if (byteLength > MAX_LAYOUT_JSON_BYTES) {
    console.warn(`[SlimBar] Import rejected: size ${byteLength} exceeds 100KB limit`);
    return null;
  }

  // 2. Safe JSON parse without execution
  let raw: any;
  try {
    raw = JSON.parse(jsonStr);
  } catch (err) {
    console.warn('[SlimBar] Failed to parse JSON import:', err);
    return null;
  }

  if (!raw || typeof raw !== 'object') {
    return null;
  }

  // 3. Format validation if wrapped
  let candidateLayout: any = raw;
  if ('format' in raw) {
    if (raw.format !== 'slimbar-profile') {
      console.warn('[SlimBar] Invalid format in import payload:', raw.format);
      return null;
    }
    candidateLayout = raw.layout;
  }

  if (!candidateLayout || typeof candidateLayout !== 'object') {
    return null;
  }

  // 4. Migrate and clamp values, reject unknown IDs
  try {
    const migrated = migrateLayout(candidateLayout);

    // 5. Final schema validation against LayoutSchema / LayoutSyncSchema
    const parsed = LayoutSyncSchema.safeParse(migrated);
    if (!parsed.success) {
      console.warn('[SlimBar] Layout failed schema validation:', parsed.error);
      return null;
    }

    return parsed.data;
  } catch (err) {
    console.warn('[SlimBar] Migration failed for import:', err);
    return null;
  }
}
