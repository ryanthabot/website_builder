import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import type { ColourChoice } from '../../src/site/spec/design';
import { contrast, fromLch } from '../../src/site/tokens/colour';
import { COLOUR_PRESETS, resolveColourSet } from '../../src/site/tokens/presets';
import { COLOUR_ROLES, REQUIRED_PAIRS, type Role } from '../../src/site/tokens/roles';

/**
 * Issue #75. The eyebrow is small text, 0.8rem at the bold weight. `SectionHeading` and `Eyebrow` draw it on whatever
 * band a section has, in the colour of the theme's `--eyebrow-color`, and vision.md holds it to 4.5:1 on every band
 * it appears on.
 *
 * Sunlit gives the token `--action-text`, a role the verifier holds to 4.5:1 on the page, surface and tint bands. The
 * line this issue takes out of D.4 gives it to Bold as `--action-light`, a role held to 4.5:1 on the two dark bands
 * only. Bold has a dark base, so its three light bands are dark too, and there the eyebrow stands on bands that no
 * pair checks. Measured by this file before the change, under Bold on a dark base: 7 of 10 presets are under 4.5:1 on
 * one of the three bands, Teal and sun at 1.43:1 on the page, and 5,949 of 10,000 random brand colours, the lowest at
 * 3.08:1. Under Sunlit nothing is under 4.5:1.
 *
 * The check reads `--eyebrow-color` from every theme's stylesheet under src/site/themes/styles/. A stylesheet that
 * does not exist yet is read from its block in plan.md, as tests/unit/field-hint.test.ts does, and so is the theme's
 * base. It fails unless REQUIRED_PAIRS holds the role the token names to 4.5:1 on bg, surface and tint, and unless
 * that role reaches 4.5:1 there for every colour set on the theme's base. It stops on anything it cannot read, so it
 * cannot pass by overlooking a line. The dark band is not read here: that is issue #55, where the eyebrow is to take
 * `--action-light` under every theme. A section of the plan is found by its heading and a stylesheet by its file,
 * never by line number.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
const STYLES = 'src/site/themes/styles';

/** The level of a Markdown heading, or 0 for a line that is not one. */
const levelOf = (line: string): number => line.match(/^(#+) /)?.[1]?.length ?? 0;

/** One section of the plan: from a heading to the next heading of the same or a higher level. */
function section(heading: RegExp): string[] {
  const start = PLAN.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, at) => at > start && levelOf(line) >= levelOf(PLAN[start]!));
  return PLAN.slice(start, end === -1 ? undefined : end);
}

/** The fenced blocks of a section: the word after the backticks and the lines inside. */
function blocks(lines: string[]): { lang: string; body: string[] }[] {
  const out: { lang: string; body: string[] }[] = [];
  for (let at = 0; at < lines.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(lines[at]!);
    if (!open) continue;
    const body: string[] = [];
    let close = at + 1;
    for (; close < lines.length && !lines[close]!.startsWith(open[1]!); close++) body.push(lines[close]!);
    if (close === lines.length) throw new Error(`A code block of plan.md is not closed: ${lines[at]}.`);
    out.push({ lang: open[2] ?? '', body });
    at = close;
  }
  return out;
}

/**
 * A stylesheet as the repository has it: its file and, until a task makes it, the plan's own block, which is the same
 * text a builder copies.
 */
function fileOrPlan(file: string, heading: RegExp): string {
  if (existsSync(join(ROOT, file))) return readFileSync(join(ROOT, file), 'utf8');
  const found = blocks(section(heading)).filter((one) => one.lang === 'css')[0];
  if (!found) throw new Error(`plan.md gives no stylesheet under ${heading}.`);
  return `${found.body.join('\n')}\n`;
}

// ---------- Every theme that can be read ----------

/** A theme, as far as this check reads it. */
interface Theme {
  id: string;
  base: 'light' | 'dark';
  css: string;
}

/** The themes plan.md gives a stylesheet for, and the heading each is under. D.5 gives the other eight as briefs only. */
const IN_THE_PLAN: { id: string; heading: RegExp }[] = [
  { id: 'sunlit', heading: /^### D\.2 / },
  { id: 'bold', heading: /^### D\.4 / },
];

/**
 * Every theme with a stylesheet to read: each one under src/site/themes/styles/ that holds a theme's block, and each
 * one of the list above. A file a task has made is read; until then the plan's block is. base.css is in the same
 * folder and is no theme's stylesheet.
 */
function themes(): Theme[] {
  const styles = join(ROOT, STYLES);
  const files = existsSync(styles) ? readdirSync(styles).filter((name) => name.endsWith('.css')) : [];
  const ids = new Set(IN_THE_PLAN.map((one) => one.id));
  for (const name of files) {
    const id = /\[data-theme="([\w-]+)"\]/.exec(readFileSync(join(styles, name), 'utf8'))?.[1];
    if (id) ids.add(id);
  }
  const read = (file: string): string | undefined => (existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file), 'utf8') : undefined);
  return [...ids].sort().map((id) => {
    const known = IN_THE_PLAN.find((one) => one.id === id);
    const planTheme = (): string | undefined =>
      known && blocks(section(known.heading)).filter((one) => one.lang === 'ts').find((one) => one.body.includes(`  id: '${id}',`))?.body.join('\n');
    const css = read(`${STYLES}/${id}.css`) ?? (known ? fileOrPlan(`${STYLES}/${id}.css`, known.heading) : undefined);
    const theme = read(`src/site/themes/${id}.ts`) ?? planTheme();
    const base = theme && /^ {2}base: '(light|dark)',\r?$/m.exec(theme)?.[1];
    if (!css || !base) {
      throw new Error(`This check cannot read the theme "${id}": it needs ${STYLES}/${id}.css and its base, as files or as blocks of plan.md.`);
    }
    return { id, base: base as 'light' | 'dark', css };
  });
}

// ---------- What a theme gives the eyebrow ----------

/**
 * The three light bands of D.1, and the role each is filled with. A card is filled with `--surface`, so it is one of
 * them.
 */
const LIGHT_BANDS = [
  { band: 'page', fill: 'bg' },
  { band: 'surface', fill: 'surface' },
  { band: 'tint', fill: 'tint' },
] as const satisfies readonly { band: string; fill: Role }[];
type Fill = (typeof LIGHT_BANDS)[number]['fill'];

/** Whether the verifier holds a role to 4.5:1 on a light band. */
const held = (role: Role, fill: Fill): boolean => REQUIRED_PAIRS.some((rule) => rule.fg === role && rule.bg === fill && rule.min === 4.5);

/**
 * The role a theme's stylesheet gives `--eyebrow-color`. It stops on anything it cannot read: no line, more than one
 * line, or a value that is not one role. So a second line, in a rule this check does not read, cannot slip past.
 */
function eyebrowRole(theme: Theme): Role {
  const lines: string[] = [];
  postcss.parse(theme.css).walkDecls('--eyebrow-color', (decl) => {
    lines.push(decl.value.trim());
  });
  if (lines.length !== 1) throw new Error(`The stylesheet of "${theme.id}" sets --eyebrow-color ${lines.length} times, and this check reads one line.`);
  const role = /^var\(--([\w-]+)\)$/.exec(lines[0]!)?.[1];
  if (!role || !(COLOUR_ROLES as readonly string[]).includes(role)) throw new Error(`This check cannot read "${lines[0]}" as a colour role.`);
  return role as Role;
}

/** The colour the shared parts give ".ui-eyebrow": the file Task 1.6 makes, and until then the block of D.3. */
function eyebrowColourInTheParts(): string {
  const colours: string[] = [];
  postcss.parse(fileOrPlan('src/site/parts/parts.css', /^### D\.3 /)).walkRules((rule) => {
    // A selector list is read one selector at a time. No selector of the shared parts has a comma inside it, as in ":is(a, b)".
    if (!rule.selector.split(',').some((one) => one.trim() === '.ui-eyebrow')) return;
    rule.walkDecls('color', (decl) => {
      colours.push(decl.value.trim());
    });
  });
  if (colours.length !== 1) throw new Error(`The shared parts give ".ui-eyebrow" a colour ${colours.length} times, and this check reads one.`);
  return colours[0]!;
}

/** Where no pair of the verifier holds the eyebrow's role to 4.5:1 on a light band. Empty when all is well. */
function pairProblems(theme: Theme): string[] {
  const role = eyebrowRole(theme);
  return LIGHT_BANDS.filter(({ fill }) => !held(role, fill)).map(
    ({ fill }) => `"${theme.id}" gives --eyebrow-color the role --${role}, and the verifier holds no pair for --${role} on --${fill} at 4.5:1`,
  );
}

// ---------- What the eyebrow measures, on every colour set ----------

/** A colour set, resolved on one base. */
interface ColourSet {
  name: string;
  roles: Record<Role, string>;
}

const BRANDS = ['#2ec4b6', '#f49a7a', '#111827', '#facc15', '#ffffff', '#000000', '#ff00ff', '#65a30d'];

/** Every colour set on a base: each preset, and the brand colours derive.test.ts tries. */
function colourSets(base: 'light' | 'dark'): ColourSet[] {
  const choices: { name: string; choice: ColourChoice }[] = [
    ...COLOUR_PRESETS.map((preset) => ({ name: `the preset ${preset.name}`, choice: { preset: preset.id } as ColourChoice })),
    ...BRANDS.map((brand) => ({ name: `the brand colour ${brand}`, choice: { brand } as ColourChoice })),
  ];
  return choices.map((one) => ({ name: one.name, roles: resolveColourSet(one.choice, base).roles }));
}

/** The 10,000 brand colours of derive.test.ts, from its seed, so that every run and every check reads the same ones. */
function randomBrands(): string[] {
  let seed = 20261124;
  const random = (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: 10_000 }, () => fromLch({ L: 0.3 + random() * 0.6, C: random() * 0.3, H: random() * 360 }));
}

const ratioOn = (set: ColourSet, role: Role, fill: Fill): number => contrast(set.roles[role]!, set.roles[fill]!);

/** The ratios of a colour set on the three light bands, as "4.14 / 3.71 / 3.23" for page, surface and tint. */
const ratiosOf = (set: ColourSet, role: Role): string => LIGHT_BANDS.map(({ fill }) => ratioOn(set, role, fill).toFixed(2)).join(' / ');

/** What a theme's eyebrow measured over colour sets. */
interface Measurement {
  /** How many colour sets are under 4.5:1 on one of the three bands. */
  under: number;
  /** The lowest ratio of all, with the colour set and the band it was measured on. */
  lowest: { ratio: number; name: string; band: string; fg: string; bg: string };
}

function measure(theme: Theme, sets: ColourSet[]): Measurement {
  const role = eyebrowRole(theme);
  let lowest: Measurement['lowest'] = { ratio: Infinity, name: '', band: '', fg: '', bg: '' };
  let under = 0;
  for (const set of sets) {
    for (const { band, fill } of LIGHT_BANDS) {
      const ratio = ratioOn(set, role, fill);
      if (ratio < lowest.ratio) lowest = { ratio, name: set.name, band, fg: set.roles[role]!, bg: set.roles[fill]! };
    }
    if (LIGHT_BANDS.some(({ fill }) => ratioOn(set, role, fill) < 4.5)) under += 1;
  }
  return { under, lowest };
}

/** A count as a report writes it: 10000 is "10,000". */
const withCommas = (n: number): string => n.toLocaleString('en-US');

/** One line for a report: what a theme's eyebrow measured over colour sets. */
function summary(theme: Theme, howMany: number, what: string, measured: Measurement): string {
  const { lowest } = measured;
  return (
    `The eyebrow of "${theme.id}" is --${eyebrowRole(theme)}, on a ${theme.base} base. Over ${withCommas(howMany)} ${what}: `
    + `${withCommas(measured.under)} under 4.5:1 on one of the page, surface and tint bands. `
    + `The lowest is ${lowest.ratio.toFixed(2)}:1, ${lowest.fg} on ${lowest.bg} (${lowest.name}, on the ${lowest.band} band).`
  );
}

/**
 * Where the eyebrow's role is under 4.5:1 on a light band for a colour set. Empty when all is well. A failure gives
 * every colour set with its three ratios, and says which are under 4.5:1, so a report holds all that was measured.
 */
function ratioProblems(theme: Theme, sets: ColourSet[]): string[] {
  const role = eyebrowRole(theme);
  const isUnder = (set: ColourSet): boolean => LIGHT_BANDS.some(({ fill }) => ratioOn(set, role, fill) < 4.5);
  const failing = sets.filter(isUnder);
  if (!failing.length) return [];
  return [
    `On a ${theme.base} base, ${failing.length} of ${sets.length} colour sets put the eyebrow of "${theme.id}", which is --${role}, `
      + `under 4.5:1 on one of the page, surface and tint bands. Under 4.5:1: ${failing.map((set) => set.name).join(', ')}. `
      + 'Ratios on page / surface / tint:',
    ...sets.map((set) => `  ${set.name}: ${ratiosOf(set, role)}${isUnder(set) ? '' : ' (passes)'}`),
  ];
}

describe('the colour of the eyebrow', () => {
  it('is --eyebrow-color in the shared parts, the token this check reads of every theme', () => {
    expect(eyebrowColourInTheParts()).toBe('var(--eyebrow-color)');
  });

  it('is a role that the verifier holds to 4.5:1 on the page, surface and tint bands, in every theme', () => {
    expect(themes().flatMap(pairProblems)).toEqual([]);
  });

  // Each theme is measured before anything is asserted, so that a failure reports every theme and not the first one only.
  it('reaches 4.5:1 there for every preset and common brand colour, on the base of each theme', () => {
    const read = themes().map((theme) => {
      const sets = colourSets(theme.base);
      return { theme, sets, measured: measure(theme, sets), problems: ratioProblems(theme, sets) };
    });
    for (const one of read) console.log(summary(one.theme, one.sets.length, 'presets and brand colours', one.measured));
    expect(read.flatMap((one) => one.problems)).toEqual([]);
  });

  it('reaches 4.5:1 there for 10,000 random brand colours, on the base of each theme', () => {
    const read = themes().map((theme) => {
      const sets = randomBrands().map((brand) => ({ name: brand, roles: resolveColourSet({ brand }, theme.base).roles }));
      return { theme, sets, measured: measure(theme, sets) };
    });
    for (const one of read) console.log(summary(one.theme, one.sets.length, 'random brand colours', one.measured));
    const under = read.filter((one) => one.measured.under > 0);
    expect(
      under.map((one) => {
        const { lowest } = one.measured;
        return (
          `"${one.theme.id}" gives --eyebrow-color the role --${eyebrowRole(one.theme)}, on a ${one.theme.base} base: `
          + `${withCommas(one.measured.under)} of ${withCommas(one.sets.length)} random brand colours put the eyebrow under 4.5:1 `
          + `on one of the page, surface and tint bands. The lowest is ${lowest.ratio.toFixed(2)}:1, ${lowest.fg} on ${lowest.bg}, `
          + `on the ${lowest.band} band.`
        );
      }),
    ).toEqual([]);
  });
});

// What follows proves that the check can fail, as vision.md asks of every check. The fault is the line this issue
// takes out of D.4, `--eyebrow-color: var(--action-light)`. It is put into a copy of Sunlit's stylesheet, which gives
// the eyebrow another role, so the plan's own text is never touched.
describe('the same check on a stylesheet with the line of D.4 put into it', () => {
  it('reports an eyebrow in --action-light, which no pair holds on a light band, and measures it under 4.5:1', () => {
    const sunlit = themes().find((one) => one.id === 'sunlit');
    if (!sunlit) throw new Error('There is no Sunlit theme to put the fault into.');
    const css = sunlit.css.replace(/--eyebrow-color:\s*[^;]+;/, '--eyebrow-color: var(--action-light);');
    // The fault is in the copy, and nowhere else.
    expect(css).not.toBe(sunlit.css);
    const faulty: Theme = { ...sunlit, css };
    expect(pairProblems(faulty)).toEqual(
      LIGHT_BANDS.map(
        ({ fill }) => `"sunlit" gives --eyebrow-color the role --action-light, and the verifier holds no pair for --action-light on --${fill} at 4.5:1`,
      ),
    );
    // Teal and sun writes its roles by hand, so they are the same on a light base as on a dark one. This is the 1.43:1 of the issue.
    const sets = colourSets(faulty.base);
    const tealSun = sets.find((one) => one.name === 'the preset Teal and sun');
    if (!tealSun) throw new Error('There is no preset "Teal and sun" to measure.');
    expect(ratiosOf(tealSun, 'action-light')).toBe('1.43 / 1.49 / 1.32');
    expect(measure(faulty, sets).under).toBe(sets.length);
  });
});
