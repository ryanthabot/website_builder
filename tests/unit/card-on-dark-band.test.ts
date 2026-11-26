import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type Declaration, type Root } from 'postcss';
import { describe, expect, it } from 'vitest';
import type { ColourChoice } from '../../src/site/spec/design';
import { contrast, fromLch } from '../../src/site/tokens/colour';
import { COLOUR_PRESETS, resolveColourSet } from '../../src/site/tokens/presets';
import { COLOUR_ROLES, REQUIRED_PAIRS, type Role } from '../../src/site/tokens/roles';

/**
 * Issue #88. A `.ui-card` is drawn on `--card-bg`, which both themes the plan gives a stylesheet for fill with
 * `--surface`. D.1 and D.3 gave the card no text colour of its own, so everything it held kept the colours the dark
 * band gives: a heading, a chip, the value of a figure and a secondary button in `--on-dark`, plain text in
 * `--on-dark-soft`, and a ghost button in `--action-light`. Those roles are held to 4.5:1 on the two dark bands only.
 * Under a light-base theme the card is light, and its text could not be read on it.
 *
 * Measured by this file before the change, in a card on the dark band under Sunlit with Teal and sun, and the same
 * in Chromium, which drew the plan's own stylesheets: the heading, the chip, the figure and the secondary button at
 * 1.00:1, plain text at 1.44:1, the ghost button at 1.49:1, and the edge of the secondary button at 1.44:1. Over the
 * 18 presets and brand colours on a light base, and over the 10,000 random brand colours, every one was under the
 * minimum for each of those pairs. Under Bold, a dark base, the card is dark too and most colour sets passed by
 * measurement, but no pair of the verifier held what the card was drawn in, and the ghost button was under 4.5:1 for
 * 7 of the 18 and for 5,343 of the 10,000.
 *
 * D.3 now gives a card on the dark band the colours of a page band: its own text in `--body`, and each thing the dark
 * band colours in the role it has on a page band. So a card on the dark band draws each thing as a card on the page
 * band of its fill does, and every pair is one the verifier holds.
 *
 * The check reads the stylesheets of a page, as F.5 stacks them, and works out through the cascade what each thing
 * the base and the shared parts can put in a card is drawn in and on. It holds four things:
 * - Every rule of the dark band has a thing here that is read in a card.
 * - The text of each thing is a role the verifier holds to 4.5:1 on what it is drawn on, and the edge of an outlined
 *   button and of a field is held to 3:1.
 * - Each of those pairs reaches its minimum for every colour set.
 * - A card on the dark band draws each thing as a card on the page band of its fill does, at rest and under hover, so
 *   that nothing of the dark band reaches into the card: not the border of a chip, nor the fill a secondary button
 *   takes under hover.
 *
 * It stops on anything it cannot read, so it cannot pass by overlooking a rule: a rule of the dark band for something
 * no thing here stands for, a rule that changes a colour under a state this check does not read or inside an at-rule,
 * a colour that is not a role, and a card filled with a role that no page band has. The focus ring is not text, and
 * this check does not read it. A section of the plan is found by its heading and a stylesheet by its file, never by
 * line number.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
const STYLES = 'src/site/themes/styles';

/** The stylesheets that draw what a card holds, each with the heading of the plan that gives it until a task makes it. */
const BASE: readonly [file: string, heading: RegExp] = ['src/site/themes/styles/base.css', /^### D\.1 /];
const PARTS: readonly [file: string, heading: RegExp] = ['src/site/parts/parts.css', /^### D\.3 /];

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
  if (!out.length) throw new Error('No theme has a stylesheet this check can read, so the card of no theme was read.');
  return out;
}

// ---------- What a card holds ----------

/** An element of a page as a selector sees it: its tag, its classes, its attributes and the element above it. */
type El = { tag: string; classes: string[]; attrs?: Record<string, string>; parent?: El };

type Band = 'page' | 'surface' | 'tint' | 'dark';

/** A card in a section on a band: the card, with the page above it as a selector sees it. */
function cardIn(theme: Theme, band: Band): El {
  const html: El = { tag: 'html', classes: [], attrs: { 'data-theme': theme.id } };
  const body: El = { tag: 'body', classes: [], parent: html };
  const main: El = { tag: 'main', classes: [], parent: body };
  const section: El = { tag: 'section', classes: [`ui-band-${band}`], attrs: { 'data-band': band }, parent: main };
  const container: El = { tag: 'div', classes: ['ui-container'], parent: section };
  return { tag: 'div', classes: ['ui-card'], parent: container };
}

/** What stands between the card and a thing, when something does. */
const WITHIN: Record<string, string[]> = {
  'a figure': ['ui-figure'],
  'a field': ['ui-field'],
  'a field in error': ['ui-field', 'ui-field-error'],
};

/** One thing a layout can put in a card, as the base and the shared parts draw it. */
interface Thing {
  /** How a report names it: "the text of a chip in a card on the dark band". */
  name: string;
  tag: string;
  classes: string[];
  /** The thing is the card itself. */
  itself?: boolean;
  within?: keyof typeof WITHIN;
  /** The thing has an edge that the verifier holds, such as an outlined button. */
  edge?: boolean;
}

/**
 * Everything the base and the shared parts can draw in a card: the card itself, the plain tags the base colours, and
 * each shared part that draws a text or an edge. D.1 and D.3 give the dark band's colours to some of them directly,
 * and to the rest through the band they stand on. A rule of the dark band for anything else stops the check, in
 * `unreadRules`, so that it cannot change a card without being read.
 */
const THINGS: readonly Thing[] = [
  { name: 'the card', tag: 'div', classes: ['ui-card'], itself: true },
  { name: 'a paragraph with no class of its own', tag: 'p', classes: [] },
  { name: 'a link', tag: 'a', classes: ['ui-link'] },
  { name: 'an icon', tag: 'svg', classes: ['ui-icon'] },
  { name: 'a heading of the first level', tag: 'h1', classes: [] },
  { name: 'a heading of the second level', tag: 'h2', classes: [] },
  { name: 'a heading of the third level', tag: 'h3', classes: [] },
  { name: 'the heading of a section', tag: 'h2', classes: ['ui-heading'] },
  { name: 'the sentence under a heading', tag: 'p', classes: ['ui-intro'] },
  { name: 'the eyebrow', tag: 'p', classes: ['ui-eyebrow'] },
  { name: 'a chip', tag: 'span', classes: ['ui-chip'] },
  { name: 'the value of a figure', tag: 'span', classes: ['ui-figure-value'], within: 'a figure' },
  { name: 'the label of a figure', tag: 'span', classes: ['ui-figure-label'], within: 'a figure' },
  { name: 'a primary button', tag: 'a', classes: ['ui-btn', 'ui-btn-primary'] },
  { name: 'a secondary button', tag: 'a', classes: ['ui-btn', 'ui-btn-secondary'], edge: true },
  { name: 'a ghost button', tag: 'a', classes: ['ui-btn', 'ui-btn-ghost'] },
  { name: 'the label of a field', tag: 'label', classes: [], within: 'a field' },
  { name: 'what a visitor types in a field', tag: 'input', classes: [], within: 'a field', edge: true },
  { name: 'the message of a field in error', tag: 'p', classes: ['ui-field-message'], within: 'a field in error' },
];

/** How a report names where a thing stands: on the dark band in a card, or as the card, and the same thing on another band. */
const stands = (thing: Thing, band: string): string =>
  thing.itself ? `the card on the ${band} band` : `${thing.name} in a card on the ${band} band`;

/** A thing as it stands in a card. */
function thingIn(thing: Thing, card: El): El {
  if (thing.itself) return card;
  const above = thing.within ? ({ tag: 'div', classes: WITHIN[thing.within]!, parent: card } satisfies El) : card;
  return { tag: thing.tag, classes: thing.classes, parent: above };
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

const PART_OF = /(\*|[a-zA-Z][\w-]*)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|::([\w-]+)|:([\w-]+)/y;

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
      PART_OF.lastIndex = at;
      const found = PART_OF.exec(word);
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

/** The states a reading lets hold. "any" lets every rule match, whatever state it waits for. */
type States = readonly string[] | 'any';

/**
 * Whether a compound matches an element. A rule that waits for a state does not hold for an element at rest, unless
 * the reading lets that state hold. A rule that selects a pseudo-element selects no element.
 */
function fits(one: Compound, el: El | undefined, under: States): boolean {
  if (!el || one.pseudo) return false;
  if (one.tag && one.tag !== '*' && one.tag !== el.tag) return false;
  if (one.classes.some((name) => !el.classes.includes(name))) return false;
  if (one.attrs.some(([name, value]) => !(name in (el.attrs ?? {})) || (value !== null && el.attrs?.[name] !== value))) return false;
  return one.states.every((state) => (state === 'root' ? el.tag === 'html' : under === 'any' || under.includes(state)));
}

/** Whether a selector matches an element: its last compound matches the element, and each one to the left an element above it, in order. */
function matches(selector: Compound[], el: El, under: States = []): boolean {
  if (!fits(selector.at(-1)!, el, under)) return false;
  let node: El | undefined = el;
  for (let at = selector.length - 2; at >= 0; at--) {
    const one = selector[at]!;
    // What the compound to the right matched. With nothing left above it, the selector does not match.
    if (!node) return false;
    if (one.child) {
      node = node.parent;
      if (!fits(one, node, under)) return false;
    } else {
      for (node = node.parent; node && !fits(one, node, under); node = node.parent);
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

/** The rules that select an element, weakest first. A rule that waits for a state is among them only when the reading lets it hold. */
function rulesFor(sheets: Root[], el: El, under: States = []): Matched[] {
  const out: Matched[] = [];
  for (const root of sheets) {
    root.walkRules((rule) => {
      // A selector list is read one selector at a time. No selector has parentheses, so no comma is inside one.
      for (const text of rule.selector.split(',')) {
        const selector = selectorOf(text);
        if (!matches(selector, el, under)) continue;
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

/** The states this check reads: a page at rest, and under hover. */
const READ_STATES = ['hover'];

/** The declarations that could change the colour of a text, of an edge, or of what it is drawn on. */
const COLOUR_LIKE = /^(color|background|background-color|border|border-color|opacity)$/;

/**
 * A rule that waits for a state this check does not read, or that sits inside an at-rule, may hold a colour this
 * check would not see. The check stops on one that touches a colour, rather than read past it.
 */
function refuseWhatItCannotRead(sheets: Root[], el: El): void {
  for (const rule of rulesFor(sheets, el, 'any')) {
    if (!rule.inside && rule.states.every((state) => READ_STATES.includes(state))) continue;
    const colours = rule.decls.filter((decl) => COLOUR_LIKE.test(decl.prop));
    if (colours.length) {
      throw new Error(`This check cannot read "${rule.inside ? `${rule.inside} ` : ''}${rule.selector}", which changes ${colours.map((one) => one.prop).join(', ')}.`);
    }
  }
}

/** The role a colour is written as: a role itself, or a token of the theme, such as `--card-bg`, that names one. Anything else stops the check. */
function roleOf(theme: Theme, value: string, seen: string[] = []): Role {
  const name = /^var\(--([\w-]+)\)$/.exec(value.trim())?.[1];
  if (!name) throw new Error(`This check cannot read "${value}" as a colour role.`);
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

/** What no stylesheet draws anything with: a reader looks past it to what is behind. */
const SEE_THROUGH = /^(transparent|none|inherit|currentcolor|initial|unset|revert)$/i;

/** The colour an element's text takes, as the element or the element above it sets it. */
function textOf(sheets: Root[], el: El, under: States = []): string {
  for (let node: El | undefined = el; node; node = node.parent) {
    refuseWhatItCannotRead(sheets, node);
    const own = winner(rulesFor(sheets, node, under), ['color']);
    if (own && !SEE_THROUGH.test(own.value.trim())) return own.value.trim();
  }
  throw new Error('Nothing in the stylesheets gives this a text colour.');
}

/** The colour an element is drawn on: its own fill, or the nearest one behind it. */
function fillOf(sheets: Root[], el: El, under: States = []): string {
  for (let node: El | undefined = el; node; node = node.parent) {
    refuseWhatItCannotRead(sheets, node);
    const own = winner(rulesFor(sheets, node, under), ['background', 'background-color']);
    if (own && !SEE_THROUGH.test(own.value.trim())) return own.value.trim();
  }
  throw new Error('This check cannot read what this is drawn on: nothing behind it has a fill.');
}

/** The tokens of "border" or "outline" that are a width or a line style. What is left is the colour. */
const NOT_A_COLOUR =
  /^(?:-?(?:\d*\.)?\d+(?:px|rem|em|%)?|thin|medium|thick|var\(--(?:border-w|border-style|btn-border-w)\)|none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/;

/** The colour in the value of "border", which a stylesheet writes as a shorthand. Nothing, when it sets only a width. */
function colourIn(shorthand: string): string | undefined {
  const left = shorthand.split(/\s+/).filter((token) => !NOT_A_COLOUR.test(token));
  if (left.length > 1) throw new Error(`This check cannot read the colour in "${shorthand}".`);
  return left[0];
}

/** The colour of an element's edge, when a rule gives it one that can be seen. */
function edgeOf(sheets: Root[], el: El, under: States = []): string | undefined {
  const own = winner(rulesFor(sheets, el, under), ['border-color', 'border']);
  if (!own) return undefined;
  const colour = own.prop === 'border' ? colourIn(own.value.trim()) : own.value.trim();
  return colour && !SEE_THROUGH.test(colour) ? colour : undefined;
}

/** The stylesheet of the shared parts: the file Task 1.6 makes, and until then the block of D.3. */
const partsCss = (): string => fileOrPlan(...PARTS);

/**
 * The stylesheets that draw a card and what it holds, parsed, in the order F.5 stacks them: the theme, the base and
 * the shared parts. No stylesheet of a layout is among them, so a card is read as the base and the shared parts alone
 * draw it. The shared parts are given as text, so that a scratch copy can be read in their place.
 */
function sheetsOf(theme: Theme, parts: string): Root[] {
  return [postcss.parse(theme.css), postcss.parse(fileOrPlan(...BASE)), postcss.parse(parts)];
}

// ---------- What a card on the dark band is drawn in and on ----------

/** What the stylesheets say of one thing in a card on the dark band: the roles of its text, of what it is drawn on, and of its edge. */
interface Reading {
  theme: Theme;
  thing: Thing;
  ink: Role;
  fill: Role;
  edge?: Role;
}

/** One theme's card, holding one thing. `parts` stands in for the shared parts, as a scratch copy with a fault in it. */
function read(theme: Theme, thing: Thing, parts = partsCss()): Reading {
  const sheets = sheetsOf(theme, parts);
  const el = thingIn(thing, cardIn(theme, 'dark'));
  const edge = thing.edge ? edgeOf(sheets, el) : undefined;
  if (thing.edge && !edge) throw new Error(`This check cannot read the edge of ${thing.name}, under "${theme.id}".`);
  return {
    theme,
    thing,
    ink: roleOf(theme, textOf(sheets, el)),
    fill: roleOf(theme, fillOf(sheets, el)),
    edge: edge ? roleOf(theme, edge) : undefined,
  };
}

/** Every reading: what each theme's card on the dark band holds. */
const everyReading = (parts = partsCss()): Reading[] => themes().flatMap((theme) => THINGS.map((thing) => read(theme, thing, parts)));

/** A pair the verifier holds: what it is for, the two roles, and the least ratio it must reach. */
interface Held {
  what: 'text' | 'edge';
  fg: Role;
  bg: Role;
  min: number;
}

/** The pairs a reading is held to: its text at 4.5:1, and its edge, when it has one, at 3:1. */
function pairsOf(one: Reading): Held[] {
  return [
    { what: 'text', fg: one.ink, bg: one.fill, min: 4.5 },
    ...(one.edge ? [{ what: 'edge' as const, fg: one.edge, bg: one.fill, min: 3 }] : []),
  ];
}

/** Whether the verifier holds a role to a ratio on a band: it has a pair for the two whose minimum is that or more. */
const held = (fg: Role, bg: Role, min: number): boolean => REQUIRED_PAIRS.some((rule) => rule.fg === fg && rule.bg === bg && rule.min >= min);

/** Where no pair of the verifier holds what a card on the dark band is drawn in. Empty when all is well. */
function pairProblems(found: Reading[]): string[] {
  return found.flatMap((one) =>
    pairsOf(one)
      .filter((pair) => !held(pair.fg, pair.bg, pair.min))
      .map((pair) =>
        `Under "${one.theme.id}", the ${pair.what} of ${stands(one.thing, 'dark')} is --${pair.fg} on --${pair.bg}, `
        + `and the verifier holds no pair for --${pair.fg} on --${pair.bg} at ${pair.min}:1`
      )
  );
}

// ---------- Drawn as a card on a page band ----------

/** How a thing is drawn, as the stylesheets write it: in what, on what, and with what edge. */
interface Drawing {
  text: string;
  fill: string;
  edge?: string;
}

const drawingOf = (sheets: Root[], el: El, under: States): Drawing => ({
  text: textOf(sheets, el, under),
  fill: fillOf(sheets, el, under),
  edge: edgeOf(sheets, el, under),
});

/** The page band that each of the three roles of D.1 fills. */
const PAGE_BANDS: Partial<Record<Role, Band>> = { bg: 'page', surface: 'surface', tint: 'tint' };

/**
 * Where a card on the dark band draws a thing otherwise than a card on the page band of its fill. Empty when the two
 * agree. `parts` stands in for the shared parts, as a scratch copy with a fault in it.
 */
function difference(theme: Theme, thing: Thing, parts = partsCss()): string[] {
  const sheets = sheetsOf(theme, parts);
  const card = cardIn(theme, 'dark');
  const fill = roleOf(theme, fillOf(sheets, card));
  const band = PAGE_BANDS[fill];
  if (!band) throw new Error(`This check cannot compare a card filled with --${fill}, under "${theme.id}": no page band has that fill.`);
  const inTheDark = thingIn(thing, card);
  const onThePage = thingIn(thing, cardIn(theme, band));
  const said: [keyof Drawing, (colour: string | undefined) => string][] = [
    ['text', (colour) => `is drawn in ${colour}`],
    ['fill', (colour) => `is drawn on ${colour}`],
    ['edge', (colour) => `has for its edge ${colour ?? 'no colour'}`],
  ];
  // A difference is said once, naming every state it holds in, so that a thing with no rule for hover is not said twice.
  const found = new Map<string, { whens: string[]; said: string }>();
  for (const [when, under] of [['at rest', []], ['under hover', READ_STATES]] as const) {
    const dark = drawingOf(sheets, inTheDark, under);
    const page = drawingOf(sheets, onThePage, under);
    for (const [prop, how] of said) {
      if (dark[prop] === page[prop]) continue;
      const key = `${prop}: ${dark[prop]} | ${page[prop]}`;
      const one = found.get(key) ?? { whens: [], said: `${how(dark[prop])}, and ${stands(thing, band)} ${how(page[prop])}` };
      one.whens.push(when);
      found.set(key, one);
    }
  }
  return [...found.values()].map((one) => `Under "${theme.id}", ${stands(thing, 'dark')}, ${one.whens.join(' and ')}, ${one.said}`);
}

/** Where a card on the dark band draws anything otherwise than a card on a page band, in every theme. */
const differences = (parts = partsCss()): string[] => themes().flatMap((theme) => THINGS.flatMap((thing) => difference(theme, thing, parts)));

// ---------- Every rule of the dark band is read ----------

/**
 * The rules of the dark band that colour something no thing here stands for, so that this check would not read their
 * effect in a card. Empty when all is well. The band itself is never in a card, and neither is a pseudo-element. A
 * rule for a state of anything on the band is read when the state is hover. It is the focus ring when the state is
 * "focus-visible", which is not text and which this check does not read.
 */
function unreadRules(parts = partsCss()): string[] {
  const out: string[] = [];
  for (const [file, css] of [[BASE[0], fileOrPlan(...BASE)], [PARTS[0], parts]] as const) {
    postcss.parse(css).walkRules((rule) => {
      for (const text of rule.selector.split(',')) {
        const selector = selectorOf(text);
        const last = selector.at(-1)!;
        if (selector.length < 2 || last.pseudo) continue;
        if (!selector.slice(0, -1).some((one) => one.classes.includes('ui-band-dark'))) continue;
        const named = last.classes.length ? last.classes : last.tag && last.tag !== '*' ? [last.tag] : [];
        if (!named.length) {
          if (last.states.length === 1 && last.states[0] === 'focus-visible') continue;
          out.push(`"${text.trim()}" in ${file} changes something on the dark band under ${last.states.map((state) => `:${state}`).join('')}, and this check reads no such state of a card.`);
          continue;
        }
        const read = last.classes.length
          ? THINGS.some((thing) => named.every((name) => thing.classes.includes(name)))
          : THINGS.some((thing) => thing.tag === named[0]);
        if (!read) out.push(`"${text.trim()}" in ${file} colours something on the dark band, and this check reads no "${named.join('.')}" in a card.`);
      }
    });
  }
  return out;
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

/** One pair measured over colour sets. */
interface Measured {
  /** How many colour sets are under the minimum. */
  under: number;
  /** The lowest ratio of all, with the colour set it was measured on. */
  lowest: { ratio: number; name: string };
}

function measure(sets: ColourSet[], pair: Held): Measured {
  if (!sets.length) throw new Error('Nothing can be measured: no colour set was given.');
  let lowest: Measured['lowest'] | undefined;
  let under = 0;
  for (const set of sets) {
    const ratio = contrast(set.roles[pair.fg]!, set.roles[pair.bg]!);
    if (!lowest || ratio < lowest.ratio) lowest = { ratio, name: set.name };
    if (ratio < pair.min) under += 1;
  }
  return { under, lowest: lowest! };
}

/** A count as a report writes it: 10000 is "10,000". */
const withCommas = (n: number): string => n.toLocaleString('en-US');

/** One pair of the readings of a theme, with everything that is drawn in it: measured once. */
interface Run extends Held {
  label: string;
  base: Base;
}

/** The pairs of what a theme's card on the dark band holds, each once. */
function runs(found: Reading[]): Run[] {
  const groups = new Map<string, { theme: Theme; pair: Held; things: string[] }>();
  for (const one of found) {
    for (const pair of pairsOf(one)) {
      const key = `${one.theme.id}: ${pair.what} of ${pair.fg} on ${pair.bg}`;
      const group = groups.get(key) ?? { theme: one.theme, pair, things: [] };
      group.things.push(one.thing.name);
      groups.set(key, group);
    }
  }
  return [...groups.values()].map((group) => ({
    ...group.pair,
    label: `The ${group.pair.what} in a card on the dark band, under "${group.theme.id}", of ${group.things.join(', ')}`,
    base: group.theme.base,
  }));
}

/** One line for a report: what a pair measured over colour sets on a base. */
function line(run: Run, measured: Measured, howMany: number, what: string): string {
  const { lowest } = measured;
  return (
    `${run.label}. On a ${run.base} base, over ${withCommas(howMany)} ${what}: ${withCommas(measured.under)} under ${run.min}:1 `
    + `for --${run.fg} on --${run.bg}. The lowest is ${lowest.ratio.toFixed(2)}:1 (${lowest.name}).`
  );
}

/**
 * Where a pair is under its minimum for a colour set. Empty when all is well. A failure gives every colour set with
 * its ratio, and says which are under, so a report holds all that was measured.
 */
function problems(run: Run, sets: ColourSet[]): string[] {
  const ratio = (set: ColourSet): number => contrast(set.roles[run.fg]!, set.roles[run.bg]!);
  const failing = sets.filter((set) => ratio(set) < run.min);
  if (!failing.length) return [];
  return [
    `${run.label}, which is --${run.fg} on --${run.bg}. On a ${run.base} base, ${withCommas(failing.length)} of ${withCommas(sets.length)} colour sets `
    + `put it under ${run.min}:1. Under ${run.min}:1: ${failing.map((set) => set.name).join(', ')}. Ratios:`,
    ...sets.map((set) => `  ${set.name}: ${ratio(set).toFixed(2)}${ratio(set) < run.min ? '' : ' (passes)'}`),
  ];
}

describe('a card on the dark band', () => {
  it('holds everything the base and the shared parts can put in it: each rule of the dark band has a thing here that is read in a card', () => {
    expect(unreadRules()).toEqual([]);
  });

  it('draws the text of everything it holds in a role the verifier holds to 4.5:1 on what it is drawn on, and an edge in one held to 3:1, in every theme', () => {
    const found = everyReading();
    for (const one of found) console.log(`Under "${one.theme.id}", ${stands(one.thing, 'dark')}: --${one.ink} on --${one.fill}${one.edge ? `, edge --${one.edge}` : ''}.`);
    expect(pairProblems(found)).toEqual([]);
  });

  it('draws everything as a card on the page band of its fill does, at rest and under hover, in every theme', () => {
    expect(differences()).toEqual([]);
  });

  it('reaches 4.5:1 for the text and 3:1 for an edge for every preset and common brand colour, on the base of each theme', () => {
    const failing = runs(everyReading()).flatMap((run) => {
      const sets = colourSets(run.base);
      console.log(line(run, measure(sets, run), sets.length, 'presets and brand colours'));
      return problems(run, sets);
    });
    expect(failing).toEqual([]);
  });

  it('reaches 4.5:1 for the text and 3:1 for an edge for 10,000 random brand colours, on the base of each theme', () => {
    const failing = runs(everyReading()).flatMap((run) => {
      const sets = randomOn(run.base);
      const measured = measure(sets, run);
      const said = line(run, measured, sets.length, 'random brand colours');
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

/** The rules D.3 gives a card on the dark band, each one line, as the stylesheet of the shared parts has them. */
const RULES_OF_THE_CARD: readonly RegExp[] = [
  /^\.ui-band-dark \.ui-card \{ color: var\(--body\); \}/,
  /^\.ui-band-dark \.ui-card h1, \.ui-band-dark \.ui-card h2, \.ui-band-dark \.ui-card h3 \{ color: var\(--ink\); \}/,
  /^\.ui-band-dark \.ui-card \.ui-btn-secondary \{ color: var\(--ink\); border-color: var\(--input-border\); \}/,
  /^\.ui-band-dark \.ui-card \.ui-btn-secondary:hover \{ background: var\(--ink-08\); \}/,
  /^\.ui-band-dark \.ui-card \.ui-btn-ghost \{ color: var\(--action-text\); \}/,
  /^\.ui-band-dark \.ui-card \.ui-chip \{ color: var\(--ink\); border-color: var\(--chip-border\); \}/,
  /^\.ui-band-dark \.ui-card \.ui-figure-value \{ color: var\(--ink\); \}/,
];

/** The stylesheet of the shared parts as it was before issue #88 was fixed: the rules of the card taken out of a scratch copy. */
const beforeTheFix = (): string => RULES_OF_THE_CARD.reduce((css, rule) => withoutTheRule(css, rule), partsCss());

/** The thing a report names. It stops when this check reads none by that name, so a name is never passed off as a thing. */
function thingNamed(name: string): Thing {
  const thing = THINGS.find((one) => one.name === name);
  if (!thing) throw new Error(`This check reads no thing called "${name}".`);
  return thing;
}

/** One run of those before the fix: what it is for, the two roles, and the theme. */
function runOf(found: Reading[], theme: string, what: Held['what'], pair: string): Run {
  const run = runs(found).find((one) => one.label.includes(`under "${theme}"`) && one.what === what && `${one.fg} on ${one.bg}` === pair);
  if (!run) throw new Error(`Nothing in a card on the dark band, under "${theme}", was ${what} in ${pair}.`);
  return run;
}

// The fault is the stylesheet before the fix: each rule D.3 gives a card on the dark band, taken out of a scratch
// copy of the stylesheet of the shared parts.
describe('the same check on a scratch copy of the shared parts with the rules of the card taken out', () => {
  it('fails as it did before the fix, naming the theme and the roles', () => {
    const found = everyReading(beforeTheFix());
    const unheld = (theme: string, what: 'text' | 'edge', thing: Thing, fg: Role, bg: Role, min: number): string =>
      `Under "${theme}", the ${what} of ${stands(thing, 'dark')} is --${fg} on --${bg}, and the verifier holds no pair for --${fg} on --${bg} at ${min}:1`;
    const soft = ['the card', 'a paragraph with no class of its own', 'a link', 'an icon'];
    const strong = ['a heading of the first level', 'a heading of the second level', 'a heading of the third level', 'the heading of a section', 'a chip', 'the value of a figure', 'a secondary button'];
    expect(pairProblems(found)).toEqual(
      ['bold', 'sunlit'].flatMap((theme) => [
        ...soft.map((name) => unheld(theme, 'text', thingNamed(name), 'on-dark-soft', 'surface', 4.5)),
        ...strong.map((name) => unheld(theme, 'text', thingNamed(name), 'on-dark', 'surface', 4.5)),
        unheld(theme, 'edge', thingNamed('a secondary button'), 'on-dark-soft', 'surface', 3),
        unheld(theme, 'text', thingNamed('a ghost button'), 'action-light', 'surface', 4.5),
      ])
    );
    // What the card draws otherwise than a card on the page band of its fill: the text of eleven things, the edge of
    // a chip and of a secondary button, and the fill a secondary button takes under hover: fifteen under each theme.
    const drawn = differences(beforeTheFix());
    expect(drawn).toHaveLength(30);
    expect(drawn).toContain(
      'Under "sunlit", a chip in a card on the dark band, at rest and under hover, is drawn in var(--on-dark), and a chip in a card on the surface band is drawn in var(--ink)'
    );
    expect(drawn).toContain(
      'Under "sunlit", a chip in a card on the dark band, at rest and under hover, has for its edge var(--on-dark-30), and a chip in a card on the surface band has for its edge var(--chip-border)'
    );
    expect(drawn).toContain(
      'Under "sunlit", a secondary button in a card on the dark band, under hover, is drawn on var(--on-dark-15), and a secondary button in a card on the surface band is drawn on var(--ink-08)'
    );
    expect(drawn).toContain(
      'Under "bold", a ghost button in a card on the dark band, at rest and under hover, is drawn in var(--action-light), and a ghost button in a card on the surface band is drawn in var(--action-text)'
    );
  });

  it('measures the text under 4.5:1, as the issue does', () => {
    const found = everyReading(beforeTheFix());
    const sets = colourSets('light');
    // Teal and sun writes its roles by hand, for a light base. These are the ratios of four of the values it writes.
    const measured: [what: Held['what'], pair: string, min: number, ratio: string][] = [
      ['text', 'on-dark on surface', 4.5, '1.00'],
      ['text', 'on-dark-soft on surface', 4.5, '1.44'],
      ['text', 'action-light on surface', 4.5, '1.49'],
      ['edge', 'on-dark-soft on surface', 3, '1.44'],
    ];
    for (const [what, pair, min, ratio] of measured) {
      const run = runOf(found, 'sunlit', what, pair);
      expect(run.min).toBe(min);
      // Every preset and brand colour on a light base is under the minimum.
      expect(measure(sets, run).under, `${what} in ${pair}`).toBe(sets.length);
      expect(problems(run, sets)).toContain(`  the preset Teal and sun: ${ratio}`);
    }
    // On a dark base every colour set passes by measurement. Since issue #84 Teal and sun is worked out from its brand
    // and highlight there, as the nine others always were. So under Bold the fault is named by the pairs in the test
    // above, and by nothing measured.
    const dark = colourSets('dark');
    const inBold = runOf(found, 'bold', 'text', 'on-dark on surface');
    expect(measure(dark, inBold).under).toBe(0);
    expect(problems(inBold, dark)).toEqual([]);
  });

  it('fails for one rule taken out alone, naming that thing and nothing else', () => {
    const parts = withoutTheRule(partsCss(), /^\.ui-band-dark \.ui-card \.ui-btn-ghost \{/);
    expect(pairProblems(everyReading(parts))).toEqual([
      'Under "bold", the text of a ghost button in a card on the dark band is --action-light on --surface, and the verifier holds no pair for --action-light on --surface at 4.5:1',
      'Under "sunlit", the text of a ghost button in a card on the dark band is --action-light on --surface, and the verifier holds no pair for --action-light on --surface at 4.5:1',
    ]);
    expect(differences(parts)).toEqual([
      'Under "bold", a ghost button in a card on the dark band, at rest and under hover, is drawn in var(--action-light), and a ghost button in a card on the surface band is drawn in var(--action-text)',
      'Under "sunlit", a ghost button in a card on the dark band, at rest and under hover, is drawn in var(--action-light), and a ghost button in a card on the surface band is drawn in var(--action-text)',
    ]);
    const sets = colourSets('light');
    expect(problems(runOf(everyReading(parts), 'sunlit', 'text', 'action-light on surface'), sets)).toContain('  the preset Teal and sun: 1.49');
  });
});

// The fault is in a theme: a card filled with another role. The check reads what the card is drawn on from the
// theme's own `--card-bg`, and holds the pairs there.
describe("the same check on a scratch copy of a theme's stylesheet that fills the card with another role", () => {
  const withCardBg = (id: string, role: string): Theme => {
    const theme = themes().find((one) => one.id === id);
    if (!theme) throw new Error(`There is no "${id}" theme to put the fault into.`);
    const css = theme.css.replace(/--card-bg:\s*[^;]+;/, `--card-bg: var(${role});`);
    // The fault is in the copy, and nowhere else.
    expect(css).not.toBe(theme.css);
    return { ...theme, css };
  };

  it('reads the fill from the theme, so a card filled with --tint is drawn and held on --tint', () => {
    const theme = withCardBg('sunlit', '--tint');
    const found = THINGS.map((thing) => read(theme, thing));
    expect(found.filter((one) => one.thing.name === 'a chip').map((one) => `${one.ink} on ${one.fill}`)).toEqual(['ink on tint']);
    expect(pairProblems(found)).toEqual([]);
    expect(THINGS.flatMap((thing) => difference(theme, thing))).toEqual([]);
  });

  it('holds nothing on a card filled with a role that no page band has, and says so', () => {
    const theme = withCardBg('sunlit', '--deeper');
    const found = THINGS.map((thing) => read(theme, thing));
    expect(pairProblems(found)).toContain(
      'Under "sunlit", the text of a chip in a card on the dark band is --ink on --deeper, and the verifier holds no pair for --ink on --deeper at 4.5:1'
    );
    expect(() => difference(theme, THINGS[0]!)).toThrow('This check cannot compare a card filled with --deeper, under "sunlit": no page band has that fill.');
  });
});

describe('the same check on a scratch copy of the shared parts with a rule put into it that it cannot read', () => {
  it('stops on a rule of the dark band for something no thing stands for, so that it is never read past', () => {
    const parts = `${partsCss()}.ui-band-dark .ui-badge { color: var(--on-dark); }\n`;
    // The fault is in the copy, and nowhere else.
    expect(parts).not.toBe(partsCss());
    expect(unreadRules(parts)).toEqual([
      '".ui-band-dark .ui-badge" in src/site/parts/parts.css colours something on the dark band, and this check reads no "ui-badge" in a card.',
    ]);
  });

  it('stops on a rule that changes a colour under a state it does not read', () => {
    const parts = `${partsCss()}.ui-band-dark .ui-chip:focus-visible { color: var(--on-dark-soft); }\n`;
    expect(() => everyReading(parts)).toThrow('This check cannot read ".ui-band-dark .ui-chip:focus-visible", which changes color.');
  });

  it('stops on a rule that changes a colour inside an at-rule', () => {
    const parts = `${partsCss()}@media (min-width: 600px) {\n  .ui-card .ui-chip { color: var(--tint); }\n}\n`;
    expect(() => everyReading(parts)).toThrow('This check cannot read "@media (min-width: 600px) .ui-card .ui-chip", which changes color.');
  });
});
