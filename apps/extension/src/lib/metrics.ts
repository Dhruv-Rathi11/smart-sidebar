import { storage } from 'wxt/utils/storage';
import { getSettings } from './storage';
import { MetricsPayload } from '@slimbar/shared';

interface LocalMetricsBuffer {
  dayBucket: string;
  bar_expands: number;
  widget_usage: Record<string, number>;
}

const getTodayBucket = (): string => new Date().toISOString().slice(0, 10);

export const metricsBufferItem = storage.defineItem<LocalMetricsBuffer>('local:metrics_buffer', {
  fallback: {
    dayBucket: getTodayBucket(),
    bar_expands: 0,
    widget_usage: {},
  },
});

/**
 * Record a sidebar expand event into the local buffer.
 */
export async function recordBarExpand(): Promise<void> {
  try {
    const buffer = await metricsBufferItem.getValue();
    const today = getTodayBucket();
    if (buffer.dayBucket !== today) {
      await metricsBufferItem.setValue({
        dayBucket: today,
        bar_expands: 1,
        widget_usage: {},
      });
    } else {
      await metricsBufferItem.setValue({
        ...buffer,
        bar_expands: buffer.bar_expands + 1,
      });
    }
  } catch {
    // Fail silently to never disrupt UI
  }
}

/**
 * Record interaction with a specific widget into the local buffer.
 */
export async function recordWidgetUsage(widgetId: string): Promise<void> {
  try {
    const buffer = await metricsBufferItem.getValue();
    const today = getTodayBucket();
    const isNewDay = buffer.dayBucket !== today;
    const currentUsage = isNewDay ? {} : { ...buffer.widget_usage };
    currentUsage[widgetId] = (currentUsage[widgetId] || 0) + 1;

    await metricsBufferItem.setValue({
      dayBucket: today,
      bar_expands: isNewDay ? 0 : buffer.bar_expands,
      widget_usage: currentUsage,
    });
  } catch {
    // Fail silently
  }
}

/**
 * Flush accumulated metrics to POST /v1/metrics.
 * STRICT PRIVACY RULE: If settings.anonymousTelemetry is false, sends NOTHING!
 */
export async function flushMetrics(
  apiBaseUrl: string = 'https://api.slimbar.app'
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const settings = await getSettings();

    // STRICT CHECK: Opt-in only. If off, do absolutely nothing.
    if (!settings.anonymousTelemetry) {
      return { sent: false, reason: 'telemetry_disabled' };
    }

    const buffer = await metricsBufferItem.getValue();
    const hasData = buffer.bar_expands > 0 || Object.keys(buffer.widget_usage).length > 0;
    if (!hasData) {
      return { sent: false, reason: 'no_data' };
    }

    const version =
      typeof chrome !== 'undefined' && chrome.runtime?.getManifest
        ? chrome.runtime.getManifest().version
        : '1.0.0';

    const payload: MetricsPayload = {
      version,
      dayBucket: buffer.dayBucket,
      bar_expands: buffer.bar_expands,
      widget_usage: buffer.widget_usage,
    };

    const res = await fetch(`${apiBaseUrl}/v1/metrics`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      // Reset local buffer upon successful send
      await metricsBufferItem.setValue({
        dayBucket: getTodayBucket(),
        bar_expands: 0,
        widget_usage: {},
      });
      return { sent: true };
    }

    return { sent: false, reason: `http_${res.status}` };
  } catch (err: any) {
    return { sent: false, reason: err?.message || 'network_error' };
  }
}

