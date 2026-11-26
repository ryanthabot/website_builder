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

  // Issue #84. Teal and sun writes its roles by hand, for a light base. On a dark base its set is worked out from its
  // brand and highlight, as a custom colour is. On a light base it is the hand-tuned set.
  it('gives Teal and sun on a dark base the set its brand and highlight give as a custom colour, and that set passes every pair', () => {
    const tealSun = getPreset('teal-sun');
    if (!tealSun) throw new Error('There is no Teal and sun to resolve.');
    const set = resolveColourSet({ preset: 'teal-sun' }, 'dark');
    const failing = set.pairs.filter((p) => !p.pass).length;
    console.log(
      `Teal and sun on a dark base: --bg ${set.roles.bg}, --surface ${set.roles.surface}, --tint ${set.roles.tint}, --ink ${set.roles.ink}. `
        + `${failing} of ${set.pairs.length} pairs fail, and ${set.fallbacks.length} roles fell back.`,
    );
    const custom = resolveColourSet({ brand: tealSun.brand, highlight: tealSun.highlight }, 'dark');
    expect(set.roles).toEqual(custom.roles);
    expect(set.fallbacks).toEqual(custom.fallbacks);
    expect(set.pairs.filter((p) => !p.pass)).toEqual([]);
  });

  it('gives Teal and sun on a light base the roles it writes by hand, value for value', () => {
    const written = getPreset('teal-sun')?.roles;
    if (!written) throw new Error('Teal and sun writes no role by hand.');
    const set = resolveColourSet({ preset: 'teal-sun' }, 'light');
    console.log(`Teal and sun on a light base: --bg ${set.roles.bg}, --surface ${set.roles.surface}, --ink ${set.roles.ink}. ${Object.keys(written).length} roles are written by hand.`);
    expect(set.roles).toMatchObject(written);
  });

  it('has the base from every preset that gives roles, as the base they were written for', () => {
    const withoutBase = COLOUR_PRESETS.filter((p) => p.roles && p.base !== 'light' && p.base !== 'dark').map((p) => p.id);
    expect(withoutBase).toEqual([]);
  });
});

// What follows proves the check above can fail, as vision.md asks of every check. The tests above are the plan's,
// as the plan gives them.
describe('a preset on a known-bad example', () => {
  it('reports the one pair that a hand-tuned role makes fail, with that pair named', () => {
    // A hand-tuned highlight that is almost the colour of the text on it. No other pair has the highlight in it, so
    // one pair fails. The preset is in the list for this test only.
    const knownBad: (typeof COLOUR_PRESETS)[number] = {
      id: 'known-bad', name: 'Known bad', brand: '#2ec4b6', highlight: '#f9d45c', base: 'light', roles: { highlight: '#0a3a3e' },
    };
    COLOUR_PRESETS.push(knownBad);
    try {
      const set = resolveColourSet({ preset: 'known-bad' }, 'light');
      expect(set.roles.highlight).toBe('#0a3a3e');
      const failing = set.pairs.filter((p) => !p.pass);
      expect(failing).toHaveLength(1);
      expect(failing[0]).toMatchObject({ fg: 'on-highlight', bg: 'highlight', min: 4.5, pass: false });
      expect(failing[0]!.ratio).toBeLessThan(4.5);
    } finally {
      COLOUR_PRESETS.splice(COLOUR_PRESETS.indexOf(knownBad), 1);
    }
    expect(getPreset('known-bad')).toBeUndefined();
  });
});
