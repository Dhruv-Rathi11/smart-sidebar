import { describe, it, expect } from 'vitest';
import { DEFAULT_LAYOUT } from '@slimbar/shared';
import {
  getActiveWidgets,
  reorderWidgets,
  toggleWidget,
  setWidgetSize,
  exportLayoutToJson,
  importLayoutFromJson,
} from '../src/registry/layoutEngine';

describe('Layout Engine', () => {
  it('retrieves enabled active widgets for the default study profile', () => {
    const active = getActiveWidgets(DEFAULT_LAYOUT);
    expect(active).toContain('pomodoro');
    expect(active).toContain('music');
    expect(active).toContain('tasks');
    expect(active).toContain('clock');
    // Dev widgets and calendar are disabled by default
    expect(active).not.toContain('dev-leetcode');
    expect(active).not.toContain('calendar');
    expect(active).not.toContain('dev-github');
  });

  it('reorders widgets within the profile layout', () => {
    const initialOrder = [...DEFAULT_LAYOUT.profiles.study.order];
    // Move first item to position 2
    const updated = reorderWidgets(DEFAULT_LAYOUT, 0, 2);
    expect(updated.profiles.study?.order[2]).toBe(initialOrder[0]);
  });

  it('toggles widget enabled state', () => {
    const toggledOn = toggleWidget(DEFAULT_LAYOUT, 'calendar', true);
    expect(toggledOn.profiles.study?.enabled.calendar).toBe(true);

    const toggledOff = toggleWidget(toggledOn, 'calendar', false);
    expect(toggledOff.profiles.study?.enabled.calendar).toBe(false);
  });

  it('updates widget display size', () => {
    const updated = setWidgetSize(DEFAULT_LAYOUT, 'music', 'expanded');
    expect(updated.profiles.study?.sizes.music).toBe('expanded');
  });

  it('exports and validates imported JSON layouts', () => {
    const exportedJson = exportLayoutToJson(DEFAULT_LAYOUT);
    expect(typeof exportedJson).toBe('string');

    const imported = importLayoutFromJson(exportedJson);
    expect(imported).not.toBeNull();
    expect(imported?.profile).toBe('study');
    expect(imported?.profiles.study?.order).toEqual(DEFAULT_LAYOUT.profiles.study.order);
  });

  it('safely rejects corrupt or invalid layout JSON imports', () => {
    const corrupt = JSON.stringify({ format: 'unknown-format', layout: {} });
    const imported = importLayoutFromJson(corrupt);
    expect(imported).toBeNull();
  });
});

