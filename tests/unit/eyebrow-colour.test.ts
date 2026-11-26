import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type Declaration, type Root } from 'postcss';
import { describe, expect, it } from 'vitest';
import type { ColourChoice } from '../../src/site/spec/design';
import { contrast, fromLch } from '../../src/site/tokens/colour';
import { COLOUR_PRESETS, resolveColourSet } from '../../src/site/tokens/presets';
import { COLOUR_ROLES, REQUIRED_PAIRS, type Role } from '../../src/site/tokens/roles';

/**
 * Issue #75. The eyebrow is small text, 0.8rem at the bold weight. `SectionHeading` and `Eyebrow` draw it on whatever
 * band a section has, on the three light bands in the colour of the theme's `--eyebrow-color`, and vision.md holds it
 * to 4.5:1 on every band it appears on.
 *
 * D.4 first gave the token to Bold as `--action-light`, a role the verifier holds to 4.5:1 on the two dark bands only.
 * Bold has a dark base, so its three light bands are dark too, and there the eyebrow stood on bands that no pair
 * checked. Measured by this file before the change, under Bold on a dark base: 7 of 10 presets were under 4.5:1 on
 * one of the three bands, Teal and sun at 1.43:1 on the page, and 5,949 of 10,000 random brand colours, the lowest at
 * 3.08:1. Sunlit and Bold now both give it `--action-text`, which is held to 4.5:1 there.
 *
 * The check reads `--eyebrow-color` from every theme's stylesheet under src/site/themes/styles/. A stylesheet that
 * does not exist yet is read from its block in plan.md, as tests/unit/field-hint.test.ts does. It passes only when
 * REQUIRED_PAIRS holds the role the token names to 4.5:1 on bg, surface and tint. It also measures that role on those
 * three bands, on both bases, for every preset and for the 10,000 random brand colours of derive.test.ts. It stops on
 * anything it cannot read, so it cannot pass by overlooking a line. A section of the plan is found by its heading and a
 * stylesheet by its file, never by line number.
 *
 * Issue #81. That reads the token, and the token is the eyebrow's colour on the three light bands only. D.3 gave the
 * eyebrow no colour of its own on the dark band, so there it was `--action-text` on `--dark` and on `--deeper`, where
 * no pair holds it. Measured by this file before the change: under Sunlit 18 of 18 presets and brand colours were under
 * 4.5:1, the lowest at 1.15:1, and 10,000 of 10,000 random brand colours; under Bold, Teal and sun at 2.38:1. D.3 now
 * gives the eyebrow `--action-light` on the dark band, and keeps `--eyebrow-color` in a card on that band, which is
 * drawn on `--card-bg`.
 *
 * So the last part of this file reads, from the stylesheets of a page through the cascade, which role the eyebrow is
 * drawn in on the dark band and which role fills what it is drawn on: in a section on the band, in a footer on it, and
 * in a card in such a section. It reads them as tests/unit/field-hint.test.ts reads a hint, and holds each pair the
 * way it holds the three light bands.
 *
 * Issue #84. Teal and sun wrote all 23 of its roles by hand for a light base, and they were used on a dark base too,
 * which is where its rows in the two measurements above come from. On a dark base its set is now worked out from its
 * brand and highlight. So in the known-bad examples below, the rows that were read under Bold on a dark base pin
 * Plum where they pinned Teal and sun, and on the dark band under Bold nothing measures under 4.5:1.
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

type Base = 'light' | 'dark';
const BASES: readonly Base[] = ['light', 'dark'];

/** A theme, as far as this check reads it. */
interface Theme {
  id: string;
  base: Base;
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
  const out = [...ids].sort().map((id) => {
    const known = IN_THE_PLAN.find((one) => one.id === id);
    const planTheme = (): string | undefined =>
      known && blocks(section(known.heading)).filter((one) => one.lang === 'ts').find((one) => one.body.includes(`  id: '${id}',`))?.body.join('\n');
    const css = read(`${STYLES}/${id}.css`) ?? (known ? fileOrPlan(`${STYLES}/${id}.css`, known.heading) : undefined);
    const theme = read(`src/site/themes/${id}.ts`) ?? planTheme();
    const base = theme && /^ {2}base: '(light|dark)',\r?$/m.exec(theme)?.[1];
    if (!css || !base) {
      throw new Error(`This check cannot read the theme "${id}": it needs ${STYLES}/${id}.css and its base, as files or as blocks of plan.md.`);
    }
    return { id, base: base as Base, css };
  });
  if (!out.length) throw new Error('No theme has a stylesheet this check can read, so the eyebrow of no theme was read.');
  return out;
}

// ---------- The role a theme gives the eyebrow ----------

/** A band, and the role it is filled with. */
interface Ground {
  band: string;
  fill: Role;
}

/**
 * The three light bands of D.1, and the role each is filled with. A card is filled with `--surface`, so it is one of
 * them.
 */
const LIGHT_BANDS: readonly Ground[] = [
  { band: 'page', fill: 'bg' },
  { band: 'surface', fill: 'surface' },
  { band: 'tint', fill: 'tint' },
];

/** Whether the verifier holds a role to 4.5:1 on a band. */
const held = (role: Role, fill: Role): boolean => REQUIRED_PAIRS.some((rule) => rule.fg === role && rule.bg === fill && rule.min === 4.5);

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

/** The themes grouped by the role they give the eyebrow, so that a role is measured once: what to call it, and the role. */
function eyebrowRoles(): { label: string; role: Role }[] {
  const groups = new Map<Role, string[]>();
  for (const theme of themes()) {
    const role = eyebrowRole(theme);
    groups.set(role, [...(groups.get(role) ?? []), `"${theme.id}"`]);
  }
  return [...groups].map(([role, ids]) => ({ label: `The eyebrow of ${ids.join(' and ')}`, role }));
}

// ---------- What a role measures, on bands and colour sets ----------

/** A colour set, resolved on one base. */
interface ColourSet {
  name: string;
  roles: Record<Role, string>;
}

const BRANDS = ['#2ec4b6', '#f49a7a', '#111827', '#facc15', '#ffffff', '#000000', '#ff00ff', '#65a30d'];

/** Every colour set on a base: each preset, and the brand colours derive.test.ts tries. */
function colourSets(base: Base): ColourSet[] {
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

/** Those brand colours resolved on a base. They are worked out once for each base, and kept. */
const randomOn = (() => {
  let sets: Record<Base, ColourSet[]> | undefined;
  return (base: Base): ColourSet[] => {
    sets ??= {
      light: randomBrands().map((brand) => ({ name: brand, roles: resolveColourSet({ brand }, 'light').roles })),
      dark: randomBrands().map((brand) => ({ name: brand, roles: resolveColourSet({ brand }, 'dark').roles })),
    };
    return sets[base];
  };
})();

/** What a role measured over colour sets, on the bands it is read on. */
interface Measurement {
  /** How many colour sets are under 4.5:1 on one of the bands. */
  under: number;
  /** The lowest ratio of all, with the colour set and the band it was measured on. */
  lowest: { ratio: number; name: string; ground: Ground; fg: string; bg: string };
}

function measure(sets: ColourSet[], role: Role, grounds: readonly Ground[]): Measurement {
  if (!sets.length) throw new Error('Nothing can be measured: no colour set was given.');
  const ratio = (set: ColourSet, fill: Role): number => contrast(set.roles[role]!, set.roles[fill]!);
  let lowest: Measurement['lowest'] | undefined;
  let under = 0;
  for (const set of sets) {
    for (const ground of grounds) {
      const r = ratio(set, ground.fill);
      if (!lowest || r < lowest.ratio) lowest = { ratio: r, name: set.name, ground, fg: set.roles[role]!, bg: set.roles[ground.fill]! };
    }
    if (grounds.some((ground) => ratio(set, ground.fill) < 4.5)) under += 1;
  }
  return { under, lowest: lowest! };
}

/** A count as a report writes it: 10000 is "10,000". */
const withCommas = (n: number): string => n.toLocaleString('en-US');

const bandsOf = (grounds: readonly Ground[]): string => grounds.map((ground) => ground.band).join(' / ');

/** The ratios of a colour set on bands, as "4.14 / 3.71 / 3.23". */
const ratiosOn = (set: ColourSet, role: Role, grounds: readonly Ground[]): string =>
  grounds.map((ground) => contrast(set.roles[role]!, set.roles[ground.fill]!).toFixed(2)).join(' / ');

/** One line for a report: what a role measured over colour sets on a base. */
function line(label: string, base: Base, measured: Measurement, howMany: number, what: string, grounds: readonly Ground[]): string {
  const { lowest } = measured;
  return (
    `${label}, on a ${base} base. Over ${withCommas(howMany)} ${what}: ${withCommas(measured.under)} under 4.5:1 on one of these bands: `
    + `${bandsOf(grounds)}. The lowest is ${lowest.ratio.toFixed(2)}:1, ${lowest.fg} on ${lowest.bg} (${lowest.name}, on the ${lowest.ground.band} band).`
  );
}

/**
 * Where a role is under 4.5:1 on a band for a colour set. Empty when all is well. A failure gives every colour set
 * with its ratios, and says which are under 4.5:1, so a report holds all that was measured. For a sweep of many colour
 * sets, the line above is the failure instead.
 */
function problems(label: string, base: Base, sets: ColourSet[], role: Role, grounds: readonly Ground[]): string[] {
  const isUnder = (set: ColourSet): boolean => grounds.some((ground) => contrast(set.roles[role]!, set.roles[ground.fill]!) < 4.5);
  const failing = sets.filter(isUnder);
  if (!failing.length) return [];
  return [
    `${label}, which is --${role}, on a ${base} base: ${withCommas(failing.length)} of ${withCommas(sets.length)} colour sets put it under 4.5:1 `
      + `on one of these bands: ${bandsOf(grounds)}. Under 4.5:1: ${failing.map((set) => set.name).join(', ')}. Ratios on ${bandsOf(grounds)}:`,
    ...sets.map((set) => `  ${set.name}: ${ratiosOn(set, role, grounds)}${isUnder(set) ? '' : ' (passes)'}`),
  ];
}

// ---------- The eyebrow on the dark band, as the stylesheets draw it ----------

/** The stylesheet of the shared parts: the file Task 1.6 makes, and until then the block of D.3. */
const partsCss = (): string => fileOrPlan('src/site/parts/parts.css', /^### D\.3 /);

/**
 * The stylesheets that draw the eyebrow, parsed, in the order F.5 stacks them: the theme, the base and the shared
 * parts. No stylesheet of a layout is among them, so the eyebrow is read as the shared parts alone draw it. The
 * shared parts are given as text, so that a scratch copy can be read in their place.
 */
function sheetsOf(theme: Theme, parts: string): Root[] {
  const base = fileOrPlan('src/site/themes/styles/base.css', /^### D\.1 /);
  return [postcss.parse(theme.css), postcss.parse(base), postcss.parse(parts)];
}

/** An element of a page as a selector sees it: its tag, its classes, its attributes and the element above it. */
type El = { tag: string; classes: string[]; attrs?: Record<string, string>; parent?: El };

/**
 * Where an eyebrow stands on the dark band, as the shared parts are put together: in a section on the band, in a
 * footer on it, and in a card in such a section. What fills each place is read from the stylesheets every time, and
 * is not taken from here.
 */
const PLACES = ['a section on the dark band', 'a footer on the dark band', 'a card on the dark band'] as const;
type Place = (typeof PLACES)[number];

/** The eyebrow as `SectionHeading` draws it, in the container of a section on the dark band or of a footer on it, or in a card in that container. */
function eyebrowIn(theme: Theme, place: Place): El {
  const html: El = { tag: 'html', classes: [], attrs: { 'data-theme': theme.id } };
  const body: El = { tag: 'body', classes: [], parent: html };
  const main: El = { tag: 'main', classes: [], parent: body };
  const footer = place === 'a footer on the dark band';
  const band: El = { tag: footer ? 'footer' : 'section', classes: ['ui-band-dark'], attrs: { 'data-band': 'dark' }, parent: footer ? body : main };
  const container: El = { tag: 'div', classes: ['ui-container'], parent: band };
  const card: El = place === 'a card on the dark band' ? { tag: 'div', classes: ['ui-card'], parent: container } : container;
  const heading: El = { tag: 'div', classes: ['ui-section-heading'], parent: card };
  return { tag: 'p', classes: ['ui-eyebrow'], parent: heading };
}

/** One compound of a selector, such as "footer.ui-band-dark" or `[data-theme="bold"]`. */
interface Compound {
  tag: string | null;
  classes: string[];
  attrs: [name: string, value: string | null][];
  /** The pseudo-classes that wait for a state, such as "hover". ":root" is read as one, and it matches the html element. */
  states: string[];
  /** The pseudo-element, such as "placeholder", or none. */
  pseudo: string;
  /** What follows is a child of what this compound matches, and not any element below it. */
  child: boolean;
}

const PART = /(\*|[a-zA-Z][\w-]*)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|::([\w-]+)|:([\w-]+)/y;

/**
 * One selector as its compounds, from left to right. The stylesheets of a theme, of the base and of the shared parts
 * write a selector with a tag, a class, an attribute, a pseudo-class, and a space or ">" between compounds. Anything
 * else stops the check, so a selector it cannot read is never passed over as one that does not match.
 */
function selectorOf(selector: string): Compound[] {
  const text = selector.trim();
  if (/[()~+#]/.test(text)) throw new Error(`This check cannot read the selector "${text}".`);
  const out: Compound[] = [];
  let child = false;
  for (const word of text.split(/\s+/)) {
    if (word === '>') {
      child = true;
      continue;
    }
    const one: Compound = { tag: null, classes: [], attrs: [], states: [], pseudo: '', child };
    child = false;
    let at = 0;
    while (at < word.length) {
      PART.lastIndex = at;
      const found = PART.exec(word);
      if (!found) throw new Error(`This check cannot read the selector "${text}".`);
      if (found[1]) one.tag = found[1];
      else if (found[2]) one.classes.push(found[2]);
      else if (found[3]) one.attrs.push([found[3], found[4] ?? null]);
      else if (found[5]) one.pseudo = found[5];
      else if (found[6]) one.states.push(found[6]);
      at += found[0].length;
    }
    out.push(one);
  }
  return out;
}

/** The specificity of a selector: its classes, attributes and pseudo-classes, then its tags and pseudo-elements. No rule here has an id. */
type Weight = [number, number];
const weightOf = (selector: Compound[]): Weight => selector.reduce(
  ([classes, tags], one): Weight => [
    classes + one.classes.length + one.attrs.length + one.states.length,
    tags + (one.tag && one.tag !== '*' ? 1 : 0) + (one.pseudo ? 1 : 0),
  ],
  [0, 0],
);

/**
 * Whether a compound matches an element. A rule that waits for a state does not hold for an element at rest, unless
 * `states` reads it as one that holds. A rule that selects a pseudo-element selects no element.
 */
function fits(one: Compound, el: El | undefined, states: boolean): boolean {
  if (!el || one.pseudo) return false;
  if (one.tag && one.tag !== '*' && one.tag !== el.tag) return false;
  if (one.classes.some((name) => !el.classes.includes(name))) return false;
  if (one.attrs.some(([name, value]) => !(name in (el.attrs ?? {})) || (value !== null && el.attrs?.[name] !== value))) return false;
  return states || one.states.every((state) => state === 'root' && el.tag === 'html');
}

/** Whether a selector matches an element: its last compound matches the element, and each one to the left an element above it, in order. */
function matches(selector: Compound[], el: El, states = false): boolean {
  if (!fits(selector.at(-1)!, el, states)) return false;
  let node: El | undefined = el;
  for (let at = selector.length - 2; at >= 0; at--) {
    const one = selector[at]!;
    // What the compound to the right matched. With nothing left above it, the selector does not match.
    if (!node) return false;
    if (one.child) {
      node = node.parent;
      if (!fits(one, node, states)) return false;
    } else {
      for (node = node.parent; node && !fits(one, node, states); node = node.parent);
      if (!node) return false;
    }
  }
  return true;
}

/** A rule that selects an element, and where it stands in the cascade. */
interface Matched {
  selector: string;
  /** The states the rule waits for, such as "hover". Empty for a rule that holds at rest. */
  states: string[];
  /** The at-rule the rule is inside, such as "@media (min-width: 880px)", or none. */
  inside: string;
  weight: Weight;
  order: number;
  decls: Declaration[];
}

/** The rules that select an element, weakest first. `states` reads a rule that waits for a state as one that holds. */
function rulesFor(sheets: Root[], el: El, states = false): Matched[] {
  const out: Matched[] = [];
  for (const root of sheets) {
    root.walkRules((rule) => {
      // A selector list is read one selector at a time. No selector has parentheses, so no comma is inside one.
      for (const text of rule.selector.split(',')) {
        const selector = selectorOf(text);
        if (!matches(selector, el, states)) continue;
        const at = rule.parent?.type === 'atrule' ? rule.parent : undefined;
        out.push({
          selector: text.trim(),
          states: selector.flatMap((one) => one.states).filter((state) => state !== 'root'),
          inside: at ? `@${at.name} ${at.params}` : '',
          weight: weightOf(selector),
          order: out.length,
          decls: rule.nodes.filter((node): node is Declaration => node.type === 'decl'),
        });
      }
    });
  }
  return out.sort((a, b) => a.weight[0] - b.weight[0] || a.weight[1] - b.weight[1] || a.order - b.order);
}

/** The declaration that wins for a property, among rules sorted weakest first. */
function winner(rules: Matched[], props: string[]): Declaration | undefined {
  let best: Declaration | undefined;
  for (const rule of rules) {
    for (const decl of rule.decls) {
      if (props.includes(decl.prop) && (!best || decl.important || !best.important)) best = decl;
    }
  }
  return best;
}

/** The declarations that could change a colour or what it is drawn on. */
const COLOUR_LIKE = /^(color|background|background-color|opacity)$/;

/**
 * A rule that waits for a state, or that sits inside an at-rule, may hold a colour this check would not see. The
 * check stops on one that touches a colour, rather than read past it.
 */
function refuseWhatItCannotRead(sheets: Root[], el: El): void {
  for (const rule of rulesFor(sheets, el, true)) {
    if (!rule.states.length && !rule.inside) continue;
    const colours = rule.decls.filter((decl) => COLOUR_LIKE.test(decl.prop));
    if (colours.length) {
      throw new Error(`This check cannot read "${rule.inside ? `${rule.inside} ` : ''}${rule.selector}", which changes ${colours.map((one) => one.prop).join(', ')}.`);
    }
  }
}

/**
 * The role a colour is written as: a role itself, the theme's `--eyebrow-color`, which `eyebrowRole` reads, or
 * another token of the theme, such as `--card-bg`, that names a role. Anything else, such as a see-through step or a
 * raw colour, stops the check.
 */
function roleOf(theme: Theme, value: string, seen: string[] = []): Role {
  const text = value.trim();
  const name = /^var\(--([\w-]+)\)$/.exec(text)?.[1];
  if (name === 'eyebrow-color') return eyebrowRole(theme);
  if (!name) throw new Error(`This check cannot read "${text}" as a colour role.`);
  if ((COLOUR_ROLES as readonly string[]).includes(name)) return name as Role;
  // Another token of the theme. Its stylesheet sets it once, as a role or as another token.
  if (seen.includes(name)) throw new Error(`"--${name}" of "${theme.id}" is defined by way of itself.`);
  const values: string[] = [];
  postcss.parse(theme.css).walkDecls(`--${name}`, (decl) => {
    values.push(decl.value.trim());
  });
  if (values.length !== 1) throw new Error(`The stylesheet of "${theme.id}" sets --${name} ${values.length} times, and this check reads one line.`);
  return roleOf(theme, values[0]!, [...seen, name]);
}

/** The role an element is drawn on. The eyebrow fills nothing, so it is read on the nearest element behind it that fills something. */
function fillOf(sheets: Root[], theme: Theme, el: El): Role {
  for (let node: El | undefined = el; node; node = node.parent) {
    refuseWhatItCannotRead(sheets, node);
    const own = winner(rulesFor(sheets, node), ['background', 'background-color']);
    if (own && !/^(transparent|none)$/.test(own.value.trim())) return roleOf(theme, own.value);
  }
  throw new Error('This check cannot read what the eyebrow is drawn on: nothing behind it has a fill.');
}

/** What the stylesheets say of the eyebrow in one place: the role of its text, and the role of what it is drawn on. */
interface Reading {
  theme: Theme;
  place: Place;
  ink: Role;
  fill: Role;
}

/** One theme's eyebrow in one place, read from the stylesheets of a page. `parts` stands in for the shared parts, as a scratch copy with a fault in it. */
function readEyebrow(theme: Theme, place: Place, parts = partsCss()): Reading {
  const sheets = sheetsOf(theme, parts);
  const el = eyebrowIn(theme, place);
  refuseWhatItCannotRead(sheets, el);
  const colour = winner(rulesFor(sheets, el), ['color']);
  if (!colour) throw new Error(`Nothing in the stylesheets gives the eyebrow a colour in ${place}, under "${theme.id}".`);
  return { theme, place, ink: roleOf(theme, colour.value), fill: fillOf(sheets, theme, el) };
}

/** Every reading: each theme's eyebrow in every place on the dark band. */
const everyReading = (parts = partsCss()): Reading[] => themes().flatMap((theme) => PLACES.map((place) => readEyebrow(theme, place, parts)));

/** Where no pair of the verifier holds what the stylesheets draw to 4.5:1. Empty when all is well. */
function darkPairProblems(found: Reading[]): string[] {
  return found
    .filter((one) => !held(one.ink, one.fill))
    .map((one) => `"${one.theme.id}" draws the eyebrow in --${one.ink} in ${one.place}, on --${one.fill}, and the verifier holds no pair for --${one.ink} on --${one.fill} at 4.5:1`);
}

/** The ground of a reading: its band, named as the runs above name it when it is one of theirs, and the role the stylesheets fill it with. */
const groundOf = (one: Reading): Ground => ({
  band: LIGHT_BANDS.find(({ fill }) => fill === one.fill)?.band ?? (one.place === 'a footer on the dark band' ? 'footer' : 'dark'),
  fill: one.fill,
});

describe('the colour of the eyebrow', () => {
  it('is --eyebrow-color in the shared parts, the token this check reads of every theme for the three light bands', () => {
    expect(eyebrowColourInTheParts()).toBe('var(--eyebrow-color)');
  });

  it('is a role that the verifier holds to 4.5:1 on the page, surface and tint bands, in every theme', () => {
    expect(themes().flatMap(pairProblems)).toEqual([]);
  });

  it('reaches 4.5:1 on those three bands for every preset and common brand colour, on both bases', () => {
    const failing = BASES.flatMap((base) =>
      eyebrowRoles().flatMap(({ label, role }) => {
        const sets = colourSets(base);
        console.log(line(label, base, measure(sets, role, LIGHT_BANDS), sets.length, 'presets and brand colours', LIGHT_BANDS));
        return problems(label, base, sets, role, LIGHT_BANDS);
      }),
    );
    expect(failing).toEqual([]);
  });

  it('reaches 4.5:1 on those three bands for 10,000 random brand colours, on both bases', () => {
    const failing = BASES.flatMap((base) =>
      eyebrowRoles().flatMap(({ label, role }) => {
        const sets = randomOn(base);
        const measured = measure(sets, role, LIGHT_BANDS);
        const said = line(label, base, measured, sets.length, 'random brand colours', LIGHT_BANDS);
        console.log(said);
        return measured.under ? [said] : [];
      }),
    );
    expect(failing).toEqual([]);
  });
});

describe('the eyebrow on the dark band, as the stylesheets draw it', () => {
  it('is a role that the verifier holds to 4.5:1 on what it is drawn on, in every theme and in every place', () => {
    const found = everyReading();
    for (const one of found) console.log(`The eyebrow of "${one.theme.id}" in ${one.place} is --${one.ink} on --${one.fill}.`);
    expect(darkPairProblems(found)).toEqual([]);
  });

  it('reaches 4.5:1 there for every preset and common brand colour, on the base of each theme', () => {
    const failing = everyReading().flatMap((one) => {
      const sets = colourSets(one.theme.base);
      const grounds = [groundOf(one)];
      const label = `The eyebrow of "${one.theme.id}" in ${one.place}`;
      console.log(line(label, one.theme.base, measure(sets, one.ink, grounds), sets.length, 'presets and brand colours', grounds));
      return problems(label, one.theme.base, sets, one.ink, grounds);
    });
    expect(failing).toEqual([]);
  });

  it('reaches 4.5:1 there for 10,000 random brand colours, on the base of each theme', () => {
    const failing = everyReading().flatMap((one) => {
      const sets = randomOn(one.theme.base);
      const grounds = [groundOf(one)];
      const measured = measure(sets, one.ink, grounds);
      const said = line(`The eyebrow of "${one.theme.id}" in ${one.place}`, one.theme.base, measured, sets.length, 'random brand colours', grounds);
      console.log(said);
      // A sweep of many colour sets is reported by its line, and not by a list of every colour set.
      return measured.under ? [said] : [];
    });
    expect(failing).toEqual([]);
  });
});

// What follows proves that the checks can fail, as vision.md asks of every check. Each fault is put into a scratch
// copy of a stylesheet, so the plan's own text is never touched.

/** A copy of a stylesheet without the one-line rule whose start matches `rule`. It stops when nothing was taken out, so a fault that was not planted is never passed off as one. */
function withoutTheRule(css: string, rule: RegExp): string {
  const out = css.replace(new RegExp(`^${rule.source}[^\\n]*\\n`, 'm'), '');
  if (out === css) throw new Error(`Nothing was taken out: the stylesheet has no rule that matches ${rule}.`);
  return out;
}

/** How a reading names its pair: "action-light on dark". */
const pairOf = (one: Reading): string => `${one.ink} on ${one.fill}`;

// The fault is the line D.4 gave Bold before issue #75, `--eyebrow-color: var(--action-light)`. It is put into a
// scratch copy of Bold's stylesheet, which is its block of plan.md until Task 1.14 makes the file.
describe("the same check on a scratch copy of Bold's stylesheet with the old line of D.4 put into it", () => {
  it('fails, naming the theme and the role, and measures the eyebrow under 4.5:1', () => {
    const bold = themes().find((one) => one.id === 'bold');
    if (!bold) throw new Error('There is no Bold theme to put the fault into.');
    const css = bold.css.replace(/--eyebrow-color:\s*[^;]+;/, '--eyebrow-color: var(--action-light);');
    // The fault is in the copy, and nowhere else.
    expect(css).not.toBe(bold.css);
    const faulty: Theme = { ...bold, css };

    expect(pairProblems(faulty)).toEqual(
      LIGHT_BANDS.map(
        ({ fill }) => `"bold" gives --eyebrow-color the role --action-light, and the verifier holds no pair for --action-light on --${fill} at 4.5:1`,
      ),
    );

    // Measured on the base of Bold. Plum is one of the presets under 4.5:1, at 4.14 / 3.71 / 3.23: none of its roles
    // is written by hand, and --action-light is held to 4.5:1 on the two dark bands only, which are darker than the
    // three bands of a dark base. The first line of the failure is not pinned word for word: it lists every colour set
    // that is under 4.5:1, and that list follows the presets the repository has.
    const reported = problems('The eyebrow of "bold"', faulty.base, colourSets(faulty.base), 'action-light', LIGHT_BANDS);
    expect(reported[0]).toMatch(/^The eyebrow of "bold", which is --action-light, on a dark base: [1-9]\d* of \d+ colour sets put it under 4\.5:1 /);
    expect(reported).toContain('  the preset Plum: 4.14 / 3.71 / 3.23');
  });
});

// The faults are the two rules D.3 gives the eyebrow on the dark band, each taken out of a scratch copy of the
// stylesheet of the shared parts. Without the first, the eyebrow is `--action-text` on the dark band and in a footer
// on it: the stylesheet before issue #81. Without the second, a card on the dark band keeps the colour of the band.
describe('the same check on a scratch copy of the shared parts with a rule of the dark band taken out', () => {
  const onTheBand = /^\.ui-band-dark \.ui-eyebrow \{/;
  const inACard = /^\.ui-band-dark \.ui-card \.ui-eyebrow \{/;

  it('fails as it did before issue #81, naming the theme and the roles, and measures the eyebrow under 4.5:1', () => {
    const before = withoutTheRule(withoutTheRule(partsCss(), onTheBand), inACard);
    const found = everyReading(before);
    // The eyebrow in a card passes: there it is drawn on --card-bg, where --action-text is held.
    expect(found.map(pairOf)).toEqual(['action-text on dark', 'action-text on deeper', 'action-text on surface', 'action-text on dark', 'action-text on deeper', 'action-text on surface']);
    const unheld = (theme: string, place: Place, fill: Role): string =>
      `"${theme}" draws the eyebrow in --action-text in ${place}, on --${fill}, and the verifier holds no pair for --action-text on --${fill} at 4.5:1`;
    expect(darkPairProblems(found)).toEqual([
      unheld('bold', 'a section on the dark band', 'dark'),
      unheld('bold', 'a footer on the dark band', 'deeper'),
      unheld('sunlit', 'a section on the dark band', 'dark'),
      unheld('sunlit', 'a footer on the dark band', 'deeper'),
    ]);

    // Measured under Sunlit, as the reproduction measured it. The first line of a failure is not pinned word for
    // word: it lists every colour set that is under 4.5:1, and that list follows the presets the repository has.
    const sunlit = found.find((one) => one.theme.id === 'sunlit' && one.place === 'a section on the dark band');
    const bold = found.find((one) => one.theme.id === 'bold' && one.place === 'a section on the dark band');
    if (!sunlit || !bold) throw new Error('There is no Sunlit and Bold to measure.');
    const sets = colourSets(sunlit.theme.base);
    expect(measure(sets, sunlit.ink, [groundOf(sunlit)]).under).toBe(sets.length);
    const reported = problems(`The eyebrow of "sunlit" in ${sunlit.place}`, sunlit.theme.base, sets, sunlit.ink, [groundOf(sunlit)]);
    expect(reported[0]).toMatch(/^The eyebrow of "sunlit" in a section on the dark band, which is --action-text, on a light base: \d+ of \d+ colour sets put it under 4\.5:1 /);
    expect(reported).toContain('  the preset Teal and sun: 2.38');
    // Under Bold nothing measures under 4.5:1. On a dark base every colour set is worked out for that base, since
    // issue #84, and --action-text on the dark band passes in each. There the fault is named by the pairs above, and by
    // nothing measured.
    const underBold = problems(`The eyebrow of "bold" in ${bold.place}`, bold.theme.base, colourSets(bold.theme.base), bold.ink, [groundOf(bold)]);
    expect(underBold).toEqual([]);
  });

  it('fails for the eyebrow in a card on the dark band, which then keeps the colour of the band', () => {
    const found = everyReading(withoutTheRule(partsCss(), inACard)).filter((one) => one.place === 'a card on the dark band');
    expect(found.map(pairOf)).toEqual(['action-light on surface', 'action-light on surface']);
    expect(darkPairProblems(found)).toEqual([
      '"bold" draws the eyebrow in --action-light in a card on the dark band, on --surface, and the verifier holds no pair for --action-light on --surface at 4.5:1',
      '"sunlit" draws the eyebrow in --action-light in a card on the dark band, on --surface, and the verifier holds no pair for --action-light on --surface at 4.5:1',
    ]);
    // Under Sunlit a light card is white, and Teal and sun draws its accent of the dark bands at 1.49:1 on it.
    const sunlit = found.find((one) => one.theme.id === 'sunlit');
    if (!sunlit) throw new Error('There is no Sunlit to measure.');
    expect(problems(`The eyebrow of "sunlit" in ${sunlit.place}`, sunlit.theme.base, colourSets(sunlit.theme.base), sunlit.ink, [groundOf(sunlit)])).toContain('  the preset Teal and sun: 1.49');
  });
});
