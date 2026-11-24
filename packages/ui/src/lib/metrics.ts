import { getSettings, getActiveStoragePort } from './storage';
import type { StoragePort } from '@slimbar/shared';
import { MetricsPayload } from '@slimbar/shared';

export interface LocalMetricsBuffer {
  dayBucket: string;
  bar_expands: number;
  widget_usage: Record<string, number>;
}

export const getTodayBucket = (): string => new Date().toISOString().slice(0, 10);

export async function getMetricsBuffer(
  storage: StoragePort = getActiveStoragePort()
): Promise<LocalMetricsBuffer> {
  const val = await storage.get<LocalMetricsBuffer>('local:metrics_buffer');
  return val || {
    dayBucket: getTodayBucket(),
    bar_expands: 0,
    widget_usage: {},
  };
}

export async function setMetricsBuffer(
  buffer: LocalMetricsBuffer,
  storage: StoragePort = getActiveStoragePort()
): Promise<void> {
  await storage.set('local:metrics_buffer', buffer);
}

// Backward compatible shim for existing code/tests expecting metricsBufferItem
export const metricsBufferItem = {
  getValue: (storage?: StoragePort) => getMetricsBuffer(storage),
  setValue: (val: LocalMetricsBuffer, storage?: StoragePort) => setMetricsBuffer(val, storage),
};

/**
 * Record a sidebar expand event into the local buffer.
 */
export async function recordBarExpand(
  storage: StoragePort = getActiveStoragePort()
): Promise<void> {
  try {
    const buffer = await getMetricsBuffer(storage);
    const today = getTodayBucket();
    if (buffer.dayBucket !== today) {
      await setMetricsBuffer(
        {
          dayBucket: today,
          bar_expands: 1,
          widget_usage: {},
        },
        storage
      );
    } else {
      await setMetricsBuffer(
        {
          ...buffer,
          bar_expands: buffer.bar_expands + 1,
        },
        storage
      );
    }
  } catch {
    // Fail silently to never disrupt UI
  }
}

/**
 * Record interaction with a specific widget into the local buffer.
 */
export async function recordWidgetUsage(
  widgetId: string,
  storage: StoragePort = getActiveStoragePort()
): Promise<void> {
  try {
    const buffer = await getMetricsBuffer(storage);
    const today = getTodayBucket();
    const isNewDay = buffer.dayBucket !== today;
    const currentUsage = isNewDay ? {} : { ...buffer.widget_usage };
    currentUsage[widgetId] = (currentUsage[widgetId] || 0) + 1;

    await setMetricsBuffer(
      {
        dayBucket: today,
        bar_expands: isNewDay ? 0 : buffer.bar_expands,
        widget_usage: currentUsage,
      },
      storage
    );
  } catch {
    // Fail silently
  }
}

/**
 * Flush accumulated metrics to POST /v1/metrics.
 * STRICT PRIVACY RULE: If settings.anonymousTelemetry is false, sends NOTHING!
 */
export async function flushMetrics(
  apiBaseUrl: string = 'https://api.slimbar.app',
  storage: StoragePort = getActiveStoragePort(),
  version: string = '1.0.0'
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const settings = await getSettings(storage);

    // STRICT CHECK: Opt-in only. If off, do absolutely nothing.
    if (!settings.anonymousTelemetry) {
      return { sent: false, reason: 'telemetry_disabled' };
    }

    const buffer = await getMetricsBuffer(storage);
    const hasData = buffer.bar_expands > 0 || Object.keys(buffer.widget_usage).length > 0;
    if (!hasData) {
      return { sent: false, reason: 'no_data' };
    }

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
      await setMetricsBuffer(
        {
          dayBucket: getTodayBucket(),
          bar_expands: 0,
          widget_usage: {},
        },
        storage
      );
      return { sent: true };
    }

    return { sent: false, reason: `http_${res.status}` };
  } catch (err: any) {
    return { sent: false, reason: err?.message || 'network_error' };
  }
}
