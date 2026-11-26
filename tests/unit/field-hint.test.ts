import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type Declaration, type Root, type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';
import { contrast } from '../../src/site/tokens/colour';
import { COLOUR_PRESETS, resolveColourSet } from '../../src/site/tokens/presets';
import { COLOUR_ROLES, REQUIRED_PAIRS, alphaSteps, type Role } from '../../src/site/tokens/roles';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

/**
 * Issue #58. The `Field` part of Appendix D.3 puts a fact's hint into the input as placeholder text, and no rule of
 * the plan gave a hint a colour. So the browser drew it in its own grey, which is not a role, on the field fill, and
 * no pair of the verifier looked at it. Measured in Chrome before the change: #757575, which is 4.61:1 on a white
 * field and from 3.32:1 on the fields of a dark base. axe's `color-contrast` rule does not look at a placeholder, so
 * this check is the only one the hint has.
 *
 * The check reads the stylesheets of a page, as F.5 stacks them, and works out through the cascade which roles the
 * hint and the fill of a field end up with. It holds four things: the hint is a role drawn at full strength; the
 * control is filled by the stylesheets, since the fill a browser gives it is no role; it is one pair everywhere; and
 * the verifier holds that pair at 4.5:1, which every colour set passes. It stops on anything it cannot read, so it
 * cannot pass by overlooking a rule. A section of the plan is found by its heading and a stylesheet by its file,
 * never by line number.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);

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

/** A stylesheet as the repository has it, and where its text came from. */
interface Sheet {
  name: string;
  css: string;
}

/**
 * The stylesheets of a page, in the order F.5 stacks them: the theme, the see-through steps, the base, the shared
 * parts, and the stylesheet of contact-1, which holds the form card. Tasks 1.6 and 1.9 make them as files. Until then
 * their text is the plan's own blocks, which is the same text a builder copies.
 */
function styleSheets(): Sheet[] {
  const fileOrPlan = (file: string, heading: RegExp): Sheet => {
    if (existsSync(join(ROOT, file))) return { name: file, css: readFileSync(join(ROOT, file), 'utf8') };
    const found = blocks(section(heading)).filter((one) => one.lang === 'css')[0];
    if (!found) throw new Error(`plan.md gives no stylesheet under ${heading}.`);
    return { name: `${file}, as plan.md gives it`, css: `${found.body.join('\n')}\n` };
  };
  const contact = 'src/site/sections/contact/1/style.css';
  return [
    fileOrPlan('src/site/themes/styles/sunlit.css', /^### D\.2 /),
    { name: 'the see-through steps', css: `:root {\n${Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}` },
    fileOrPlan('src/site/themes/styles/base.css', /^### D\.1 /),
    fileOrPlan('src/site/parts/parts.css', /^### D\.3 /),
    existsSync(join(ROOT, contact))
      ? { name: contact, css: readFileSync(join(ROOT, contact), 'utf8') }
      : { name: `${contact}, as the reference layouts of E.5 give it`, css: REFERENCE_LAYOUTS[contact] ?? '' },
  ];
}

// ---------- What the cascade says of one element ----------

/** A stylesheet of a page, parsed. */
type Parsed = { root: Root };

/** An element of a page, as far as a selector can see it. */
type El = { tag: string; classes?: string[]; attrs?: Record<string, string>; parent?: El };

/** One compound of a selector, such as "input", ".ui-field" or `[data-theme="sunlit"]`. */
interface Compound {
  tag: string | null;
  ids: string[];
  classes: string[];
  attrs: { name: string; value: string | null }[];
  /** The pseudo-classes, such as "focus-visible". "root" is one. */
  states: string[];
  /** The pseudo-element, such as "placeholder", or none. */
  pseudo: string;
  /** The compound follows ">": what it matches must be the parent of what the compound on its right matches. */
  child: boolean;
}
type Selector = Compound[];

const COMPOUND = /(\*|[a-zA-Z][\w-]*)|\.([\w-]+)|#([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|::([\w-]+)|:([\w-]+)/y;

/**
 * One complex selector, as compounds from left to right. The selector is a plain one: tags, classes, ids, attributes
 * and pseudo-classes, with a space or ">" between compounds. Anything else stops the check.
 */
function selectorOf(text: string): Selector {
  if (/[()~+]/.test(text)) throw new Error(`This check cannot read the selector "${text.trim()}".`);
  const out: Selector = [];
  let child = false;
  for (const word of text.trim().split(/\s+/)) {
    if (word === '>') {
      child = true;
      continue;
    }
    const compound: Compound = { tag: null, ids: [], classes: [], attrs: [], states: [], pseudo: '', child };
    child = false;
    let at = 0;
    while (at < word.length) {
      COMPOUND.lastIndex = at;
      const found = COMPOUND.exec(word);
      if (!found) throw new Error(`This check cannot read the selector "${text.trim()}".`);
      if (found[1]) compound.tag = found[1];
      else if (found[2]) compound.classes.push(found[2]);
      else if (found[3]) compound.ids.push(found[3]);
      else if (found[4]) compound.attrs.push({ name: found[4], value: found[5] ?? null });
      else if (found[6]) compound.pseudo = found[6];
      else if (found[7]) compound.states.push(found[7]);
      at += found[0].length;
    }
    out.push(compound);
  }
  return out;
}

type Weight = [number, number, number];

/** The specificity of a selector: ids, then classes, attributes and pseudo-classes, then tags and pseudo-elements. */
const specificity = (selector: Selector): Weight =>
  selector.reduce(
    ([ids, classes, tags]: Weight, one) => [
      ids + one.ids.length,
      classes + one.classes.length + one.attrs.length + one.states.length,
      tags + (one.tag && one.tag !== '*' ? 1 : 0) + (one.pseudo ? 1 : 0),
    ],
    [0, 0, 0],
  );
const compare = (a: Weight, b: Weight): number => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

function matchesCompound(one: Compound, el: El, pseudo: string, underAState: boolean): boolean {
  if (one.pseudo !== pseudo) return false;
  if (one.tag && one.tag !== '*' && one.tag !== el.tag) return false;
  if (one.classes.some((name) => !el.classes?.includes(name))) return false;
  if (one.attrs.some((attr) => !el.attrs || !(attr.name in el.attrs) || (attr.value !== null && el.attrs[attr.name] !== attr.value))) {
    return false;
  }
  // ":root" is the html element. Any other pseudo-class is a state, such as ":focus-visible", that an empty field is not in.
  return underAState || one.states.every((state) => state === 'root' && el.tag === 'html');
}

/** Whether a selector matches an element, or its pseudo-element such as "::placeholder". */
function matches(selector: Selector, el: El, pseudo: string, underAState = false): boolean {
  let at = selector.length - 1;
  if (!matchesCompound(selector.at(-1)!, el, pseudo, underAState)) return false;
  let node: El | undefined = el;
  while (at > 0) {
    const left = selector[at - 1]!;
    if (selector[at]!.child) {
      node = node.parent;
      if (!node || !matchesCompound(left, node, '', underAState)) return false;
    } else {
      for (node = node.parent; node && !matchesCompound(left, node, '', underAState); node = node.parent);
      if (!node) return false;
    }
    at--;
  }
  return true;
}

/** A rule that matches an element, and where it stands in the cascade. */
interface Matched {
  selector: string;
  /** The states the rule waits for, such as "focus-visible". Empty for a rule that always holds. */
  states: string[];
  /** The at-rule the rule is inside, such as "@media (min-width: 880px)", or none. */
  inside: string;
  weight: Weight;
  order: number;
  decls: { prop: string; value: string; important: boolean }[];
}

/** The rules that match an element, weakest first. `underAState` matches a rule that waits for a state too. */
function rulesFor(sheets: Parsed[], el: El, pseudo: string, underAState = false): Matched[] {
  const out: Matched[] = [];
  for (const { root } of sheets) {
    root.walkRules((rule) => {
      // A selector list is read one selector at a time. No selector has parentheses, so no comma is inside one.
      for (const text of rule.selector.split(',')) {
        const selector = selectorOf(text);
        if (!matches(selector, el, pseudo, underAState)) continue;
        const parent = rule.parent;
        const at = parent?.type === 'atrule' ? parent : undefined;
        out.push({
          selector: text.trim(),
          states: selector.flatMap((one) => one.states).filter((state) => state !== 'root'),
          inside: at ? `@${at.name} ${at.params}` : '',
          weight: specificity(selector),
          order: out.length,
          decls: rule.nodes
            .filter((node): node is Declaration => node.type === 'decl')
            .map((decl) => ({ prop: decl.prop, value: decl.value, important: !!decl.important })),
        });
      }
    });
  }
  return out.sort((a, b) => compare(a.weight, b.weight) || a.order - b.order);
}

/** The declaration that wins for a property. A shorthand stands in for its longhand, so "background" fills in "background-color". */
function winner(rules: Matched[], props: string[]): { prop: string; value: string; important: boolean } | undefined {
  let best: { prop: string; value: string; important: boolean } | undefined;
  for (const rule of rules) {
    for (const decl of rule.decls) {
      if (!props.includes(decl.prop)) continue;
      if (!best || decl.important || !best.important) best = decl;
    }
  }
  return best;
}

/** The declarations that could change the colour of a text or what it is drawn on. */
const COLOUR_LIKE = ['color', 'background', 'background-color', 'opacity'];

/**
 * A rule that waits for a state, or that sits inside an at-rule, may hold a colour this check would not see. The
 * check stops on one that touches a colour, rather than read past it.
 */
function refuseWhatItCannotRead(sheets: Parsed[], el: El): void {
  for (const rule of [...rulesFor(sheets, el, '', true), ...rulesFor(sheets, el, 'placeholder', true)]) {
    if (!rule.states.length && !rule.inside) continue;
    const changes = rule.decls.filter((decl) => COLOUR_LIKE.includes(decl.prop));
    if (changes.length) {
      throw new Error(`This check cannot read "${rule.inside ? `${rule.inside} ` : ''}${rule.selector}", which changes ${changes.map((d) => d.prop).join(', ')}.`);
    }
  }
}

/** The role a colour is written as: "var(--field)" is the role field, and a token of the theme resolves to one. */
function roleOf(sheets: Parsed[], el: El, value: string, seen: Set<string> = new Set()): Role {
  const text = value.trim();
  const ref = /^var\(--([\w-]+)\)$/.exec(text);
  if (!ref) throw new Error(`This check cannot read "${text}" as a colour role.`);
  const name = ref[1]!;
  // The roles themselves are not in a stylesheet: a page writes them on <html>, as F.4 says.
  if ((COLOUR_ROLES as readonly string[]).includes(name)) return name as Role;
  if (seen.has(name)) throw new Error(`"--${name}" is defined by way of itself.`);
  for (let node: El | undefined = el; node; node = node.parent) {
    const declared = winner(rulesFor(sheets, node, ''), [`--${name}`]);
    if (declared) return roleOf(sheets, node, declared.value, new Set([...seen, name]));
  }
  throw new Error(`Nothing in the stylesheets sets "--${name}", which "${text}" needs.`);
}

/** The role of the text colour an element inherits or sets. */
function textColourOf(sheets: Parsed[], el: El): Role {
  for (let node: El | undefined = el; node; node = node.parent) {
    const colour = winner(rulesFor(sheets, node, ''), ['color']);
    if (colour && colour.value.trim() !== 'inherit') return roleOf(sheets, node, colour.value);
  }
  throw new Error('Nothing in the stylesheets gives the field a text colour.');
}

const SEE_THROUGH = /^(transparent|none|initial|unset|revert)$/;

/**
 * The role a field is filled with. A field control that no stylesheet fills has the browser's own fill, which is not
 * a role, so nothing is returned for it. A field that is see-through is read on what is behind it.
 */
function fillOf(sheets: Parsed[], el: El): Role | undefined {
  refuseWhatItCannotRead(sheets, el);
  const own = winner(rulesFor(sheets, el, ''), ['background', 'background-color']);
  if (!own) return undefined;
  if (!SEE_THROUGH.test(own.value.trim())) return roleOf(sheets, el, own.value);
  for (let node = el.parent; node; node = node.parent) {
    refuseWhatItCannotRead(sheets, node);
    const behind = winner(rulesFor(sheets, node, ''), ['background', 'background-color']);
    if (behind && !SEE_THROUGH.test(behind.value.trim())) return roleOf(sheets, node, behind.value);
  }
  throw new Error(`This check cannot read what a see-through field is drawn on: nothing behind "${el.tag}" has a fill.`);
}

/** The hint of a field, as its "::placeholder" is drawn: the role of its colour and the opacity it is drawn at. */
function hintOf(sheets: Parsed[], el: El): { role: Role; opacity: number } | undefined {
  refuseWhatItCannotRead(sheets, el);
  const colour = winner(rulesFor(sheets, el, 'placeholder'), ['color']);
  // No rule gives the hint a colour, so the browser's own stylesheet does.
  if (!colour) return undefined;
  const role = colour.value.trim() === 'inherit' ? textColourOf(sheets, el) : roleOf(sheets, el, colour.value);
  const opacity = winner(rulesFor(sheets, el, 'placeholder'), ['opacity']);
  if (opacity && !/^(?:\d*\.)?\d+$/.test(opacity.value.trim())) {
    throw new Error(`This check cannot read the opacity of a hint, which is "${opacity.value}".`);
  }
  return { role, opacity: opacity ? Number(opacity.value) : 1 };
}

// ---------- The field, on every band it stands in ----------

const BANDS = ['page', 'surface', 'tint', 'dark'] as const;
type Control = 'input' | 'textarea';
/** A field control, on a band, with the shared parts alone or in the form card of contact-1, which stands on the dark band. */
interface Where {
  control: Control;
  band: (typeof BANDS)[number];
  card: boolean;
}
const placeOf = (where: Where): string =>
  `${where.control} ${where.card ? 'in the form card of contact-1 on the dark band' : `with the shared parts alone on the ${where.band} band`}`;
const WHERE: Where[] = [
  ...BANDS.flatMap((band): Where[] => [{ control: 'input', band, card: false }, { control: 'textarea', band, card: false }]),
  { control: 'input', band: 'dark', card: true },
  { control: 'textarea', band: 'dark', card: true },
];

/** The element of a field control, with every element above it that a selector can see. */
function fieldIn(where: Where): El {
  const html: El = { tag: 'html', attrs: { 'data-theme': 'sunlit' } };
  const body: El = { tag: 'body', parent: html };
  const main: El = { tag: 'main', parent: body };
  const section: El = {
    tag: 'section',
    classes: where.card ? ['s-contact-1', 'ui-band-dark'] : [`ui-band-${where.band}`],
    attrs: { 'data-band': where.band },
    parent: main,
  };
  const grid: El = { tag: 'div', classes: where.card ? ['ui-container', 's-contact-1-grid'] : ['ui-container'], parent: section };
  const card: El = where.card ? { tag: 'div', classes: ['s-contact-1-card'], parent: grid } : grid;
  const form: El = { tag: 'form', classes: ['ui-form', 'ui-form-card'], parent: card };
  const field: El = { tag: 'div', classes: ['ui-field'], parent: form };
  return { tag: where.control, attrs: { placeholder: '' }, parent: field };
}

/** What the stylesheets say of one field control. */
interface Reading {
  where: Where;
  /** The role of the fill, or nothing when the fill is the browser's own. */
  fill?: Role;
  /** The hint, or nothing when no rule gives it a colour. */
  hint?: { role: Role; opacity: number };
}

/** A pair of roles, as "muted on field". */
interface Pair {
  pair: string;
  fg: Role;
  bg: Role;
}

const parse = (sheets: Sheet[]): Parsed[] => sheets.map(({ css }) => ({ root: postcss.parse(css) }));

const read = (sheets: Parsed[], where: Where): Reading => {
  const control = fieldIn(where);
  return { where, fill: fillOf(sheets, control), hint: hintOf(sheets, control) };
};

// ---------- What the check holds ----------

/** The fault of issue #58, for one place: no rule gives the hint a colour, so the browser's own grey is drawn. */
const noColour = (where: Where): string =>
  `the ${placeOf(where)}: no rule selects "::placeholder", so the browser's own grey is drawn`;

/** The hint of a reading. When no rule gives it a colour, this says so, because nothing else can be read of it. */
function theHint(reading: Reading): { role: Role; opacity: number } {
  if (reading.hint) return reading.hint;
  throw new Error(
    `No rule of the stylesheets gives the hint of a field a colour. For the ${placeOf(reading.where)}, nothing selects "::placeholder", `
      + 'so the browser draws the hint in its own grey. That grey is not a role, and no pair of the verifier looks at it.',
  );
}

/** Where the hint has no colour of its own, or is not drawn at full strength. Empty when all is well. */
function colourProblems(sheets: Parsed[]): string[] {
  return WHERE.flatMap((where) => {
    const hint = read(sheets, where).hint;
    if (!hint) return [noColour(where)];
    return hint.opacity === 1 ? [] : [`the ${placeOf(where)}: the hint is drawn at opacity ${hint.opacity}`];
  });
}

/** Why the browser's own fill is under a hint: no stylesheet fills the control, and the browser's fill is not a role. */
const noFill = (where: Where): string =>
  `the ${placeOf(where)}: no stylesheet gives the control a fill, so its hint is drawn on the browser's own fill, which is not a role`;

/** Where a control has a hint and no fill from the stylesheets. Empty when all is well. */
function fillProblems(sheets: Parsed[]): string[] {
  return WHERE.flatMap((where) => {
    const { fill, hint } = read(sheets, where);
    // Until a rule gives the hint a colour there is nothing to draw on a fill: that fault is reported by colourProblems.
    return !hint || fill ? [] : [noFill(where)];
  });
}

/** The pairs the hint is drawn on, each once. A control whose fill is the browser's own is in none. */
function pairsIn(sheets: Parsed[]): Pair[] {
  const pairs = new Map<string, { fg: Role; bg: Role }>();
  for (const where of WHERE) {
    const reading = read(sheets, where);
    if (reading.fill) pairs.set(`${theHint(reading).role} on ${reading.fill}`, { fg: theHint(reading).role, bg: reading.fill });
  }
  return [...pairs].map(([pair, roles]) => ({ pair, ...roles }));
}

/** Where the hint is not drawn on one fill, or where the verifier does not hold that pair at 4.5:1. Empty when all is well. */
function pairProblems(sheets: Parsed[]): string[] {
  const pairs = pairsIn(sheets);
  if (pairs.length === 0) return ['no stylesheet gives a field a fill, so the hint has no pair to read'];
  if (pairs.length !== 1) return [`the hint is drawn on ${pairs.map((one) => one.pair).join(' and on ')}, which is not one pair`];
  const { pair, fg, bg } = pairs[0]!;
  return REQUIRED_PAIRS.some((rule) => rule.fg === fg && rule.bg === bg && rule.min === 4.5)
    ? []
    : [`the verifier holds no pair for ${pair} at 4.5:1`];
}

/** Every colour set: each preset on both bases, and the brand colours derive.test.ts tries on both bases. */
function colourSets(): { name: string; roles: Record<Role, string> }[] {
  const bases = ['light', 'dark'] as const;
  return [
    ...COLOUR_PRESETS.flatMap((preset) => bases.map((base) => ({ name: `${preset.id} on a ${base} base`, choice: { preset: preset.id }, base }))),
    ...['#2ec4b6', '#f49a7a', '#111827', '#facc15', '#ffffff', '#000000', '#ff00ff', '#65a30d'].flatMap((brand) =>
      bases.map((base) => ({ name: `a brand colour ${brand} on a ${base} base`, choice: { brand }, base })),
    ),
  ].map((one) => ({ name: one.name, roles: resolveColourSet(one.choice, one.base).roles }));
}

const sheetsOf = (): Parsed[] => parse(styleSheets());

describe('the hint of a field', () => {
  it('has a colour of its own in the stylesheets: a role, drawn at full strength, on every band a field stands in', () => {
    expect(colourProblems(sheetsOf())).toEqual([]);
  });

  it('is drawn on a fill the stylesheets give the field, the same one everywhere, and the verifier holds that pair at 4.5:1', () => {
    const sheets = sheetsOf();
    // A control that no stylesheet fills has the browser's own fill, which is not a role and which no pair can be
    // read on. So every control of a field that shows a hint must be filled by the stylesheets, on every band.
    console.log(`The hint: ${pairsIn(sheets).map((one) => `--${one.fg} on --${one.bg}`).join(', ')}.`);
    expect(fillProblems(sheets)).toEqual([]);
    expect(pairProblems(sheets)).toEqual([]);
  });

  it('reaches 4.5:1 on the fill of the field for every colour set', () => {
    const pair = pairsIn(sheetsOf())[0];
    if (!pair) throw new Error('The stylesheets give the hint no pair to read.');
    const ratios = colourSets().map((one) => ({ name: one.name, ratio: contrast(one.roles[pair.fg]!, one.roles[pair.bg]!) }));
    const lowest = ratios.reduce((a, b) => (a.ratio <= b.ratio ? a : b));
    const highest = ratios.reduce((a, b) => (a.ratio >= b.ratio ? a : b));
    console.log(`The hint on the fill, ${pair.pair}, over ${ratios.length} colour sets: lowest ${lowest.ratio.toFixed(2)}:1 (${lowest.name}), highest ${highest.ratio.toFixed(2)}:1 (${highest.name}).`);
    expect(ratios.filter((one) => one.ratio < 4.5), `the hint as ${pair.pair}`).toEqual([]);
  });
});

// What follows proves that the check can fail, as vision.md asks of every check. Each fault is put into a copy of
// the stylesheet of the shared parts, where the rule of the hint lives, so the plan's own text is never touched.

/** The stylesheets with a fault put into the shared parts. `plant` is given the stylesheet and its rules of the hint. */
function withAFaultInParts(plant: (root: Root, hints: Rule[]) => void): { sheets: Parsed[]; proven: boolean } {
  const parts = styleSheets().find((one) => one.name.includes('parts.css'));
  if (!parts) throw new Error('The stylesheets have no shared parts.');
  const root = postcss.parse(parts.css);
  const hints: Rule[] = [];
  root.walkRules((rule) => {
    if (rule.selector.includes('::placeholder')) hints.push(rule);
  });
  if (!hints.length) throw new Error('The stylesheet of the shared parts has no rule that selects "::placeholder", so no fault can be put into it.');
  plant(root, hints);
  const css = root.toString();
  return {
    sheets: parse(styleSheets().map((one) => (one.css === parts.css ? { name: one.name, css } : one))),
    proven: css !== parts.css,
  };
}

const greyEverywhere = (): string[] => WHERE.map((where) => noColour(where));

describe('the same check on a stylesheet with a fault put into it', () => {
  it('reports the hint that no rule gives a colour, which is the stylesheet before the fix', () => {
    const faulty = withAFaultInParts((_root, hints) => hints.forEach((rule) => rule.remove()));
    expect(faulty.proven).toBe(true);
    expect(colourProblems(faulty.sheets)).toEqual(greyEverywhere());
    expect(() => pairProblems(faulty.sheets)).toThrow('No rule of the stylesheets gives the hint of a field a colour.');
  });

  it('reports a hint in a role that is too close to the fill of the field', () => {
    const faulty = withAFaultInParts((_root, hints) => hints.forEach((rule) => rule.walkDecls('color', (decl) => {
      decl.value = 'var(--tint)';
    })));
    expect(faulty.proven).toBe(true);
    expect(colourProblems(faulty.sheets)).toEqual([]);
    expect(pairProblems(faulty.sheets)).toEqual(['the verifier holds no pair for tint on field at 4.5:1']);
    const { pair, fg, bg } = pairsIn(faulty.sheets)[0]!;
    const failing = colourSets().filter((one) => contrast(one.roles[fg]!, one.roles[bg]!) < 4.5);
    expect(pair).toBe('tint on field');
    expect(failing).toHaveLength(colourSets().length);
  });

  it('reports a hint that is not drawn at full strength', () => {
    const faulty = withAFaultInParts((_root, hints) => hints.forEach((rule) => {
      rule.walkDecls('opacity', (decl) => {
        decl.value = '0.5';
      });
      if (!rule.nodes.some((node) => node.type === 'decl' && node.prop === 'opacity')) rule.append({ prop: 'opacity', value: '0.5' });
    }));
    expect(faulty.proven).toBe(true);
    expect(colourProblems(faulty.sheets)).toEqual(WHERE.map((where) => `the ${placeOf(where)}: the hint is drawn at opacity 0.5`));
  });

  it('reports a hint that takes another role on one band, so that it is not one pair', () => {
    const faulty = withAFaultInParts((root) => root.append({ selector: '.ui-band-dark .ui-field input::placeholder', nodes: [{ prop: 'color', value: 'var(--on-dark)' }] }));
    expect(faulty.proven).toBe(true);
    expect(colourProblems(faulty.sheets)).toEqual([]);
    expect(pairProblems(faulty.sheets)).toEqual(['the hint is drawn on muted on field and on on-dark on field, which is not one pair']);
  });

  it('reports a control that no stylesheet fills, because its hint is then drawn on the fill the browser gives it', () => {
    // The text area is taken out of the rule that fills a field. On a dark base the hint is then a light --muted on
    // the browser's white fill: 2.15:1, measured before this rule covered the text area.
    const faulty = withAFaultInParts((root) => root.walkRules((rule) => {
      const fills = rule.nodes.some((node) => node.type === 'decl' && node.prop === 'background');
      if (!fills || !rule.selector.includes('textarea')) return;
      const kept = rule.selector.split(',').filter((one) => !one.includes('textarea'));
      if (kept.length) rule.selector = kept.join(',\n');
      else rule.remove();
    }));
    expect(faulty.proven).toBe(true);
    expect(colourProblems(faulty.sheets)).toEqual([]);
    expect(fillProblems(faulty.sheets)).toEqual(BANDS.map((band) => noFill({ control: 'textarea', band, card: false })));
  });
});
