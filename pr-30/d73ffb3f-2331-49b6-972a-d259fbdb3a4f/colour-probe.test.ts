// Task 1.4. The proof that verifyColourSet can fail, and that the two files hold what the plan says.
//
// For the report only. artifacts/ is ignored by git, so none of this is committed.
//
//   node artifacts/1.4/tools/faults.mjs
//
// This file is never run where it is. tools/faults.mjs copies it unchanged into tests/unit/ of each copy it makes under
// artifacts/1.4/faults/<name>/, beside a copy of the plan's two files and of the plan's test, and runs Vitest with the
// copy as the root of the run. So its imports go two folders up, like those of the plan's test, and this folder has the
// same place under artifacts/1.4/ as tests/unit/ has under a copy. That is how the plan's own files are run by
// tests/unit/plan-tasks-1-2-to-1-5.test.ts, and the only way here: Vitest 5.1.1 cannot resolve a relative import from a
// test file under artifacts/ while the repository is the root. In the copy called "real" the two files are the branch's
// own. In every other copy one fault is planted in the copy of roles.ts or of colour.ts, never in the branch.
//
// Why this is not in tests/unit/colour.test.ts: that file is the plan's test, with the plan's 7 tests, and the task
// changes no other file. The plan's test proves the refusal on one set only, where every role is #808080 and every
// pair is 1.00:1. This file shows each kind of failing pair refused on its own, with the pair named and its ratio.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as colour from '../../src/site/tokens/colour';
import * as roles from '../../src/site/tokens/roles';
import {
  contrast, fromLch, hexToRgb, mix, oklabToRgb, relativeLuminance, rgbToHex, rgbToOklab, toLch, type OKLCH, type RGB,
} from '../../src/site/tokens/colour';
import {
  COLOUR_ROLES, REQUIRED_PAIRS, alphaSteps, verifyColourSet, type PairResult, type Role, type Roles,
} from '../../src/site/tokens/roles';

/** The root of the repository, where plan.md and vision.md are. tools/faults.mjs names it. */
const REPO = process.env.TASK14_REPO ?? process.cwd();

/** "muted on surface" */
const pair = (fg: Role, bg: Role): string => `${fg} on ${bg}`;
const names = (results: PairResult[]): string[] => results.map((r) => pair(r.fg, r.bg));
/** One line a person can read: "muted on surface: 4.48:1, needs 4.5:1, refused". */
const said = (r: PairResult): string => `${pair(r.fg, r.bg)}: ${r.ratio.toFixed(2)}:1, needs ${r.min}:1, ${r.pass ? 'passes' : 'REFUSED'}`;
const saidAll = (results: PairResult[]): string => results.map(said).join('\n  ');

/** The pairs that are refused. */
const refused = (set: Partial<Record<string, string>>): PairResult[] => verifyColourSet(set).filter((r) => !r.pass);

/** One pair out of a result list. Throws when the pair is not there, so a dropped pair cannot pass unnoticed. */
function byPair(results: PairResult[], fg: Role, bg: Role): PairResult {
  const found = results.find((r) => r.fg === fg && r.bg === bg);
  if (!found) throw new Error(`The result has no pair ${pair(fg, bg)}.`);
  return found;
}

/** The plan's good set, read from the plan's own test file, so a typo in this file cannot change it. */
function goodFromThePlan(): Roles {
  const literal = /const good = (\{[\s\S]*?\r?\n {4}\});/.exec(readFileSync(join(REPO, 'tests/unit/colour.test.ts'), 'utf8'))?.[1];
  if (!literal) throw new Error("The plan's test has no `good` set where this expects it.");
  const good: Roles = new Function(`return (${literal});`)();
  // The plan's set is whole: one colour for each of the 23 roles.
  expect(Object.keys(good).sort()).toEqual([...COLOUR_ROLES].sort());
  return good;
}

const GOOD = goodFromThePlan();

/** The good set with some roles changed. */
const withRoles = (change: Partial<Record<string, string>>): Roles => ({ ...GOOD, ...change });

const THREE_LIGHT = ['bg', 'surface', 'tint'] as const;
const FOUR_GROUNDS = ['bg', 'surface', 'tint', 'field'] as const;

describe('what the two files hold', () => {
  it('export every name of the Produces line of Task 1.4: 13 to call or read, and 4 types', () => {
    // The names come from the plan, not from this file.
    const plan = readFileSync(join(REPO, 'plan.md'), 'utf8').split(/\r?\n/);
    const at = plan.findIndex((line) => line.startsWith('### Task 1.4: '));
    const line = plan.slice(at).find((l) => l.startsWith('**Produces:**')) ?? '';
    const named = [...line.matchAll(/`([A-Za-z_]\w*)/g)].map((m) => m[1] ?? '');
    expect(line, 'the Produces line of plan.md').not.toBe('');
    const TYPES = ['RGB', 'OKLCH', 'Role', 'PairResult'];
    expect(named).toHaveLength(17);
    const runtime = named.filter((name) => !TYPES.includes(name));
    expect(runtime).toHaveLength(13);
    // Each name that is not a type is in one of the two files.
    for (const name of runtime) {
      const where = [colour, roles].find((file) => Object.hasOwn(file, name));
      expect(where, `${name} is not exported by colour.ts or by roles.ts`).toBeDefined();
    }

    // The four types. Each line here does not compile when its type is not exported (tsconfig.probe.json runs tsc on it).
    const rgb: RGB = { r: 1, g: 2, b: 3 };
    const lch: OKLCH = { L: 0.5, C: 0.1, H: 90 };
    const role: Role = 'scrim';
    const result: PairResult = { fg: role, bg: 'bg', min: 4.5, ratio: 3, pass: false };

    // Every function is called, and each does what its name says.
    expect(hexToRgb('#2ec4b6')).toEqual({ r: 46, g: 196, b: 182 });
    expect(hexToRgb('#FFFFFF')).toEqual({ r: 255, g: 255, b: 255 });
    expect(rgbToHex(rgb)).toBe('#010203');
    // Outside the range is brought back into it, and rounded.
    expect(rgbToHex({ r: -5, g: 300, b: 127.5 })).toBe('#00ff80');
    const white = rgbToOklab(hexToRgb('#ffffff'));
    expect([white.L, white.a, white.b]).toEqual([expect.closeTo(1, 6), expect.closeTo(0, 6), expect.closeTo(0, 6)]);
    const black = rgbToOklab(hexToRgb('#000000'));
    expect([black.L, black.a, black.b]).toEqual([expect.closeTo(0, 6), expect.closeTo(0, 6), expect.closeTo(0, 6)]);
    const back = oklabToRgb({ L: 1, a: 0, b: 0 });
    expect([back.r, back.g, back.b]).toEqual([expect.closeTo(255, 6), expect.closeTo(255, 6), expect.closeTo(255, 6)]);
    // A colour read into OKLCH and written back is the same colour, to within one step.
    const again = hexToRgb(fromLch(toLch('#2ec4b6')));
    expect([again.r, again.g, again.b]).toEqual([expect.closeTo(46, 0), expect.closeTo(196, 0), expect.closeTo(182, 0)]);
    // With no chroma there is no hue, so two hues give the same grey.
    expect(fromLch({ L: lch.L, C: 0, H: lch.H })).toBe(fromLch({ L: lch.L, C: 0, H: 200 }));
    expect(relativeLuminance('#ffffff')).toBe(1);
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#808080')).toBeCloseTo(0.216, 3);
    expect(contrast('#ffffff', '#000000')).toBe(21);
    expect(contrast('#000000', '#ffffff')).toBe(21);
    expect(contrast('#808080', '#808080')).toBe(1);
    expect(mix('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mix('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    const steps = alphaSteps();
    expect(Object.keys(steps)).toHaveLength(COLOUR_ROLES.length * roles.ALPHA_STEPS.length);
    expect(steps['--ink-15']).toBe('color-mix(in srgb, var(--ink) 15%, transparent)');
    expect(steps['--scrim-90']).toBe('color-mix(in srgb, var(--scrim) 90%, transparent)');
    expect(result.ratio).toBe(3);
    expect(verifyColourSet(GOOD).every((r) => r.pass)).toBe(true);
    console.log(`EXPORTS 17 names on the Produces line of Task 1.4: ${runtime.length} are in the two files, 4 are types.`);
    console.log(`EXPORTS fromLch(toLch('#2ec4b6')) is ${fromLch(toLch('#2ec4b6'))}. `
      + `alphaSteps() makes ${Object.keys(steps).length} variables: ${COLOUR_ROLES.length} roles x ${roles.ALPHA_STEPS.length} steps.`);
  });

  it('name the 23 roles of vision.md line 112, in the same order', () => {
    const line = readFileSync(join(REPO, 'vision.md'), 'utf8').split(/\r?\n/)[111] ?? '';
    expect(line.startsWith('  - Every colour set fills the same roles:')).toBe(true);
    const named = [...line.matchAll(/`--([\w-]+)`/g)].map((m) => m[1]);
    expect(named).toEqual([...COLOUR_ROLES]);
    console.log(`ROLES ${named.length} roles, the same ${COLOUR_ROLES.length} and in the same order as vision.md line 112.`);
  });

  it('hold 29 pairs: 24 at 4.5:1 and 5 at 3:1, each between two roles, none twice', () => {
    expect(REQUIRED_PAIRS).toHaveLength(29);
    expect(REQUIRED_PAIRS.filter((p) => p.min === 4.5)).toHaveLength(24);
    expect(REQUIRED_PAIRS.filter((p) => p.min === 3).map((p) => pair(p.fg, p.bg))).toEqual([
      'input-border on bg', 'input-border on surface', 'input-border on tint', 'input-border on field', 'error on tint',
    ]);
    for (const p of REQUIRED_PAIRS) {
      expect(COLOUR_ROLES).toContain(p.fg);
      expect(COLOUR_ROLES).toContain(p.bg);
    }
    expect(new Set(REQUIRED_PAIRS.map((p) => pair(p.fg, p.bg))).size).toBe(REQUIRED_PAIRS.length);
    // The results come back in the order of the list, one for each pair.
    const results = verifyColourSet(GOOD);
    expect(results.map((r) => pair(r.fg, r.bg))).toEqual(REQUIRED_PAIRS.map((p) => pair(p.fg, p.bg)));
    expect(results.map((r) => r.min)).toEqual(REQUIRED_PAIRS.map((p) => p.min));
    console.log(`PAIRS ${REQUIRED_PAIRS.length} pairs: `
      + `${REQUIRED_PAIRS.filter((p) => p.min === 4.5).length} at 4.5:1, ${REQUIRED_PAIRS.filter((p) => p.min === 3).length} at 3:1.`);
    console.log(`GOOD the plan's good set: ${results.filter((r) => r.pass).length} of ${results.length} pairs pass. `
      + `The six lowest ratios:\n  ${[...results].sort((a, b) => a.ratio - b.ratio).slice(0, 6).map(said).join('\n  ')}`);
  });
});

describe('verifyColourSet refuses a colour set that has a failing pair', () => {
  it('text under 4.5:1: muted #777777, the 4.48:1 example of the WCAG working group', () => {
    const results = verifyColourSet(withRoles({ muted: '#777777' }));
    const failed = results.filter((r) => !r.pass);
    // Three pairs fail, all of them muted on a light band. Every other pair still passes.
    expect(names(failed)).toEqual(THREE_LIGHT.map((bg) => pair('muted', bg)));
    for (const r of failed) {
      expect(r.min).toBe(4.5);
      expect(r.ratio).toBeGreaterThan(3);
      expect(r.ratio).toBeLessThan(4.5);
    }
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    console.log(`REFUSED text under 4.5:1. Set: the good set with muted #777777. `
      + `${failed.length} of ${results.length} pairs refused.\n  ${saidAll(failed)}`);
  });

  it('a field border under 3:1: the kit\'s own #7c9690 on the tint band, 2.80:1', () => {
    const results = verifyColourSet(withRoles({ 'input-border': '#7c9690' }));
    const failed = results.filter((r) => !r.pass);
    // One pair fails. The same border is fine on the page, on a card and on a field, so only the tint band refuses it.
    expect(names(failed)).toEqual(['input-border on tint']);
    expect(byPair(results, 'input-border', 'tint').ratio).toBeCloseTo(2.8, 2);
    for (const bg of ['bg', 'surface', 'field'] as const) {
      const r = byPair(results, 'input-border', bg);
      expect(r.pass, bg).toBe(true);
      expect(r.ratio, bg).toBeGreaterThan(3);
    }
    console.log(`REFUSED a field border under 3:1. Set: the good set with input-border #7c9690 (the kit's border). `
      + `${failed.length} of ${results.length} pairs refused.\n  ${saidAll(failed)}\n  `
      + `the same border elsewhere: ${FOUR_GROUNDS.filter((bg) => bg !== 'tint').map((bg) => said(byPair(results, 'input-border', bg))).join('; ')}`);
  });

  it('gives the plan\'s own four numbers for its darker border #76908a: 3.28, 3.43, 3.03 and 3.43', () => {
    // plan.md, Appendix C.4: "The darker border gives 3.28, 3.43, 3.03 and 3.43 on page, surface, tint and field."
    const results = verifyColourSet(GOOD);
    expect(results.filter((r) => !r.pass)).toEqual([]);
    expect(FOUR_GROUNDS.map((bg) => byPair(results, 'input-border', bg).ratio.toFixed(2)))
      .toEqual(['3.28', '3.43', '3.03', '3.43']);
  });

  it('does not swap the two minima: text between 3:1 and 4.5:1 fails, a border above 3:1 passes', () => {
    // A border at 3.03:1 passes, and would fail a 4.5:1 rule.
    const border = byPair(verifyColourSet(GOOD), 'input-border', 'tint');
    expect(border.pass).toBe(true);
    expect(border.ratio).toBeLessThan(4.5);
    // Text at 4.48:1 fails, and would pass a 3:1 rule.
    const text = byPair(verifyColourSet(withRoles({ muted: '#777777' })), 'muted', 'surface');
    expect(text.pass).toBe(false);
    expect(text.ratio).toBeGreaterThan(3);
    console.log(`MINIMA the two minima are not swapped: ${said(border)}; ${said(text)}.`);
  });

  it('one pair only: white text on the highlight. It is refused, and it is the only pair refused', () => {
    const results = verifyColourSet(withRoles({ 'on-highlight': '#ffffff' }));
    const failed = results.filter((r) => !r.pass);
    expect(failed).toHaveLength(1);
    expect(names(failed)).toEqual(['on-highlight on highlight']);
    console.log(`REFUSED one pair only. Set: the good set with on-highlight #ffffff. `
      + `${failed.length} of ${results.length} pairs refused.\n  ${saidAll(failed)}`);
  });

  it('the plan\'s own bad set, where every role is #808080: every pair, at 1.00:1', () => {
    const failed = refused(Object.fromEntries(COLOUR_ROLES.map((r) => [r, '#808080'])));
    expect(failed).toHaveLength(REQUIRED_PAIRS.length);
    expect(failed.every((r) => r.ratio === 1)).toBe(true);
    console.log(`REFUSED the plan's own bad set (every role #808080): ${failed.length} of ${REQUIRED_PAIRS.length} pairs refused, `
      + `each at 1.00:1.`);
  });

  it('fails closed: a role that is missing, empty or unreadable is refused, never passed', () => {
    const missing: Partial<Record<string, string>> = { ...GOOD };
    delete missing.muted;
    const noMuted = refused(missing);
    expect(names(noMuted)).toEqual(THREE_LIGHT.map((bg) => pair('muted', bg)));
    expect(noMuted.every((r) => r.ratio === 0 && r.pass === false)).toBe(true);
    expect(refused(withRoles({ muted: '' }))).toHaveLength(3);
    const unreadable = refused(withRoles({ muted: 'red' }));
    expect(names(unreadable)).toEqual(THREE_LIGHT.map((bg) => pair('muted', bg)));
    expect(unreadable.every((r) => Number.isNaN(r.ratio) && r.pass === false)).toBe(true);
    const nothing = refused({});
    expect(nothing).toHaveLength(REQUIRED_PAIRS.length);
    expect(nothing.every((r) => r.pass === false)).toBe(true);
    console.log(`CLOSED a missing muted: ${noMuted.length} pairs refused, at ratio 0. "red" as muted: ${unreadable.length} pairs `
      + `refused, the ratio being not a number. An empty set: ${nothing.length} of ${REQUIRED_PAIRS.length} pairs refused.`);
  });

  it('refuses error text on the tint band only under 3:1. That is the plan\'s rule, and it is looser than 4.5:1 for text', () => {
    // Of the five pairs at 3:1, four are the field border's. This is the fifth, and the only text pair the plan holds
    // to less than 4.5:1. This test states what the plan's code does. It is in the report as an observation.
    expect(byPair(verifyColourSet(GOOD), 'error', 'tint').min).toBe(3);
    for (const bg of ['bg', 'surface', 'field'] as const) expect(byPair(verifyColourSet(GOOD), 'error', bg).min).toBe(4.5);
    // The lightest grey that still passes every pair as the error colour.
    let lightest = '';
    for (let g = 0; g <= 255; g++) {
      const error = `#${g.toString(16).padStart(2, '0').repeat(3)}`;
      if (refused(withRoles({ error })).length === 0) lightest = error;
    }
    expect(lightest).toBe('#737373');
    const results = verifyColourSet(withRoles({ error: lightest }));
    const failed = results.filter((r) => !r.pass);
    expect(failed).toEqual([]);
    const onTint = byPair(results, 'error', 'tint');
    expect(onTint.ratio).toBeGreaterThan(3);
    expect(onTint.ratio).toBeLessThan(4.5);
    console.log(`OBSERVATION --error on the tint band is held to 3:1. The lightest grey that passes every pair as --error is `
      + `${lightest}: ${failed.length} of ${results.length} pairs refused, with ${said(onTint)}. `
      + `vision.md line 114 asks 4.5:1 for text.`);
  });
});
