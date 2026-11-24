import { describe, it, expect, beforeEach, vi } from 'vitest';
import { flushMetrics, metricsBufferItem, recordBarExpand, recordWidgetUsage } from '../src/lib/metrics';
import { settingsItem } from '../src/lib/storage';
import { checkShouldPromptReview, markReviewPrompted, recordPomodoroCompleted, reviewStateItem } from '../src/lib/review';

describe('Opt-In Anonymous Metrics & Privacy Guarantees', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    // Default settings: anonymousTelemetry is FALSE
    await settingsItem.setValue({
      theme: 'system',
      position: 'right',
      width: 340,
      autoHide: false,
      disabledSites: [],
      timezones: ['UTC'],
      accent: '#3b82f6',
      focusMin: 25,
      shortMin: 5,
      longMin: 15,
      longEvery: 4,
      autoCycle: false,
      siteRunMode: 'all',
      allowedSites: [],
      anonymousTelemetry: false,
    });

    await metricsBufferItem.setValue({
      dayBucket: '2026-11-20',
      bar_expands: 5,
      widget_usage: { music: 3, pomodoro: 2 },
    });
  });

  it('VERIFIED: sends ZERO network requests when anonymousTelemetry is false (default)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const result = await flushMetrics('https://api.slimbar.app');

    expect(result.sent).toBe(false);
    expect(result.reason).toBe('telemetry_disabled');
    // Ensure fetch was NEVER called
    expect(fetchSpy).not.toHaveBeenCalled();

    // Data in buffer is preserved or untransmitted
    const buffer = await metricsBufferItem.getValue();
    expect(buffer.bar_expands).toBe(5);
  });

  it('sends batched metrics and clears local buffer when anonymousTelemetry is opted in', async () => {
    // Turn ON opt-in
    const settings = await settingsItem.getValue();
    await settingsItem.setValue({
      ...settings,
      anonymousTelemetry: true,
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );

    const result = await flushMetrics('https://api.slimbar.app');

    expect(result.sent).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const callArgs = fetchSpy.mock.calls[0];
    expect(callArgs).toBeDefined();
    const calledUrl = String(callArgs![0]);
    const calledOptions = callArgs![1] as RequestInit;
    expect(calledUrl).toBe('https://api.slimbar.app/v1/metrics');

    const parsedBody = JSON.parse(calledOptions?.body as string);
    expect(parsedBody.bar_expands).toBe(5);
    expect(parsedBody.widget_usage).toEqual({ music: 3, pomodoro: 2 });
    expect(parsedBody.dayBucket).toBe('2026-11-20');
    // Verify zero user ID, zero IP, zero URL fields
    expect(parsedBody.userId).toBeUndefined();
    expect(parsedBody.url).toBeUndefined();
    expect(parsedBody.ip).toBeUndefined();

    // Local buffer should be reset after successful flush
    const buffer = await metricsBufferItem.getValue();
    expect(buffer.bar_expands).toBe(0);
    expect(buffer.widget_usage).toEqual({});
  });

  it('increments bar_expands on recordBarExpand', async () => {
    await metricsBufferItem.setValue({
      dayBucket: new Date().toISOString().slice(0, 10),
      bar_expands: 0,
      widget_usage: {},
    });

    await recordBarExpand();
    await recordBarExpand();

    const buffer = await metricsBufferItem.getValue();
    expect(buffer.bar_expands).toBe(2);
  });

  it('increments widget usage count on recordWidgetUsage', async () => {
    await metricsBufferItem.setValue({
      dayBucket: new Date().toISOString().slice(0, 10),
      bar_expands: 0,
      widget_usage: {},
    });

    await recordWidgetUsage('music');
    await recordWidgetUsage('music');
    await recordWidgetUsage('pomodoro');

    const buffer = await metricsBufferItem.getValue();
    expect(buffer.widget_usage['music']).toBe(2);
    expect(buffer.widget_usage['pomodoro']).toBe(1);
  });
});

describe('In-App Review Engagement Milestones', () => {
  beforeEach(async () => {
    await reviewStateItem.setValue({
      requested: false,
      pomodorosCompleted: 0,
      installedAt: Date.now(),
    });
  });

  it('does not prompt review immediately on fresh install', async () => {
    const shouldPrompt = await checkShouldPromptReview();
    expect(shouldPrompt).toBe(false);
  });

  it('prompts review after 5 completed pomodoro sessions', async () => {
    for (let i = 0; i < 5; i++) {
      await recordPomodoroCompleted();
    }
    const shouldPrompt = await checkShouldPromptReview();
    expect(shouldPrompt).toBe(true);

    // After marked prompted, does not prompt again
    await markReviewPrompted();
    const promptedAgain = await checkShouldPromptReview();
    expect(promptedAgain).toBe(false);
  });

  it('prompts review after 3 days of installation', async () => {
    const fourDaysAgo = Date.now() - 4 * 24 * 60 * 60 * 1000;
    await reviewStateItem.setValue({
      requested: false,
      pomodorosCompleted: 1,
      installedAt: fourDaysAgo,
    });

    const shouldPrompt = await checkShouldPromptReview();
    expect(shouldPrompt).toBe(true);
  });
});
