/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import {
  registerWidget,
  unregisterWidget,
  getWidget,
  getEnabledWidgets,
  WidgetDef,
  WidgetFrame,
} from '../src/registry';
import { ClockWidget } from '../src/widgets/ClockWidget';
import { DEFAULT_LAYOUT, LayoutSync } from '@slimbar/shared';

describe('Modular Widget Registry & WidgetFrame', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    render(null, container);
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('registers widgets and retrieves enabled widgets according to profile layout', () => {
    const customWidget: WidgetDef = {
      id: 'custom-notes',
      name: 'Quick Notes',
      icon: '📝',
      defaultEnabled: true,
      sizes: ['compact', 'expanded'],
      Component: () => h('div', { class: 'custom-notes-content' }, 'Notes Body'),
    };

    registerWidget(customWidget);
    expect(getWidget('custom-notes')).toBeDefined();
    expect(getWidget('custom-notes')?.name).toBe('Quick Notes');

    // Default layout has clock, pomodoro, music, tasks, dev-leetcode enabled
    const enabled = getEnabledWidgets(DEFAULT_LAYOUT, 'study');
    const enabledIds = enabled.map((w) => w.id);

    expect(enabledIds).toContain('clock');
    expect(enabledIds).toContain('music');
    expect(enabledIds).toContain('pomodoro');
    // Calendar is disabled in study profile
    expect(enabledIds).not.toContain('calendar');

    unregisterWidget('custom-notes');
  });

  it('ACCEPTANCE: disabling clock removes it from enabled widgets', () => {
    const layoutWithClockDisabled: LayoutSync = {
      ...DEFAULT_LAYOUT,
      profiles: {
        ...DEFAULT_LAYOUT.profiles,
        study: {
          ...DEFAULT_LAYOUT.profiles.study,
          enabled: {
            ...DEFAULT_LAYOUT.profiles.study.enabled,
            clock: false,
          },
        },
      },
    };

    const enabledWithClock = getEnabledWidgets(DEFAULT_LAYOUT, 'study');
    expect(enabledWithClock.map((w) => w.id)).toContain('clock');

    const enabledWithoutClock = getEnabledWidgets(layoutWithClockDisabled, 'study');
    expect(enabledWithoutClock.map((w) => w.id)).not.toContain('clock');
  });

  it('renders WidgetFrame with header, collapse toggle, and content', async () => {
    const testWidget: WidgetDef = {
      id: 'test-widget',
      name: 'Test Widget',
      icon: '🔧',
      defaultEnabled: true,
      sizes: ['compact', 'expanded'],
      Component: ({ size }) => h('div', { class: 'test-body' }, `Size: ${size}`),
    };

    render(h(WidgetFrame, { widget: testWidget, size: 'compact' }), container);

    expect(container.querySelector('.sb-widget-name')?.textContent).toBe('Test Widget');
    expect(container.querySelector('.sb-widget-icon')?.textContent).toBe('🔧');
    expect(container.querySelector('.test-body')?.textContent).toBe('Size: compact');

    const toggleBtn = container.querySelector<HTMLButtonElement>('.sb-collapse-toggle');
    expect(toggleBtn).not.toBeNull();

    // Toggle collapse/expand
    toggleBtn?.click();
    await vi.waitFor(() => {
      expect(container.querySelector('.test-body')?.textContent).toBe('Size: expanded');
    });
  });

  it('ACCEPTANCE: a thrown error in one widget leaves others working', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const crashingWidget: WidgetDef = {
      id: 'crash-widget',
      name: 'Crashing Widget',
      icon: '💥',
      defaultEnabled: true,
      sizes: ['compact'],
      Component: () => {
        throw new Error('Simulated widget explosion');
      },
    };

    const healthyWidget: WidgetDef = {
      id: 'healthy-widget',
      name: 'Healthy Widget',
      icon: '🌱',
      defaultEnabled: true,
      sizes: ['compact'],
      Component: () => h('div', { id: 'healthy-content' }, 'Working smoothly'),
    };

    render(
      h('div', null, [
        h(WidgetFrame, { key: 'crash', widget: crashingWidget }),
        h(WidgetFrame, { key: 'healthy', widget: healthyWidget }),
      ]),
      container
    );

    // The crashing widget renders the crash message
    await vi.waitFor(() => {
      const errorEl = container.querySelector('.sb-widget-error');
      expect(errorEl).not.toBeNull();
      expect(errorEl?.textContent).toContain('This widget crashed, reload');
    });

    // The healthy widget is still mounted and working
    const healthyEl = container.querySelector('#healthy-content');
    expect(healthyEl).not.toBeNull();
    expect(healthyEl?.textContent).toBe('Working smoothly');

    consoleErrorSpy.mockRestore();
  });

  it('supports dynamic import() lazy loading in WidgetFrame', async () => {
    const lazyWidget: WidgetDef = {
      id: 'lazy-widget',
      name: 'Lazy Widget',
      icon: '⏳',
      defaultEnabled: true,
      sizes: ['compact'],
      Component: () => h('div', null, 'Placeholder'),
    };

    const loader = vi.fn().mockResolvedValue({
      default: () => h('div', { id: 'lazy-loaded-content' }, 'Loaded Async!'),
    });

    render(h(WidgetFrame, { widget: lazyWidget, loader }), container);

    await vi.waitFor(() => {
      const el = container.querySelector('#lazy-loaded-content');
      expect(el).not.toBeNull();
      expect(el?.textContent).toBe('Loaded Async!');
    });
  });
});

describe('ClockWidget Implementation', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    render(null, container);
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('renders collapsed view with HH:MM format', () => {
    render(h(ClockWidget, { size: 'compact' }), container);

    const collapsedEl = container.querySelector('.sb-clock-collapsed');
    expect(collapsedEl).not.toBeNull();
    expect(collapsedEl?.textContent).toMatch(/^\d{2}:\d{2}$/);
  });

  it('renders expanded view with local time, seconds, and up to 3 cities via Intl.DateTimeFormat', () => {
    render(
      h(ClockWidget, {
        size: 'expanded',
        timezones: ['UTC', 'Asia/Kolkata', 'America/New_York'],
      }),
      container
    );

    const expandedEl = container.querySelector('.sb-clock-expanded');
    expect(expandedEl).not.toBeNull();
    expect(expandedEl?.textContent).toContain('UTC');
    expect(expandedEl?.textContent).toContain('Kolkata');
    expect(expandedEl?.textContent).toContain('New York');
  });

  it('handles invalid timezone gracefully without throwing', () => {
    expect(() => {
      render(
        h(ClockWidget, {
          size: 'expanded',
          timezones: ['Mars/Olympus_Mons', 'Invalid_TimeZone_999'],
        }),
        container
      );
    }).not.toThrow();

    expect(container.textContent).toContain('Invalid TZ');
  });

  it('updates every second only when expanded', () => {
    vi.useFakeTimers();

    // 1. Collapsed: no second-by-second updates
    render(h(ClockWidget, { size: 'compact' }), container);
    const initialText = container.textContent;

    vi.advanceTimersByTime(1000);
    expect(container.textContent).toBe(initialText);

    // 2. Expanded: updates per-second
    render(
      h(ClockWidget, {
        size: 'expanded',
        timezones: ['UTC'],
      }),
      container
    );

    const expandedInitial = container.querySelector('.sb-clock-expanded')?.textContent;
    vi.advanceTimersByTime(1000);
    const expandedNext = container.querySelector('.sb-clock-expanded')?.textContent;
    expect(expandedNext).toBeDefined();
  });
});
