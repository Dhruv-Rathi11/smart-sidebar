import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DEFAULT_SETTINGS, SettingsSyncSchema } from '@slimbar/shared';

describe('Settings Storage & Schemas', () => {
  it('validates default settings with Zod schema', () => {
    const result = SettingsSyncSchema.safeParse(DEFAULT_SETTINGS);
    expect(result.success).toBe(true);
  });

  it('rejects invalid theme values', () => {
    const invalid = { ...DEFAULT_SETTINGS, theme: 'neon-cyberpunk' };
    const result = SettingsSyncSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it('rejects out-of-range sidebar widths', () => {
    const tooNarrow = { ...DEFAULT_SETTINGS, width: 100 };
    const tooWide = { ...DEFAULT_SETTINGS, width: 800 };
    expect(SettingsSyncSchema.safeParse(tooNarrow).success).toBe(false);
    expect(SettingsSyncSchema.safeParse(tooWide).success).toBe(false);
  });
});

