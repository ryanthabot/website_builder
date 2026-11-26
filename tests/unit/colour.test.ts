import { describe, expect, it } from 'vitest';
import { contrast, fromLch, hexToRgb, isHex, mix, rgbToHex, toLch } from '../../src/site/tokens/colour';
import { ALPHA_STEPS, COLOUR_ROLES, REQUIRED_PAIRS, alphaSteps, verifyColourSet, type PairResult } from '../../src/site/tokens/roles';

describe('colour maths', () => {
  it('reads and writes hex', () => {
    expect(hexToRgb('#2ec4b6')).toEqual({ r: 46, g: 196, b: 182 });
    expect(rgbToHex({ r: 46, g: 196, b: 182 })).toBe('#2ec4b6');
  });

  it('reads a colour only as "#" and six hex digits, which is how a design writes one', () => {
    expect(isHex('#2ec4b6')).toBe(true);
    expect(isHex('#2EC4B6')).toBe(true);
    for (const value of ['red', '#fff', '#2ec4b6ff', '2ec4b6', ' #2ec4b6', '', 255, null, undefined, {}]) {
      expect(isHex(value), String(value)).toBe(false);
    }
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

/** A set that passes every pair with room to spare. */
const good = {
  bg: '#fbfaf7', surface: '#ffffff', tint: '#e6f4f0', ink: '#0a3a3e', body: '#2c5b5a', muted: '#556c6b',
  action: '#2ec4b6', 'action-hover': '#45d3c6', 'on-action': '#0a3a3e', 'action-text': '#0b7a6e',
  'action-light': '#6ee7db', highlight: '#f9d45c', 'on-highlight': '#0a3a3e', dark: '#0a3a3e',
  deeper: '#062a2d', 'on-dark': '#ffffff', 'on-dark-soft': '#c9dadb', line: '#e1e8e5',
  'line-strong': '#cbd8d4', field: '#ffffff', 'input-border': '#76908a', error: '#b3261e', scrim: '#062a2d',
};

/** The same set with every light ground white, so that a contrast that is known on white can be used. */
const onWhite = { ...good, bg: '#ffffff', surface: '#ffffff', tint: '#ffffff', field: '#ffffff' };

/** The pairs of a set that fail. A set may hold anything, because it can come from outside. */
const failures = (roles: object): PairResult[] =>
  verifyColourSet(roles as Partial<Record<string, string>>).filter((r) => !r.pass);

/** What fails in a set, each pair as "ink on field at 4.5", in the order of the list. */
const failing = (roles: object): string[] => failures(roles).map((r) => `${r.fg} on ${r.bg} at ${r.min}`);

/** The pairs of one colour on the page, a card, the tint band and the field fill. */
const four = (fg: string, min: number): string[] => ['bg', 'surface', 'tint', 'field'].map((bg) => `${fg} on ${bg} at ${min}`);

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
    expect(verifyColourSet(good).filter((r) => !r.pass)).toEqual([]);
  });

  // What follows gives the check known-bad sets. Each test expects exactly the pairs it names.

  it('lists 31 pairs: how many, which, and at what minimum', () => {
    // Written out one by one, so that a pair dropped from the list, a role renamed in it or a lowered minimum
    // fails here. Typed text is --ink on the field fill, and the hint of a field is --muted on it. An error message
    // is small text, so --error is held to 4.5:1 on the tint band, as on the other grounds.
    const pair = (fg: string, bg: string, min: number) => ({ fg, bg, min });
    expect(REQUIRED_PAIRS).toHaveLength(31);
    expect(REQUIRED_PAIRS).toEqual([
      pair('ink', 'bg', 4.5), pair('ink', 'surface', 4.5), pair('ink', 'tint', 4.5), pair('ink', 'field', 4.5),
      pair('body', 'bg', 4.5), pair('body', 'surface', 4.5), pair('body', 'tint', 4.5),
      pair('muted', 'bg', 4.5), pair('muted', 'surface', 4.5), pair('muted', 'tint', 4.5), pair('muted', 'field', 4.5),
      pair('action-text', 'bg', 4.5), pair('action-text', 'surface', 4.5), pair('action-text', 'tint', 4.5),
      pair('on-action', 'action', 4.5),
      pair('on-action', 'action-hover', 4.5),
      pair('on-highlight', 'highlight', 4.5),
      pair('on-dark', 'dark', 4.5),
      pair('on-dark', 'deeper', 4.5),
      pair('on-dark-soft', 'dark', 4.5),
      pair('on-dark-soft', 'deeper', 4.5),
      pair('action-light', 'dark', 4.5),
      pair('action-light', 'deeper', 4.5),
      pair('input-border', 'bg', 3), pair('input-border', 'surface', 3), pair('input-border', 'tint', 3), pair('input-border', 'field', 3),
      pair('error', 'bg', 4.5), pair('error', 'surface', 4.5), pair('error', 'tint', 4.5), pair('error', 'field', 4.5),
    ]);
  });

  it('passes a text pair at its minimum, and fails it just under', () => {
    // #767676 is 4.54:1 on white, the nearest grey above the line, and #777777 is 4.48:1. Typed text, the hint of a
    // field and error text are held to 4.5:1 on the field fill and on the tint band too.
    expect(failing({ ...onWhite, ink: '#767676', muted: '#767676', error: '#767676' })).toEqual([]);
    expect(failing({ ...onWhite, ink: '#777777' })).toEqual(four('ink', 4.5));
    expect(failing({ ...onWhite, muted: '#777777' })).toEqual(four('muted', 4.5));
    expect(failing({ ...onWhite, error: '#777777' })).toEqual(four('error', 4.5));
  });

  it('passes the border of a field at its minimum of 3:1, and fails it just under', () => {
    // #949494 is 3.03:1 on white, the nearest grey above the line, and #959595 is 2.996:1.
    expect(failing({ ...onWhite, 'input-border': '#949494' })).toEqual([]);
    expect(failing({ ...onWhite, 'input-border': '#959595' })).toEqual(four('input-border', 3));
  });

  it('reports the one pair that fails in a set, and no other', () => {
    // Only one pair has the highlight in it. Text in the colour of the highlight fails that pair alone.
    expect(failing({ ...good, 'on-highlight': '#f9d45c' })).toEqual(['on-highlight on highlight at 4.5']);
    // The other way round: the hover colour of a button is in one pair only.
    expect(failing({ ...good, 'action-hover': '#0a3a3e' })).toEqual(['on-action on action-hover at 4.5']);
  });

  it('reports every pair that uses a role a set leaves out, each with a ratio of 0', () => {
    const { error: _error, ...withoutError } = good;
    expect(failing(withoutError)).toEqual(four('error', 4.5));
    expect(failures(withoutError).map((r) => r.ratio)).toEqual([0, 0, 0, 0]);
    // A ground that is missing fails every colour that is drawn on it.
    const { tint: _tint, ...withoutTint } = good;
    expect(failing(withoutTint)).toEqual([
      'ink on tint at 4.5', 'body on tint at 4.5', 'muted on tint at 4.5', 'action-text on tint at 4.5', 'input-border on tint at 3',
      'error on tint at 4.5',
    ]);
    const { field: _field, ...withoutField } = good;
    expect(failing(withoutField)).toEqual(['ink on field at 4.5', 'muted on field at 4.5', 'input-border on field at 3', 'error on field at 4.5']);
  });

  it('reports the same pairs for a role under another name', () => {
    // A colour set from outside may write a role as "actionText". The role it means is then missing.
    const { 'action-text': accent, ...rest } = good;
    expect(failing({ ...rest, actionText: accent })).toEqual([
      'action-text on bg at 4.5', 'action-text on surface at 4.5', 'action-text on tint at 4.5',
    ]);
  });

  it('reports a colour it cannot read as failing, with a ratio of 0 and never NaN', () => {
    // A colour of a set is "#" and six hex digits, as in a design. The check reads no other way of writing one.
    for (const value of ['red', '#fff', '2ec4b6', '#2ec4b6ff', ' #2ec4b6', '']) {
      const failed = failures({ ...good, error: value });
      expect(failed.map((r) => r.ratio), value).toEqual([0, 0, 0, 0]);
      expect(failed.map((r) => `${r.fg} on ${r.bg} at ${r.min}`), value).toEqual(four('error', 4.5));
    }
  });

  it('reports a ground it cannot read as failing, with a ratio of 0 and never NaN', () => {
    // The same values, now as the fill of a field. Every pair drawn on the field fill fails, and no other: typed
    // text, the hint, the border of the field and an error message. Each side of a pair is read on its own, so a
    // check that reads only the text colour is caught here: it gives NaN for "red", and reads "2ec4b6" as if it
    // had the "#".
    const onTheField = ['ink on field at 4.5', 'muted on field at 4.5', 'input-border on field at 3', 'error on field at 4.5'];
    for (const value of ['red', '#fff', '2ec4b6', '#2ec4b6ff', ' #2ec4b6', '', 255, null, undefined, true, {}]) {
      const failed = failures({ ...good, field: value });
      expect(failed.map((r) => r.ratio), String(value)).toEqual([0, 0, 0, 0]);
      expect(failed.map((r) => `${r.fg} on ${r.bg} at ${r.min}`), String(value)).toEqual(onTheField);
    }
  });

  it('reports a role whose value is not a string as failing, and does not throw', () => {
    for (const value of [255, null, undefined, true, {}]) {
      const failed = failures({ ...good, error: value });
      expect(failed.map((r) => r.ratio)).toEqual([0, 0, 0, 0]);
      expect(failed.map((r) => `${r.fg} on ${r.bg} at ${r.min}`)).toEqual(four('error', 4.5));
    }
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
