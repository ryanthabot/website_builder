import { describe, expect, it } from 'vitest';
import { fromLch, toLch } from '../../src/site/tokens/colour';
import { deriveColourSet } from '../../src/site/tokens/derive';

const brands = ['#2ec4b6', '#f49a7a', '#111827', '#facc15', '#ffffff', '#000000', '#ff00ff', '#65a30d'];

describe('deriveColourSet', () => {
  for (const base of ['light', 'dark'] as const) {
    it(`passes every pair for common brand colours on a ${base} base`, () => {
      for (const brand of brands) {
        const set = deriveColourSet({ brand, base });
        expect(set.pairs.filter((p) => !p.pass), `${base} ${brand}`).toEqual([]);
      }
    });
  }

  it('never changes the hue of the brand colour', () => {
    const set = deriveColourSet({ brand: '#2ec4b6', base: 'light' });
    const hue = (hex: string) => toLch(hex).H;
    const near = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b)) < 3;
    expect(near(hue(set.roles['action-text']!), hue('#2ec4b6'))).toBe(true);
    expect(near(hue(set.roles['action-light']!), hue('#2ec4b6'))).toBe(true);
  });

  it('uses the highlight it is given', () => {
    expect(deriveColourSet({ brand: '#2ec4b6', highlight: '#ffd166', base: 'light' }).roles.highlight).toBe('#ffd166');
  });

  it('says which roles fell back to a neutral', () => {
    const set = deriveColourSet({ brand: '#2ec4b6', base: 'light' });
    expect(Array.isArray(set.fallbacks)).toBe(true);
    for (const role of set.fallbacks) expect(set.roles[role]).toBeTruthy();
    // The accent text keeps the visitor's colour, so no role falls back for this brand colour.
    for (const base of ['light', 'dark'] as const) {
      expect(deriveColourSet({ brand: '#2ec4b6', base }).fallbacks, base).toEqual([]);
    }
  });

  it('is deterministic', () => {
    expect(deriveColourSet({ brand: '#b45309', base: 'light' })).toEqual(deriveColourSet({ brand: '#b45309', base: 'light' }));
  });
});

describe('deriveColourSet on random colours', () => {
  // A fixed-seed generator, so every run tests the same 10,000 colours.
  function mulberry32(seed: number) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const random = mulberry32(20261124);
  const colours = Array.from({ length: 10_000 }, () => {
    const l = 0.3 + random() * 0.6;
    const c = random() * 0.3;
    const h = random() * 360;
    return fromLch({ L: l, C: c, H: h });
  });

  it('passes every pair, or reports a fallback, for 10,000 random colours', () => {
    let fallbacks = 0;
    for (const base of ['light', 'dark'] as const) {
      for (const brand of colours) {
        const set = deriveColourSet({ brand, base });
        expect(set.pairs.filter((p) => !p.pass), `${base} ${brand}`).toEqual([]);
        fallbacks += set.fallbacks.length;
      }
    }
    console.log(`Fallbacks across 20,000 colour sets: ${fallbacks}`);
  });
});

// What follows proves the check above can fail, as vision.md asks of every check. The tests above are the plan's,
// as the plan gives them.
describe('deriveColourSet on a known-bad example', () => {
  it('names every role that falls back to a neutral, and still returns no failing pair', () => {
    // Black is a brand colour that cannot be stepped from. The first step up from it lies below the floor of 0.03,
    // so an accent colour that must step to pass cannot get there, and falls back to a neutral. Each one is named.
    const light = deriveColourSet({ brand: '#000000', base: 'light' });
    expect(light.fallbacks).toEqual(['action-light']);
    expect(light.roles['action-light']).toBe(light.roles['on-dark']);
    expect(light.pairs.filter((p) => !p.pass)).toEqual([]);

    const dark = deriveColourSet({ brand: '#000000', base: 'dark' });
    expect(dark.fallbacks).toEqual(['action-text', 'action-light']);
    expect(dark.roles['action-text']).toBe(dark.roles.ink);
    expect(dark.roles['action-light']).toBe(dark.roles['on-dark']);
    expect(dark.pairs.filter((p) => !p.pass)).toEqual([]);
  });
});
