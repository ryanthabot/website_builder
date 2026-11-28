import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type Declaration, type Root } from 'postcss';
import { describe, expect, it } from 'vitest';
import type { ColourChoice } from '../../src/site/spec/design';
import { contrast, fromLch } from '../../src/site/tokens/colour';
import { COLOUR_PRESETS, resolveColourSet } from '../../src/site/tokens/presets';
import { COLOUR_ROLES, REQUIRED_PAIRS, type Role } from '../../src/site/tokens/roles';

/**
 * Issue #87. `SectionHeading` draws the intro of a section as ".ui-intro", and `Figure` draws the label under a
 * figure's value as ".ui-figure-label", on whatever band the section has. D.3 gave both one colour for every band:
 * the intro `--body`, and the label `--muted`. The verifier holds those two roles to 4.5:1 on the three light bands
 * only. So on the dark band the intro was `--body` on `--dark`, in a footer on that band `--body` on `--deeper`, and
 * the label `--muted` on the same two, where no pair holds them. Measured by this file before the change, under
 * Sunlit with Teal and sun: the intro at 1.63:1 and the label at 2.22:1.
 *
 * A client site draws this. The dark band is a layout's own band, and Appendix L gives it to layouts of most types.
 * The contact-1 layout of E.5, built in Stage 1, has a `SectionHeading` with an intro on the dark band, the brief
 * "Dark strip" of the trust type puts figures there, and the briefs "Cards on a dark band" put a card there.
 *
 * vision.md and issue #55 ask that every text a shared part writes uses a role meant for the band it is on:
 * `--on-dark` or `--on-dark-soft` for text on the dark band. D.3 now gives the intro and the label `--on-dark-soft`
 * there, and keeps `--body` and `--muted` in a card on that band, which is drawn on `--card-bg`.
 *
 * So this check reads, from the stylesheets of a page through the cascade, which role each of the two texts is drawn
 * in on the dark band, and which role fills what it is drawn on: in a section on the band, in a footer on it, and in a
 * card in such a section. It reads them as tests/unit/eyebrow-colour.test.ts reads the eyebrow, which had the same
 * fault in issue #81. Each pair must be one the verifier holds at 4.5:1, and must measure 4.5:1 or more for every
 * preset and brand colour and for the 10,000 random brand colours of derive.test.ts, on the base of each theme. It
 * stops on anything it cannot read, so it cannot pass by overlooking a line. A section of the plan is found by its
 * heading and a stylesheet by its file, never by line number.
 *
 * Both are small text: the intro has no size of its own and takes `--text-base`, and the label takes `--text-sm`,
 * which the two themes the plan gives a stylesheet for set at 1rem or 1.0625rem, and at 0.92rem. Large text is 24
 * pixels, or 18.66 bold, so neither is large, and each is held to 4.5:1.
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
  if (!out.length) throw new Error('No theme has a stylesheet this check can read, so no text of the parts was read on the dark band.');
  return out;
}

// ---------- The two texts, where the shared parts draw them on the dark band ----------

/** The stylesheet of the shared parts: the file Task 1.6 makes, and until then the block of D.3. */
const partsCss = (): string => fileOrPlan('src/site/parts/parts.css', /^### D\.3 /);

/**
 * The stylesheets that draw the two texts, parsed, in the order F.5 stacks them: the theme, the base and the shared
 * parts. No stylesheet of a layout is among them, so each text is read as the shared parts alone draw it. The shared
 * parts are given as text, so that a scratch copy can be read in their place.
 */
function sheetsOf(theme: Theme, parts: string): Root[] {
  const base = fileOrPlan('src/site/themes/styles/base.css', /^### D\.1 /);
  return [postcss.parse(theme.css), postcss.parse(base), postcss.parse(parts)];
}

/** An element of a page as a selector sees it: its tag, its classes, its attributes and the element above it. */
type El = { tag: string; classes: string[]; attrs?: Record<string, string>; parent?: El };

/** The two texts of the shared parts that D.3 gave one colour for every band. */
const TEXTS = ['intro', 'figure label'] as const;
type Text = (typeof TEXTS)[number];

/**
 * Where a text stands on the dark band, as the shared parts are put together: in a section on the band, in a footer
 * on it, and in a card in such a section. What fills each place is read from the stylesheets every time, and is not
 * taken from here.
 */
const PLACES = ['a section on the dark band', 'a footer on the dark band', 'a card on the dark band'] as const;
type Place = (typeof PLACES)[number];

/**
 * A text as the shared parts draw it: the intro as `SectionHeading` draws it, and a figure's label as `Figure` draws
 * it. It stands in the container of a section on the dark band or of a footer on it, or in a card in that container.
 */
function textIn(theme: Theme, text: Text, place: Place): El {
  const html: El = { tag: 'html', classes: [], attrs: { 'data-theme': theme.id } };
  const body: El = { tag: 'body', classes: [], parent: html };
  const main: El = { tag: 'main', classes: [], parent: body };
  const footer = place === 'a footer on the dark band';
  const band: El = { tag: footer ? 'footer' : 'section', classes: ['ui-band-dark'], attrs: { 'data-band': 'dark' }, parent: footer ? body : main };
  const container: El = { tag: 'div', classes: ['ui-container'], parent: band };
  const card: El = place === 'a card on the dark band' ? { tag: 'div', classes: ['ui-card'], parent: container } : container;
  if (text === 'figure label') {
    const figure: El = { tag: 'div', classes: ['ui-figure'], parent: card };
    return { tag: 'span', classes: ['ui-figure-label'], parent: figure };
  }
  const heading: El = { tag: 'div', classes: ['ui-section-heading'], parent: card };
  return { tag: 'p', classes: ['ui-intro'], parent: heading };
}

// ---------- What the cascade says of one element ----------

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
 * The role a colour is written as: a role itself, or another token of the theme, such as `--card-bg`, that names a
 * role. Anything else, such as a see-through step or a raw colour, stops the check.
 */
function roleOf(theme: Theme, value: string, seen: string[] = []): Role {
  const text = value.trim();
  const name = /^var\(--([\w-]+)\)$/.exec(text)?.[1];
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

/**
 * The role a text is drawn in: its own colour, or the one it inherits from the nearest element above it that sets
 * one. That is how a browser draws it, so it is how the check reads it.
 */
function inkOf(sheets: Root[], theme: Theme, el: El): Role {
  for (let node: El | undefined = el; node; node = node.parent) {
    refuseWhatItCannotRead(sheets, node);
    const colour = winner(rulesFor(sheets, node), ['color']);
    if (colour && colour.value.trim() !== 'inherit') return roleOf(theme, colour.value);
  }
  throw new Error('This check cannot read the colour of the text: nothing from the text up to <html> sets one.');
}

/** The role a text is drawn on. The text fills nothing, so it is read on the nearest element behind it that fills something. */
function fillOf(sheets: Root[], theme: Theme, el: El): Role {
  for (let node: El | undefined = el; node; node = node.parent) {
    refuseWhatItCannotRead(sheets, node);
    const own = winner(rulesFor(sheets, node), ['background', 'background-color']);
    if (own && !/^(transparent|none)$/.test(own.value.trim())) return roleOf(theme, own.value);
  }
  throw new Error('This check cannot read what the text is drawn on: nothing behind it has a fill.');
}

/** What the stylesheets say of one text in one place: the role of the text, and the role of what it is drawn on. */
interface Reading {
  theme: Theme;
  text: Text;
  place: Place;
  ink: Role;
  fill: Role;
}

/** One theme's text in one place, read from the stylesheets of a page. `parts` stands in for the shared parts, as a scratch copy with a fault in it. */
function readText(theme: Theme, text: Text, place: Place, parts = partsCss()): Reading {
  const sheets = sheetsOf(theme, parts);
  const el = textIn(theme, text, place);
  return { theme, text, place, ink: inkOf(sheets, theme, el), fill: fillOf(sheets, theme, el) };
}

/** Every reading: each theme's two texts in every place on the dark band. */
const everyReading = (parts = partsCss()): Reading[] =>
  themes().flatMap((theme) => TEXTS.flatMap((text) => PLACES.map((place) => readText(theme, text, place, parts))));

/** A band, and the role it is filled with. */
interface Ground {
  band: string;
  fill: Role;
}

/**
 * The three light bands of D.1, and the role each is filled with. A card is filled with `--card-bg`, which a theme
 * sets to one of them.
 */
const LIGHT_BANDS: readonly Ground[] = [
  { band: 'page', fill: 'bg' },
  { band: 'surface', fill: 'surface' },
  { band: 'tint', fill: 'tint' },
];

/** Whether the verifier holds a role to 4.5:1 on a band. */
const held = (role: Role, fill: Role): boolean => REQUIRED_PAIRS.some((rule) => rule.fg === role && rule.bg === fill && rule.min === 4.5);

/** The ground of a reading: its band, named as the runs below name it when it is one of theirs, and the role the stylesheets fill it with. */
const groundOf = (one: Reading): Ground => ({
  band: LIGHT_BANDS.find(({ fill }) => fill === one.fill)?.band ?? (one.place === 'a footer on the dark band' ? 'footer' : 'dark'),
  fill: one.fill,
});

/** Where no pair of the verifier holds what the stylesheets draw to 4.5:1. Empty when all is well. */
function darkPairProblems(found: Reading[]): string[] {
  return found
    .filter((one) => !held(one.ink, one.fill))
    .map(
      (one) => `"${one.theme.id}" draws the ${one.text} in --${one.ink} in ${one.place}, on --${one.fill}, and the verifier holds no pair for --${one.ink} on --${one.fill} at 4.5:1`,
    );
}

// ---------- What a pair measures, over colour sets ----------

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

/** What a pair measured over colour sets on one band. */
interface Measurement {
  /** How many colour sets are under 4.5:1 on the band. */
  under: number;
  /** The lowest ratio of all, with the colour set it was measured on. */
  lowest: { ratio: number; name: string; fg: string; bg: string };
}

function measure(sets: ColourSet[], ink: Role, fill: Role): Measurement {
  if (!sets.length) throw new Error('Nothing can be measured: no colour set was given.');
  let lowest: Measurement['lowest'] | undefined;
  let under = 0;
  for (const set of sets) {
    const ratio = contrast(set.roles[ink]!, set.roles[fill]!);
    if (!lowest || ratio < lowest.ratio) lowest = { ratio, name: set.name, fg: set.roles[ink]!, bg: set.roles[fill]! };
    if (ratio < 4.5) under += 1;
  }
  return { under, lowest: lowest! };
}

/** A count as a report writes it: 10000 is "10,000". */
const withCommas = (n: number): string => n.toLocaleString('en-US');

/**
 * The readings that share one pair of roles on one base and on one named band, so that the pair is measured once.
 */
interface Group {
  base: Base;
  ink: Role;
  fill: Role;
  ground: Ground;
  readings: Reading[];
}

/** The group of one reading: the pair it is drawn as, on the base of its theme and on its band. */
const groupOf = (one: Reading): Group => ({ base: one.theme.base, ink: one.ink, fill: one.fill, ground: groundOf(one), readings: [] });

/** The key of a reading's group. A band is named by its place as well as by its fill, so both are in the key. */
const keyOf = (one: Reading, ground: Ground): string => `${one.theme.base}|${one.ink}|${one.fill}|${ground.band}`;

function groupsOf(found: Reading[]): Group[] {
  const groups = new Map<string, Group>();
  for (const one of found) {
    const group = groups.get(keyOf(one, groundOf(one))) ?? groupOf(one);
    group.readings.push(one);
    groups.set(keyOf(one, groundOf(one)), group);
  }
  return [...groups.values()];
}

/** What a group is called in a report: its texts, its themes and its places, each named once. */
function labelOf(group: Group): string {
  const named = <T>(ones: T[], join: string): string => [...new Set(ones)].join(join);
  const texts = named(group.readings.map((one) => one.text), ' and the ');
  const themes = named(group.readings.map((one) => `"${one.theme.id}"`), ' and ');
  const places = named(group.readings.map((one) => one.place), ' and in ');
  return `The ${texts} of ${themes}, in ${places}`;
}

/** One line for a report: what a pair measured over colour sets on a base. */
function line(label: string, group: Group, measured: Measurement, howMany: number, what: string): string {
  const { lowest } = measured;
  return (
    `${label}, --${group.ink} on --${group.fill}, on a ${group.base} base. Over ${withCommas(howMany)} ${what}: ${withCommas(measured.under)} under 4.5:1 on the ${group.ground.band} band. `
    + `The lowest is ${lowest.ratio.toFixed(2)}:1, ${lowest.fg} on ${lowest.bg} (${lowest.name}).`
  );
}

/**
 * Where a pair is under 4.5:1 for a colour set. Empty when all is well. A failure gives every colour set with its
 * ratio, and says which are under 4.5:1, so a report holds all that was measured. For a sweep of many colour sets,
 * the line above is the failure instead.
 */
function problems(group: Group, sets: ColourSet[], label: string = labelOf(group)): string[] {
  const ratioOf = (set: ColourSet): number => contrast(set.roles[group.ink]!, set.roles[group.fill]!);
  const failing = sets.filter((set) => ratioOf(set) < 4.5);
  if (!failing.length) return [];
  return [
    `${label}, --${group.ink} on --${group.fill}, on a ${group.base} base: ${withCommas(failing.length)} of ${withCommas(sets.length)} colour sets put it under 4.5:1 on the ${group.ground.band} band. `
      + `Under 4.5:1: ${failing.map((set) => set.name).join(', ')}. Ratios on the ${group.ground.band} band:`,
    ...sets.map((set) => `  ${set.name}: ${ratioOf(set).toFixed(2)}${ratioOf(set) < 4.5 ? '' : ' (passes)'}`),
  ];
}

describe('the intro and the figure label on the dark band, as the stylesheets draw them', () => {
  it('are drawn in a role that the verifier holds to 4.5:1 on what they are drawn on, in every theme and in every place', () => {
    const found = everyReading();
    for (const one of found) console.log(`The ${one.text} of "${one.theme.id}" in ${one.place} is --${one.ink} on --${one.fill}.`);
    expect(darkPairProblems(found)).toEqual([]);
  });

  it('reach 4.5:1 there for every preset and common brand colour, on the base of each theme', () => {
    const failing = groupsOf(everyReading()).flatMap((group) => {
      const sets = colourSets(group.base);
      console.log(line(labelOf(group), group, measure(sets, group.ink, group.fill), sets.length, 'presets and brand colours'));
      return problems(group, sets);
    });
    expect(failing).toEqual([]);
  });

  it('reach 4.5:1 there for 10,000 random brand colours, on the base of each theme', () => {
    const failing = groupsOf(everyReading()).flatMap((group) => {
      const sets = randomOn(group.base);
      const measured = measure(sets, group.ink, group.fill);
      const said = line(labelOf(group), group, measured, sets.length, 'random brand colours');
      console.log(said);
      // A sweep of many colour sets is reported by its line, and not by a list of every colour set.
      return measured.under ? [said] : [];
    });
    expect(failing).toEqual([]);
  });
});

// What follows proves that the check can fail, as vision.md asks of every check. Each fault is put into a scratch
// copy of the stylesheet of the shared parts, so the plan's own text is never touched.

/** A copy of a stylesheet without the one-line rule whose start matches `rule`. It stops when nothing was taken out, so a fault that was not planted is never passed off as one. */
function withoutTheRule(css: string, rule: RegExp): string {
  const out = css.replace(new RegExp(`^${rule.source}[^\\n]*\\n`, 'm'), '');
  if (out === css) throw new Error(`Nothing was taken out: the stylesheet has no rule that matches ${rule}.`);
  return out;
}

/** The readings of one text when a rule is taken out of a scratch copy of the shared parts. */
const textWithout = (text: Text, rule: RegExp): Reading[] => everyReading(withoutTheRule(partsCss(), rule)).filter((one) => one.text === text);

/** How a reading names its pair: "on-dark-soft on dark". */
const pairOf = (one: Reading): string => `${one.ink} on ${one.fill}`;

// The faults are the four rules D.3 gives the intro and the figure label on the dark band, each taken out of a scratch
// copy of the stylesheet of the shared parts. Without the first rule of a pair, the text is what it was before issue
// #87. Without the second, the text in a card on the dark band takes the colour of the band.
describe('the same check on a scratch copy of the shared parts with a rule of the dark band taken out', () => {
  const ON_THE_BAND: Record<Text, RegExp> = {
    intro: /^\.ui-band-dark \.ui-intro \{/,
    'figure label': /^\.ui-band-dark \.ui-figure-label \{/,
  };
  const IN_A_CARD: Record<Text, RegExp> = {
    intro: /^\.ui-band-dark \.ui-card \.ui-intro \{/,
    'figure label': /^\.ui-band-dark \.ui-card \.ui-figure-label \{/,
  };

  /** The role each text had on every band before issue #87, and what Teal and sun measured in it under Sunlit: in a section, and in a footer. */
  const BEFORE: Record<Text, { role: Role; tealAndSun: [section: string, footer: string] }> = {
    intro: { role: 'body', tealAndSun: ['1.63', '2.00'] },
    'figure label': { role: 'muted', tealAndSun: ['2.22', '2.72'] },
  };

  /** What the check says of one text with its rule for the dark band taken out, which is what it said before issue #87. */
  function failsAsBefore(text: Text): void {
    const { role, tealAndSun } = BEFORE[text];
    const found = textWithout(text, ON_THE_BAND[text]);
    // In a card the text passes: there it keeps the colour of the light bands.
    // Every theme on the disk, in the order the readings come.
    expect(found.map(pairOf)).toEqual(themes().flatMap(() => [`${role} on dark`, `${role} on deeper`, `${role} on surface`]));
    const unheld = (theme: string, place: Place, fill: Role): string =>
      `"${theme}" draws the ${text} in --${role} in ${place}, on --${fill}, and the verifier holds no pair for --${role} on --${fill} at 4.5:1`;
    expect(darkPairProblems(found)).toEqual(
      themes().flatMap(({ id }) => [unheld(id, 'a section on the dark band', 'dark'), unheld(id, 'a footer on the dark band', 'deeper')])
    );

    // Measured under Sunlit, as the issue measured it: on a light base every colour set is under 4.5:1, and Teal and
    // sun at the ratios of the issue. Under Bold nothing is pinned. What a colour set with roles written by hand
    // measures on a dark base is issue #84's, and not this check's.
    const inA = (place: Place): Reading => {
      const one = found.find((reading) => reading.theme.id === 'sunlit' && reading.place === place);
      if (!one) throw new Error(`There is no Sunlit to measure the ${text} in ${place}.`);
      return one;
    };
    const section = inA('a section on the dark band');
    const footer = inA('a footer on the dark band');
    const sets = colourSets(section.theme.base);
    const label = `The ${text} of "sunlit"`;
    const inASection = problems(groupOf(section), sets, label);
    expect(inASection[0]).toMatch(new RegExp(`^The ${text} of "sunlit", --${role} on --dark, on a light base: \\d+ of \\d+ colour sets put it under 4\\.5:1 on the dark band\\.`));
    expect(inASection).toContain(`  the preset Teal and sun: ${tealAndSun[0]}`);
    expect(problems(groupOf(footer), sets, label)).toContain(`  the preset Teal and sun: ${tealAndSun[1]}`);
    expect(measure(sets, role, 'dark').under).toBe(sets.length);
    expect(measure(sets, role, 'deeper').under).toBe(sets.length);
  }

  /** What the check says of one text with its rule for a card on the dark band taken out: the text then takes the colour of the band, on the card. */
  function failsInACard(text: Text): void {
    const found = textWithout(text, IN_A_CARD[text]).filter((one) => one.place === 'a card on the dark band');
    // Every theme on the disk, in the order the readings come.
    expect(found.map(pairOf)).toEqual(themes().map(() => 'on-dark-soft on surface'));
    const unheld = (theme: string): string =>
      `"${theme}" draws the ${text} in --on-dark-soft in a card on the dark band, on --surface, and the verifier holds no pair for --on-dark-soft on --surface at 4.5:1`;
    expect(darkPairProblems(found)).toEqual(themes().map(({ id }) => unheld(id)));
    // Under Sunlit a light card is white, and Teal and sun draws the soft colour of the dark bands at 1.44:1 on it.
    const sunlit = found.find((one) => one.theme.id === 'sunlit');
    if (!sunlit) throw new Error(`There is no Sunlit to measure the ${text} in a card.`);
    const sets = colourSets(sunlit.theme.base);
    expect(measure(sets, 'on-dark-soft', 'surface').under).toBe(sets.length);
    expect(problems(groupOf(sunlit), sets)).toContain('  the preset Teal and sun: 1.44');
  }

  it('fails for the intro as it did before issue #87, naming the theme and the roles, and measures it under 4.5:1', () => {
    failsAsBefore('intro');
  });

  it('fails for the figure label as it did before issue #87, naming the theme and the roles, and measures it under 4.5:1', () => {
    failsAsBefore('figure label');
  });

  it('fails for the intro in a card on the dark band, which then takes the colour of the band', () => {
    failsInACard('intro');
  });

  it('fails for the figure label in a card on the dark band, which then takes the colour of the band', () => {
    failsInACard('figure label');
  });
});
