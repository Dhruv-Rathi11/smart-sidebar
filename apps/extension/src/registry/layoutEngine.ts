import {
  ExportedLayout,
  ExportedLayoutSchema,
  LayoutSync,
  WidgetId,
  WidgetSize,
} from '@slimbar/shared';
import { WIDGET_REGISTRY } from './registry';

/**
 * Returns an ordered array of enabled WidgetIds for the active profile.
 */
export function getActiveWidgets(layout: LayoutSync, profileName?: string): WidgetId[] {
  const profileKey = profileName || layout.profile;
  const profile = layout.profiles[profileKey] || layout.profiles.study;

  if (!profile || !profile.order) return [];

  return profile.order.filter(
    (id: string) => profile.enabled[id] !== false && id in WIDGET_REGISTRY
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
 * Exports the entire layout into a validated JSON string for sharing.
 */
export function exportLayoutToJson(layout: LayoutSync): string {
  const exportPayload: ExportedLayout = {
    format: 'slimbar-profile',
    exportVersion: 1,
    exportedAt: Date.now(),
    layout,
  };
  return JSON.stringify(exportPayload, null, 2);
}

/**
 * Safely parses and validates an imported JSON profile string with Zod.
 */
export function importLayoutFromJson(jsonStr: string): LayoutSync | null {
  try {
    const raw = JSON.parse(jsonStr);
    const parsed = ExportedLayoutSchema.safeParse(raw);
    if (!parsed.success) {
      console.warn('[SlimBar] Invalid layout import payload:', parsed.error);
      return null;
    }
    return parsed.data.layout;
  } catch (err) {
    console.warn('[SlimBar] Failed to parse JSON import:', err);
    return null;
  }
}

