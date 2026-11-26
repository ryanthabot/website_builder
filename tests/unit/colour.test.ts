import { describe, expect, it } from 'vitest';
import { contrast, fromLch, hexToRgb, mix, rgbToHex, toLch } from '../../src/site/tokens/colour';
import { ALPHA_STEPS, COLOUR_ROLES, REQUIRED_PAIRS, alphaSteps, verifyColourSet } from '../../src/site/tokens/roles';

describe('colour maths', () => {
  it('reads and writes hex', () => {
    expect(hexToRgb('#2ec4b6')).toEqual({ r: 46, g: 196, b: 182 });
    expect(rgbToHex({ r: 46, g: 196, b: 182 })).toBe('#2ec4b6');
  });

  it('computes WCAG contrast to two decimal places', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrast('#fbfaf7', '#0a3a3e')).toBeCloseTo(11.9, 0);
  });

  it('round-trips a colour through OKLCH within one step', () => {
    for (const hex of ['#2ec4b6', '#f9d45c', '#0a3a3e', '#b45309', '#eeeeee']) {
      const back = fromLch(toLch(hex));
      const a = hexToRgb(hex);
      const b = hexToRgb(back);
      expect(Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b))).toBeLessThanOrEqual(1);
    }
  });

  it('never leaves the sRGB colour range', () => {
    const out = fromLch({ L: 0.8, C: 0.4, H: 40 });
    for (const channel of Object.values(hexToRgb(out))) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(255);
    }
  });

  it('mixes two colours', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});

describe('colour roles', () => {
  it('checks every required pair and reports the ratio', () => {
    const roles = Object.fromEntries(COLOUR_ROLES.map((r) => [r, '#808080'])) as Record<string, string>;
    const results = verifyColourSet(roles);
    expect(results).toHaveLength(REQUIRED_PAIRS.length);
    expect(results.every((r) => r.pass)).toBe(false);
    expect(results[0]).toMatchObject({ fg: 'ink', pass: false });
    expect(typeof results[0]!.ratio).toBe('number');
  });

  it('accepts a set with room to spare', () => {
    const good = {
      bg: '#fbfaf7', surface: '#ffffff', tint: '#e6f4f0', ink: '#0a3a3e', body: '#2c5b5a', muted: '#556c6b',
      action: '#2ec4b6', 'action-hover': '#45d3c6', 'on-action': '#0a3a3e', 'action-text': '#0b7a6e',
      'action-light': '#6ee7db', highlight: '#f9d45c', 'on-highlight': '#0a3a3e', dark: '#0a3a3e',
      deeper: '#062a2d', 'on-dark': '#ffffff', 'on-dark-soft': '#c9dadb', line: '#e1e8e5',
      'line-strong': '#cbd8d4', field: '#ffffff', 'input-border': '#76908a', error: '#b3261e', scrim: '#062a2d',
    };
    expect(verifyColourSet(good).filter((r) => !r.pass)).toEqual([]);
  });

  it('writes every see-through step with two digits, so that a step is named one way', () => {
    const steps = alphaSteps();
    // The stylesheets write these two with two digits: the small shadow of a theme, the hover colour of a button.
    expect(steps['--ink-05']).toBe('color-mix(in srgb, var(--ink) 5%, transparent)');
    expect(steps['--ink-08']).toBe('color-mix(in srgb, var(--ink) 8%, transparent)');
    expect(steps['--ink-15']).toBe('color-mix(in srgb, var(--ink) 15%, transparent)');
    // No step is left out, and no name ends in a step of one digit, such as "--ink-5".
    expect(Object.keys(steps)).toHaveLength(COLOUR_ROLES.length * ALPHA_STEPS.length);
    expect(Object.keys(steps).filter((name) => /-\d$/.test(name))).toEqual([]);
  });
});
