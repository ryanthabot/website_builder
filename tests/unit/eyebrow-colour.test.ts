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
 * band a section has, in the colour of the theme's `--eyebrow-color`, and vision.md holds it to 4.5:1 on every band it
 * appears on.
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
 * three bands, on both bases, for every preset and for the 10,000 random brand colours of derive.test.ts. The same
 * runs measure `--action-light` on the two dark bands, which is what the eyebrow takes on the dark band (issue #55).
 * This check reads the token and not the rules of that band. It stops on anything it cannot read, so it cannot pass by
 * overlooking a line. A section of the plan is found by its heading and a stylesheet by its file, never by line number.
 *
 * Issue #81. Those two runs name a role and never ask the stylesheets whether the eyebrow takes it on the dark band.
 * They do not: D.3 gives ".ui-eyebrow" the colour of `--eyebrow-color` on every band, and no rule of the dark band
 * changes it. So the last part of this file reads the colour the eyebrow is drawn in on the dark band, and the fill it
 * is drawn on, from the stylesheets of a page through the cascade, as tests/unit/field-hint.test.ts reads a hint. It
 * holds that pair the way it holds the three light bands.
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

/** The dark band, and a footer on it, which D.1 fills with `--deeper`. */
const DARK_BANDS: readonly Ground[] = [
  { band: 'dark', fill: 'dark' },
  { band: 'footer', fill: 'deeper' },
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

/** What issue #55 gives the eyebrow on the dark band, measured as a pair of its own. */
const ON_THE_DARK_BAND = { label: 'The eyebrow on the dark band (issue #55)', role: 'action-light' as Role };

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

/**
 * The stylesheets that draw the eyebrow, parsed, in the order F.5 stacks them: the theme, the base and the shared
 * parts. No stylesheet of a layout is among them, so the eyebrow is read as the shared parts alone draw it.
 */
function sheetsOf(theme: Theme): Root[] {
  const base = 'src/site/themes/styles/base.css';
  const parts = 'src/site/parts/parts.css';
  return [postcss.parse(theme.css), postcss.parse(fileOrPlan(base, /^### D\.1 /)), postcss.parse(fileOrPlan(parts, /^### D\.3 /))];
}

/** An element of a page as a selector sees it: its tag, its classes, its attributes and the element above it. */
type El = { tag: string; classes: string[]; attrs?: Record<string, string>; parent?: El };

/**
 * The two roots that carry the dark band, as D.3's `Section` writes them: a section on it, and a footer on it. D.1
 * fills a section with `--dark` and a footer with `--deeper`.
 */
const DARK_ROOTS = ['section', 'footer'] as const;
type DarkRoot = (typeof DARK_ROOTS)[number];
const inThe = (root: DarkRoot): string => `a ${root} on the dark band`;

/** The eyebrow as `SectionHeading` draws it, in the container of a section on the dark band or of a footer on it. */
function eyebrowIn(theme: Theme, root: DarkRoot): El {
  const html: El = { tag: 'html', classes: [], attrs: { 'data-theme': theme.id } };
  const body: El = { tag: 'body', classes: [], parent: html };
  const main: El = { tag: 'main', classes: [], parent: body };
  const band: El = { tag: root, classes: ['ui-band-dark'], attrs: { 'data-band': 'dark' }, parent: root === 'footer' ? body : main };
  const container: El = { tag: 'div', classes: ['ui-container'], parent: band };
  const heading: El = { tag: 'div', classes: ['ui-section-heading'], parent: container };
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
 * The role a colour is written as. The eyebrow takes the theme's token, which `eyebrowRole` reads, or a role itself.
 * Anything else, such as a see-through step or a raw colour, stops the check.
 */
function roleOf(theme: Theme, value: string): Role {
  const text = value.trim();
  const name = /^var\(--([\w-]+)\)$/.exec(text)?.[1];
  if (name === 'eyebrow-color') return eyebrowRole(theme);
  if (!name || !(COLOUR_ROLES as readonly string[]).includes(name)) throw new Error(`This check cannot read "${text}" as a colour role.`);
  return name as Role;
}

/** The role an element is drawn on. The eyebrow fills nothing, so it is read on the band behind it. */
function fillOf(sheets: Root[], theme: Theme, el: El): Role {
  for (let node: El | undefined = el; node; node = node.parent) {
    refuseWhatItCannotRead(sheets, node);
    const own = winner(rulesFor(sheets, node), ['background', 'background-color']);
    if (own && !/^(transparent|none)$/.test(own.value.trim())) return roleOf(theme, own.value);
  }
  throw new Error('This check cannot read what the eyebrow is drawn on: nothing behind it has a fill.');
}

/** What the stylesheets say of the eyebrow in one place: the role of its text, and the role of the band it is drawn on. */
interface Reading {
  theme: Theme;
  root: DarkRoot;
  ink: Role;
  fill: Role;
}

function readEyebrow(theme: Theme, root: DarkRoot): Reading {
  const sheets = sheetsOf(theme);
  const el = eyebrowIn(theme, root);
  refuseWhatItCannotRead(sheets, el);
  const colour = winner(rulesFor(sheets, el), ['color']);
  if (!colour) throw new Error(`Nothing in the stylesheets gives the eyebrow a colour in ${inThe(root)}, under "${theme.id}".`);
  return { theme, root, ink: roleOf(theme, colour.value), fill: fillOf(sheets, theme, el) };
}

/** Every reading: each theme's eyebrow in a section on the dark band, and in a footer on it. */
const everyReading = (): Reading[] => themes().flatMap((theme) => DARK_ROOTS.map((root) => readEyebrow(theme, root)));

/** Where no pair of the verifier holds what the stylesheets draw to 4.5:1. Empty when all is well. */
function darkPairProblems(found: Reading[]): string[] {
  return found
    .filter((one) => !held(one.ink, one.fill))
    .map((one) => `"${one.theme.id}" draws the eyebrow in --${one.ink} in ${inThe(one.root)}, on --${one.fill}, and the verifier holds no pair for --${one.ink} on --${one.fill} at 4.5:1`);
}

/** The grounds of a reading: its one band, named as the runs above name it, and the role the stylesheets fill it with. */
const groundsOf = (one: Reading): Ground[] => [{ band: one.root === 'footer' ? 'footer' : 'dark', fill: one.fill }];

describe('the colour of the eyebrow', () => {
  it('is --eyebrow-color in the shared parts, the token this check reads of every theme', () => {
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

  it('is at least 4.5:1 as --action-light on the two dark bands, for every preset and common brand colour, on both bases', () => {
    const failing = BASES.flatMap((base) => {
      const sets = colourSets(base);
      console.log(line(ON_THE_DARK_BAND.label, base, measure(sets, ON_THE_DARK_BAND.role, DARK_BANDS), sets.length, 'presets and brand colours', DARK_BANDS));
      return problems(ON_THE_DARK_BAND.label, base, sets, ON_THE_DARK_BAND.role, DARK_BANDS);
    });
    expect(failing).toEqual([]);
  });

  it('is at least 4.5:1 as --action-light on the two dark bands, for 10,000 random brand colours, on both bases', () => {
    const failing = BASES.flatMap((base) => {
      const sets = randomOn(base);
      const measured = measure(sets, ON_THE_DARK_BAND.role, DARK_BANDS);
      const said = line(ON_THE_DARK_BAND.label, base, measured, sets.length, 'random brand colours', DARK_BANDS);
      console.log(said);
      return measured.under ? [said] : [];
    });
    expect(failing).toEqual([]);
  });
});

describe('the eyebrow on the dark band, as the stylesheets draw it', () => {
  it('is a role that the verifier holds to 4.5:1 on the band it is drawn on, in every theme', () => {
    const found = everyReading();
    for (const one of found) console.log(`The eyebrow of "${one.theme.id}" in ${inThe(one.root)} is --${one.ink} on --${one.fill}.`);
    expect(darkPairProblems(found)).toEqual([]);
  });

  it('reaches 4.5:1 on that band for every preset and common brand colour, on the base of each theme', () => {
    const failing = everyReading().flatMap((one) => {
      const sets = colourSets(one.theme.base);
      const grounds = groundsOf(one);
      const label = `The eyebrow of "${one.theme.id}" in ${inThe(one.root)}`;
      console.log(line(label, one.theme.base, measure(sets, one.ink, grounds), sets.length, 'presets and brand colours', grounds));
      return problems(label, one.theme.base, sets, one.ink, grounds);
    });
    expect(failing).toEqual([]);
  });

  it('reaches 4.5:1 on that band for 10,000 random brand colours, on the base of each theme', () => {
    const failing = everyReading().flatMap((one) => {
      const sets = randomOn(one.theme.base);
      const grounds = groundsOf(one);
      const measured = measure(sets, one.ink, grounds);
      const said = line(`The eyebrow of "${one.theme.id}" in ${inThe(one.root)}`, one.theme.base, measured, sets.length, 'random brand colours', grounds);
      console.log(said);
      // A sweep of many colour sets is reported by its line, and not by a list of every colour set.
      return measured.under ? [said] : [];
    });
    expect(failing).toEqual([]);
  });
});

// What follows proves that the check can fail, as vision.md asks of every check. The fault is the line D.4 gave Bold
// before issue #75, `--eyebrow-color: var(--action-light)`. It is put into a scratch copy of Bold's stylesheet, which
// is its block of plan.md until Task 1.14 makes the file, so the plan's own text is never touched.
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

    // Measured on the base of Bold, as the reproduction measured it. Teal and sun writes its roles by hand, so it is
    // the 1.43:1 of the issue on either base. The first line of the failure is not pinned word for word: it lists
    // every colour set that is under 4.5:1, and that list follows the presets the repository has.
    const reported = problems('The eyebrow of "bold"', faulty.base, colourSets(faulty.base), 'action-light', LIGHT_BANDS);
    expect(reported[0]).toMatch(/^The eyebrow of "bold", which is --action-light, on a dark base: [1-9]\d* of \d+ colour sets put it under 4\.5:1 /);
    expect(reported).toContain('  the preset Teal and sun: 1.43 / 1.49 / 1.32');
  });
});
