import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_LAYOUT, LayoutSync } from '@slimbar/shared';
import {
  toDayKey,
  getPreviousDayKey,
  getEffectiveStreak,
  incrementCounter,
  markDoneToday,
  decrementCounter,
  resetCounter,
  addCounter,
  deleteCounter,
  isMissedDay,
} from '../src/lib/counters';
import {
  getCountdownRemaining,
  addCountdown,
  deleteCountdown,
} from '../src/lib/countdowns';
import {
  getActiveWidgets,
  reorderWidgets,
  toggleWidget,
  setWidgetSize,
  migrateLayout,
  exportLayoutToJson,
  importLayoutFromJson,
  MAX_LAYOUT_JSON_BYTES,
  KNOWN_WIDGET_IDS,
} from '../src/registry/layoutEngine';

describe('Customization & Registry Enhancements', () => {
  describe('Counter Reducers & Streak Logic', () => {
    const today = '2026-11-14';
    const yesterday = '2026-11-13';
    const twoDaysAgo = '2026-11-12';

    it('calculates local day keys and previous day keys accurately', () => {
      expect(getPreviousDayKey('2026-11-14')).toBe('2026-11-13');
      expect(getPreviousDayKey('2026-03-01')).toBe('2026-02-28');
      expect(getPreviousDayKey('2026-01-01')).toBe('2025-12-31');
    });

    it('adds a new counter with default 0 count and 0 streak', () => {
      const counters = addCounter([], 'Hydration');
      expect(counters.length).toBe(1);
      expect(counters[0]!.name).toBe('Hydration');
      expect(counters[0]!.count).toBe(0);
      expect(counters[0]!.streak).toBe(0);
      expect(counters[0]!.lastDoneDay).toBeUndefined();
    });

    it('streak logic: resets streak when a day is missed', () => {
      const counter = {
        id: 'c1',
        name: 'Daily Reading',
        count: 10,
        lastDoneDay: twoDaysAgo,
        streak: 7,
      };

      // Effective streak before action on today is 0 because a day was missed
      expect(isMissedDay(counter.lastDoneDay, today)).toBe(true);
      expect(getEffectiveStreak(counter, today)).toBe(0);

      // When incremented/done today after missing a day, streak resets to 1
      const updated = incrementCounter(counter, today);
      expect(updated.count).toBe(11);
      expect(updated.streak).toBe(1);
      expect(updated.lastDoneDay).toBe(today);
      expect(getEffectiveStreak(updated, today)).toBe(1);
    });

    it('streak logic: does not increment streak twice on the same day', () => {
      const counter = {
        id: 'c2',
        name: 'Pushups',
        count: 20,
        lastDoneDay: today,
        streak: 3,
      };

      expect(isMissedDay(counter.lastDoneDay, today)).toBe(false);
      expect(getEffectiveStreak(counter, today)).toBe(3);

      // Incrementing again on the same day increases count but keeps streak at 3
      const updated = incrementCounter(counter, today);
      expect(updated.count).toBe(21);
      expect(updated.streak).toBe(3);
      expect(updated.lastDoneDay).toBe(today);

      // Mark done today when already done today does not double count
      const marked = markDoneToday(updated, today);
      expect(marked.count).toBe(21);
      expect(marked.streak).toBe(3);
    });

    it('streak logic: consecutive day boundary advances streak by 1', () => {
      const counter = {
        id: 'c3',
        name: 'Duolingo',
        count: 14,
        lastDoneDay: yesterday,
        streak: 4,
      };

      // Before completing today, streak from yesterday is still active
      expect(isMissedDay(counter.lastDoneDay, today)).toBe(false);
      expect(getEffectiveStreak(counter, today)).toBe(4);

      // Completing today advances streak from 4 to 5
      const updated = incrementCounter(counter, today);
      expect(updated.count).toBe(15);
      expect(updated.streak).toBe(5);
      expect(updated.lastDoneDay).toBe(today);
      expect(getEffectiveStreak(updated, today)).toBe(5);
    });

    it('decrement clamps count to 0 and reset resets streak and count', () => {
      const counter = {
        id: 'c4',
        name: 'Coffee',
        count: 1,
        lastDoneDay: today,
        streak: 2,
      };

      const decremented = decrementCounter(counter);
      expect(decremented.count).toBe(0);

      const decrementedAgain = decrementCounter(decremented);
      expect(decrementedAgain.count).toBe(0); // Clamped at 0

      const reset = resetCounter(counter);
      expect(reset.count).toBe(0);
      expect(reset.streak).toBe(0);
      expect(reset.lastDoneDay).toBeUndefined();
    });

    it('deletes counter by id', () => {
      const initial = [
        { id: '1', name: 'A', count: 1 },
        { id: '2', name: 'B', count: 2 },
      ];
      const after = deleteCounter(initial, '1');
      expect(after.length).toBe(1);
      expect(after[0]!.id).toBe('2');
    });
  });

  describe('Countdown Calculations & Reducers', () => {
    it('calculates remaining time for future countdowns', () => {
      const now = new Date('2026-11-14T12:00:00Z').getTime();
      const target = '2026-11-16T15:30:00Z'; // 2 days, 3 hours, 30 minutes later

      const rem = getCountdownRemaining(target, now);
      expect(rem.isCompleted).toBe(false);
      expect(rem.days).toBe(2);
      expect(rem.hours).toBe(3);
      expect(rem.minutes).toBe(30);
      expect(rem.formatted).toBe('2d 3h 30m');
    });

    it('flags completed countdowns when targetDate is in the past', () => {
      const now = new Date('2026-11-14T12:00:00Z').getTime();
      const target = '2026-11-14T11:59:00Z'; // 1 minute ago

      const rem = getCountdownRemaining(target, now);
      expect(rem.isCompleted).toBe(true);
      expect(rem.formatted).toBe('Completed');
    });

    it('handles invalid date strings gracefully', () => {
      const rem = getCountdownRemaining('not-a-valid-date');
      expect(rem.isCompleted).toBe(true);
      expect(rem.formatted).toBe('Invalid date');
    });

    it('adds and deletes countdown items', () => {
      const initial = addCountdown([], 'Project Launch', '2026-12-01T00:00:00Z');
      expect(initial.length).toBe(1);
      expect(initial[0]!.label).toBe('Project Launch');

      const removed = deleteCountdown(initial, initial[0]!.id);
      expect(removed.length).toBe(0);
    });
  });

  describe('Layout Engine: Reorder, Size, and Profile Switching', () => {
    it('reorders widgets within the profile order', () => {
      const layout: LayoutSync = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
      const order = [...layout.profiles.study!.order];

      // Move item from 0 to 2
      const reordered = reorderWidgets(layout, 0, 2);
      expect(reordered.profiles.study!.order[2]).toBe(order[0]);
    });

    it('toggles widget enabled state and sets widget size', () => {
      let layout: LayoutSync = JSON.parse(JSON.stringify(DEFAULT_LAYOUT));
      layout = toggleWidget(layout, 'calendar', true);
      expect(layout.profiles.study!.enabled.calendar).toBe(true);

      layout = setWidgetSize(layout, 'calendar', 'expanded');
      expect(layout.profiles.study!.sizes.calendar).toBe('expanded');
    });

    it('switching profiles changes enabled active widgets instantly', () => {
      const studyWidgets = getActiveWidgets(DEFAULT_LAYOUT, 'study');
      expect(studyWidgets).toContain('pomodoro');
      expect(studyWidgets).toContain('music');
      expect(studyWidgets).toContain('tasks');

      const workWidgets = getActiveWidgets(DEFAULT_LAYOUT, 'work');
      expect(workWidgets).toContain('calendar');
      expect(workWidgets).toContain('tasks');
      expect(workWidgets).not.toContain('dev-github'); // Dev widgets opt-in
      expect(workWidgets).not.toContain('dev-leetcode');

      const chillWidgets = getActiveWidgets(DEFAULT_LAYOUT, 'chill');
      expect(chillWidgets).toContain('music');
      expect(chillWidgets).toContain('clock');
      expect(chillWidgets).toContain('counters');
      expect(chillWidgets).not.toContain('tasks');
    });
  });

  describe('Export / Import Validation, 100KB Limit, and Migration', () => {
    it('export then import reproduces the layout faithfully', () => {
      const exportedJson = exportLayoutToJson(DEFAULT_LAYOUT);
      expect(typeof exportedJson).toBe('string');
      expect(exportedJson.length).toBeLessThan(MAX_LAYOUT_JSON_BYTES);

      const imported = importLayoutFromJson(exportedJson);
      expect(imported).not.toBeNull();
      expect(imported?.version).toBe(1);
      expect(imported?.profile).toBe('study');
      expect(imported?.profiles.study!.order).toEqual(DEFAULT_LAYOUT.profiles.study.order);
      expect(imported?.profiles.work!.order).toEqual(DEFAULT_LAYOUT.profiles.work.order);
      expect(imported?.profiles.chill!.order).toEqual(DEFAULT_LAYOUT.profiles.chill.order);
    });

    it('strictly rejects any JSON larger than 100KB', () => {
      // Create an oversized JSON payload (>100KB)
      const bigString = 'a'.repeat(101 * 1024);
      const oversizedPayload = JSON.stringify({
        format: 'slimbar-profile',
        exportVersion: 1,
        exportedAt: Date.now(),
        layout: {
          ...DEFAULT_LAYOUT,
          widgetSettings: {
            clock: { big: bigString },
          },
        },
      });

      expect(oversizedPayload.length).toBeGreaterThan(100 * 1024);
      const result = importLayoutFromJson(oversizedPayload);
      expect(result).toBeNull();
    });

    it('rejects corrupt, malformed, or malicious JSON imports', () => {
      expect(importLayoutFromJson('{ invalid json')).toBeNull();
      expect(importLayoutFromJson('')).toBeNull();
      expect(importLayoutFromJson('12345')).toBeNull();
      expect(importLayoutFromJson(JSON.stringify({ format: 'malicious-format' }))).toBeNull();
    });

    it('rejects unknown widget IDs and sanitizes malicious payload keys', () => {
      const maliciousPayload = JSON.stringify({
        format: 'slimbar-profile',
        exportVersion: 1,
        exportedAt: Date.now(),
        layout: {
          version: 1,
          profile: 'study',
          profiles: {
            study: {
              order: ['pomodoro', 'music', 'hacked-widget-id', '<script>alert(1)</script>'],
              enabled: {
                pomodoro: true,
                music: true,
                'hacked-widget-id': true,
              },
              sizes: {
                pomodoro: 'compact',
                'hacked-widget-id': 'expanded',
                music: 'invalid-size-should-clamp',
              },
            },
          },
          widgetSettings: {
            'hacked-widget-id': { exploit: true },
            pomodoro: { focusMin: 30 },
          },
        },
      });

      const imported = importLayoutFromJson(maliciousPayload);
      expect(imported).not.toBeNull();
      // Unknown IDs must be stripped from order
      expect(imported?.profiles.study!.order).toContain('pomodoro');
      expect(imported?.profiles.study!.order).toContain('music');
      expect(imported?.profiles.study!.order).not.toContain('hacked-widget-id');
      expect(imported?.profiles.study!.order).not.toContain('<script>alert(1)</script>');

      // Unknown IDs stripped from enabled
      expect(imported?.profiles.study!.enabled['hacked-widget-id']).toBeUndefined();

      // Invalid sizes clamped to 'compact'
      expect(imported?.profiles.study!.sizes.music).toBe('compact');

      // Unknown widget settings stripped
      expect(imported?.widgetSettings['hacked-widget-id']).toBeUndefined();
      expect(imported?.widgetSettings.pomodoro).toEqual({ focusMin: 30 });
    });

    it('neutralizes prototype pollution attempts', () => {
      const pollutedJson = JSON.stringify({
        format: 'slimbar-profile',
        exportVersion: 1,
        exportedAt: Date.now(),
        layout: {
          ...DEFAULT_LAYOUT,
          __proto__: { isAdmin: true },
          widgetSettings: {
            constructor: { prototype: { poll: true } },
          },
        },
      });

      const imported = importLayoutFromJson(pollutedJson);
      expect(imported).not.toBeNull();
      expect((Object.prototype as any).isAdmin).toBeUndefined();
      expect((Object.prototype as any).poll).toBeUndefined();
    });

    it('migrates unversioned or legacy layouts forward to version 1', () => {
      const legacy = {
        profiles: {
          study: {
            order: ['clock', 'music'],
            enabled: { clock: true, music: true },
            sizes: { clock: 'compact', music: 'compact' },
          },
        },
      };

      const migrated = migrateLayout(legacy);
      expect(migrated.version).toBe(1);
      expect(migrated.profile).toBe('study');
      expect(migrated.profiles.study!.order).toEqual(['clock', 'music']);
      // Fallback default profiles filled
      expect(migrated.profiles.work).toBeDefined();
      expect(migrated.profiles.chill).toBeDefined();
    });
  });
});
