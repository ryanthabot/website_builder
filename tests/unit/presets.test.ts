import { describe, expect, it } from 'vitest';
import { COLOUR_PRESETS, getPreset, resolveColourSet } from '../../src/site/tokens/presets';

describe('colour presets', () => {
  it('has at least 8 presets with unique ids', () => {
    expect(COLOUR_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(new Set(COLOUR_PRESETS.map((p) => p.id)).size).toBe(COLOUR_PRESETS.length);
  });

  it('passes every pair on its own base, and on the other base too', () => {
    for (const preset of COLOUR_PRESETS) {
      for (const base of ['light', 'dark'] as const) {
        const set = resolveColourSet({ preset: preset.id }, base);
        expect(set.pairs.filter((p) => !p.pass), `${preset.id} on ${base}`).toEqual([]);
      }
    }
  });

  it('resolves a custom colour choice', () => {
    const set = resolveColourSet({ brand: '#2ec4b6' }, 'light');
    expect(set.pairs.every((p) => p.pass)).toBe(true);
  });

  it('returns undefined for an unknown preset', () => {
    expect(getPreset('nope')).toBeUndefined();
  });
});
