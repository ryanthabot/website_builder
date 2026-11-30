import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import postcss, { type Declaration, type Root, type Rule } from 'postcss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import { buildExportStyles, rolesAsStyle } from '../../src/site/generator/styles';
import { renderBody } from '../../src/site/generator/render';
import type { ColourChoice, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { getTheme } from '../../src/site/themes';
import { contrast, fromLch } from '../../src/site/tokens/colour';
import { COLOUR_PRESETS, resolveColourSet } from '../../src/site/tokens/presets';
import { COLOUR_ROLES, REQUIRED_PAIRS, type Role } from '../../src/site/tokens/roles';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

/**
 * Issue #96. D.1 draws a ring around whatever has the keyboard focus, `:focus-visible { outline: 3px solid
 * var(--ink); outline-offset: 3px; }`, and on the dark band the ring takes the accent colour of that band:
 * `.ui-band-dark :focus-visible { outline-color: var(--action-light); }`. That rule reached into a card on the dark
 * band. A card is drawn on `--card-bg`, which both themes the plan gives a stylesheet for fill with `--surface`, and
 * a ring is drawn outside the thing that has the focus, on what is behind it. So under a light-base theme the ring in
 * a card was `--action-light` on `--surface`, and the verifier holds `--action-light` to 4.5:1 on the two dark bands
 * only.
 *
 * Measured by this file before the change, in a card on the dark band. The ring of a link and of each of the three
 * buttons was `--action-light` on `--surface`. Under Sunlit, a light base, it was under 3:1 for 18 of 18 presets and
 * brand colours, Teal and sun at 1.49:1 and a white brand colour at 1.00:1, and for 10,000 of 10,000 random brand
 * colours, the lowest at 1.28:1. On a dark base the card is dark too, and every colour set passes by measurement,
 * since issue #84 had Teal and sun worked out from its brand there. But no pair of the verifier holds the ring there
 * either. The form card of E.6 had the same ring on its select, its text area and its button: it is a light card too,
 * which the contact layout fills, and it is no `.ui-card`. Chromium drew the same from the plan's own blocks, with
 * real Tab presses.
 *
 * The kit's baseline asks for a visible focus ring on every interactive element. Issue #55, whose fourth item this
 * is, holds the ring in a card on the dark band to 3:1 or more against what it sits on. 3:1 is the least that WCAG
 * 2.2 asks of a focus indicator, in 1.4.11 Non-text Contrast and in 2.4.13 Focus Appearance (2.4.11 is Focus Not Obscured
 * (Minimum)).
 *
 * D.3 now gives a card and the form card the ring of a page band: `.ui-card :focus-visible, .ui-form-card
 * :focus-visible { outline-color: var(--ink); }`. The rule has the weight of the base's rule for the dark band and
 * comes after it in the stack of F.5, so it wins there. It is no heavier than that, so the ring a field sets for
 * itself, and the ring of a field in error, still win in a card. After the change the lowest ring on the dark band
 * measures 5.14:1, the ring of a field, over the 10,000 random brand colours.
 *
 * The check reads the stylesheets of a page, as F.5 stacks them, and works out through the cascade the ring of each
 * thing that can take focus in three places: in a card on the dark band, in the form card of contact-1 on the dark
 * band, and in a card on the page band of its fill. It holds five things:
 * - Every rule that draws, moves or takes away a ring, in a theme, in the base, in the shared parts or in contact-1,
 *   is read for something here.
 * - The ring of each thing on the dark band is in a role the verifier holds to 3:1 on the fill behind it.
 * - Each of those pairs reaches 3:1 for every colour set.
 * - A card on the dark band draws each ring as a card on the page band of its fill does, so that nothing of the dark
 *   band reaches into the card. A rule heavy enough to cover the rings a field sets for itself, as
 *   `.ui-band-dark .ui-card :focus-visible` is, would still reach 3:1 everywhere, and only this holds it.
 * - The same things in a card on the page band are held the same way, so that the dark band alone is at fault.
 *
 * Every control of a field is read, in a field and in a field in error. On `main` D.3 gives a ring to the input alone,
 * so a select and a text area in a card take the ring of the card, as a link does. Pull request #77 gives the text area
 * and the select a ring of their own too, and a red one in a field in error (issue #71). Which controls have a ring of
 * their own is read from the stylesheet of the shared parts, so that each thing is held to the ring the stylesheet
 * gives it, and not to the one it gave when this file was written (issue #112): a rule of a field is never read for
 * nothing, and what took the ring of the band before the fix is what has no ring of its own.
 *
 * It stops on anything it cannot read, so it cannot pass by overlooking a line: a ring whose colour is not a role, a
 * rule that changes a ring, or a fill behind one, under a state this check does not read or inside an at-rule, a
 * thing that shows no ring under focus, a ring whose offset is not a plain length of 0 or more (because then it is
 * drawn on the thing itself), and a card filled with a role no page band has. A section of the plan is found by its
 * heading and a stylesheet by its file, never by line number.
 *
 * Not read here: a field that stands directly on the dark band with no card around it.
 *
 * Issue #288, at the end of this file. A layout can fill a box with `--highlight` and hold in it something that takes
 * the focus: the ring is then drawn on the highlight, where no rule of the base or of the shared parts gives it a
 * colour. Before the fix the ring of cta-1 and of pricing-5 was `--ink` on `--highlight`, a pair no rule of the verifier
 * holds, at 1.32:1 under Bold and at 1.21:1 under Creative. The layouts are not listed by hand: every layout is drawn
 * in Chromium with the wording of its fixture, and a thing is found when the nearest fill behind it is the colour of
 * `--highlight`. The ring of each thing found is then read here through the cascade, with the stylesheet of its layout
 * in the stack after the shared parts, as F.5 stacks it, and is held as the rings above are.
 *
 * Issue #294, at the end of this file. A section on the dark band can hold a box a layout fills with the colour of a page
 * band, as hero-7 fills its bar with --surface, and the rule of the base for the dark band reaches into it as it reached
 * into a card. The finder now draws every kind of thing that takes the focus, a field's input, select and text area with
 * the links and the buttons, and finds a thing also when the nearest fill behind it is the colour of one of the three page
 * bands while the thing stands in a section on the dark band. Before the fix the ring of each button in the bar of hero-7
 * was --action-light on --surface, at 1.49:1 under Sunlit and under 3:1 under the eight themes with a light base.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
const STYLES = 'src/site/themes/styles';

/** The stylesheets that draw a ring and what is behind it, each with the heading of the plan that gives it until a task makes it. */
const BASE: readonly [file: string, heading: RegExp] = ['src/site/themes/styles/base.css', /^### D\.1 /];
const PARTS: readonly [file: string, heading: RegExp] = ['src/site/parts/parts.css', /^### D\.3 /];

/** The stylesheet of contact-1, which holds the form card of E.6. Task 1.9 makes it; until then the reference layouts of E.5 give it. */
const CONTACT = 'src/site/sections/contact/1/style.css';

/** The least contrast of a focus ring against what it is drawn on. */
const RING_MIN = 3;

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

/** The stylesheet of the base: the file Task 1.6 makes, and until then the block of D.1. */
const baseCss = (): string => fileOrPlan(...BASE);

/** The stylesheet of the shared parts: the file Task 1.6 makes, and until then the block of D.3. */
const partsCss = (): string => fileOrPlan(...PARTS);

/** The stylesheet of contact-1: the file Task 1.9 makes, and until then the reference layout of E.5. */
const contactCss = (): string => (existsSync(join(ROOT, CONTACT)) ? readFileSync(join(ROOT, CONTACT), 'utf8') : REFERENCE_LAYOUTS[CONTACT] ?? '');

/**
 * The controls a rule of the shared parts gives a ring of their own, under focus, in the order the rule names them. D.3
 * on `main` reaches the input alone; pull request #77 joins the text area and the select (issue #71). It stops when the
 * stylesheet gives no ring to an input, which is no stylesheet of a field.
 */
const OWN_RING: readonly string[] = (() => {
  const found: string[] = [];
  postcss.parse(partsCss()).walkRules((rule) => {
    for (const text of rule.selector.split(',')) {
      const control = /^\.ui-field (input|textarea|select):focus-visible$/.exec(text.trim())?.[1];
      if (control && !found.includes(control)) found.push(control);
    }
  });
  if (!found.includes('input')) throw new Error('This check cannot read the rings a field sets for itself: the stylesheet of the shared parts gives no ring to an input.');
  return found;
})();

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
  if (!out.length) throw new Error('No theme has a stylesheet this check can read, so no ring of no theme was read.');
  return out;
}

// ---------- The page, as a selector sees it ----------

type Band = 'page' | 'surface' | 'tint' | 'dark';

/** An element of a page as a selector sees it: its tag, its classes, its attributes and the element above it. */
type El = { tag: string; classes: string[]; attrs?: Record<string, string>; parent?: El };

/** `<main>` of a page whose `<html>` carries the theme. */
function mainOf(theme: Theme): El {
  const html: El = { tag: 'html', classes: [], attrs: { 'data-theme': theme.id } };
  const body: El = { tag: 'body', classes: [], parent: html };
  return { tag: 'main', classes: [], parent: body };
}

/** The container of a section on a band, as the `Section` and `Container` parts write them. `own` is the class of the layout on the root. */
function containerOn(theme: Theme, band: Band, own: string[] = []): El {
  const section: El = { tag: 'section', classes: [...own, `ui-band-${band}`], attrs: { 'data-band': band }, parent: mainOf(theme) };
  return { tag: 'div', classes: ['ui-container'], parent: section };
}

/** A card, as the `Card` part writes it, in a section on a band. */
const cardIn = (theme: Theme, band: Band): El => ({ tag: 'div', classes: ['ui-card'], parent: containerOn(theme, band) });

/** The form card of E.6 in contact-1, on the dark band, as the reference layout of E.5 writes it. */
function formCardIn(theme: Theme): El {
  const grid: El = { ...containerOn(theme, 'dark', ['s-contact-1']), classes: ['ui-container', 's-contact-1-grid'] };
  const card: El = { tag: 'div', classes: ['s-contact-1-card'], parent: grid };
  return { tag: 'form', classes: ['ui-form', 'ui-form-card'], parent: card };
}

// ---------- What can take focus ----------

/** What stands between the card and a thing, when something does. */
const WITHIN: Record<string, string[]> = {
  'a field': ['ui-field'],
  'a field in error': ['ui-field', 'ui-field-error'],
};

/** One thing that a visitor can move the keyboard focus to. `Button` renders an `a` or a `button`, so a button is read as each. */
interface Focusable {
  /** How a report names it: "the ring of a link in a card on the dark band". */
  name: string;
  /** The tags it is written as. Each is read. */
  tags: string[];
  classes: string[];
  within?: keyof typeof WITHIN;
}

/** The three controls of a field, and how a report names what a visitor does with each. */
const CONTROLS: { tag: string; name: string }[] = [
  { tag: 'input', name: 'what a visitor types in a field' },
  { tag: 'select', name: 'a choice offered in a field' },
  { tag: 'textarea', name: 'a message typed in a field' },
];

/** The controls of a field, as things that take the focus: in a field, or in a field in error. */
const inAField = (within: keyof typeof WITHIN): Focusable[] =>
  CONTROLS.map(({ tag, name }): Focusable => ({ name: within === 'a field in error' ? `${name} in error` : name, tags: [tag], classes: [], within }));

/** What a `.ui-card` can hold, as the shared parts write it: every control of a field, in a field and in a field in error. */
const IN_A_CARD: readonly Focusable[] = [
  { name: 'a link', tags: ['a'], classes: ['ui-link'] },
  { name: 'a primary button', tags: ['a', 'button'], classes: ['ui-btn', 'ui-btn-primary'] },
  { name: 'a secondary button', tags: ['a', 'button'], classes: ['ui-btn', 'ui-btn-secondary'] },
  { name: 'a ghost button', tags: ['a', 'button'], classes: ['ui-btn', 'ui-btn-ghost'] },
  ...inAField('a field'),
  ...inAField('a field in error'),
];

/** What the form of E.6 holds that can take the focus: the three controls of its fields, and its button. */
const IN_THE_FORM: readonly Focusable[] = [...inAField('a field'), { name: 'a primary button', tags: ['button'], classes: ['ui-btn', 'ui-btn-primary'] }];

/** A thing as it stands where it is put, with the tag it is read as: in a field when it is one, and there in what holds it. */
function thingIn(thing: Focusable, tag: string, el: El): El {
  const above = thing.within ? ({ tag: 'div', classes: WITHIN[thing.within]!, parent: el } satisfies El) : el;
  return { tag, classes: thing.classes, parent: above };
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
 * One selector as its compounds, from left to right. The stylesheets of a theme, of the base, of the shared parts and
 * of contact-1 write a selector with a tag, a class, an attribute, a pseudo-class, and a space or ">" between
 * compounds. Anything else stops the check, so a selector it cannot read is never passed over as one that does not
 * match.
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

/** The declarations that could change a colour or what is drawn on. */
const COLOUR_LIKE = /^(color|background|background-color|opacity)$/;

/** The declarations that could draw a ring, move it or take it away. */
const RING_LIKE = /^outline(?:-(?:color|style|width|offset))?$/;

/** Whether a rule could draw, move or take away a ring, or change a colour or what is drawn on. */
const touchesWhatIsRead = (rule: Rule): boolean =>
  rule.nodes.some((node) => node.type === 'decl' && (RING_LIKE.test(node.prop) || COLOUR_LIKE.test(node.prop)));

/** Whether a rule stands inside `@keyframes`: it selects no element, since "0%, 100%" names a point of the animation. */
const inKeyframes = (rule: Rule): boolean => rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name);

/**
 * The rules that select an element, weakest first. A rule that waits for a state is among them only when the reading lets it hold.
 * A rule inside `@keyframes` selects nothing. A selector this check cannot read is passed when its rule sets nothing that could
 * draw a ring or change what is drawn on (the layouts write their grids with "+", ":nth-child()" and ":has()"): such a rule cannot
 * change anything read here. One that could, stops the check, so that it is never passed over as one that does not match.
 */
function rulesFor(sheets: Root[], el: El, under: States = []): Matched[] {
  const out: Matched[] = [];
  for (const root of sheets) {
    root.walkRules((rule) => {
      if (inKeyframes(rule)) return;
      // A selector list is read one selector at a time. No selector has parentheses, so no comma is inside one.
      for (const text of rule.selector.split(',')) {
        let selector: Compound[];
        try {
          selector = selectorOf(text);
        } catch (error) {
          if (touchesWhatIsRead(rule)) throw error;
          continue;
        }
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

/** The states in which a ring is read: the thing has the focus, and shows that it has it. A rule for ":focus" holds then too. */
const FOCUS: readonly string[] = ['focus-visible', 'focus'];

/**
 * A rule that waits for a state this check does not read, or that sits inside an at-rule, may change something this
 * check would not see. The check stops on one that touches what `like` names, rather than read past it.
 */
function refuseWhatItCannotRead(sheets: Root[], el: El, like: RegExp): void {
  for (const rule of rulesFor(sheets, el, 'any')) {
    if (!rule.inside && rule.states.every((state) => FOCUS.includes(state))) continue;
    const touched = rule.decls.filter((decl) => like.test(decl.prop));
    if (touched.length) {
      throw new Error(`This check cannot read "${rule.inside ? `${rule.inside} ` : ''}${rule.selector}", which changes ${touched.map((one) => one.prop).join(', ')}.`);
    }
  }
}

/** What no stylesheet draws anything with: a reader looks past it to what is behind. */
const SEE_THROUGH = /^(transparent|none|inherit|currentcolor|initial|unset|revert)$/i;

/**
 * The role a colour is written as: a role itself, or a token of the theme, such as `--card-bg`, that names one.
 * Anything else stops the check.
 */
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

/** The line styles an outline can be written with. "auto" is the browser's own ring. */
const LINE_STYLE = /^(auto|none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)$/i;

/** A width as a stylesheet writes one: a length, or one of the three words. */
const IS_WIDTH = /^-?(?:\d*\.)?\d+(?:px|rem|em|vw|vh|%)?$|^(?:thin|medium|thick)$/;

/** The three parts of an outline, as CSS names them. The prose of this file says "colour"; CSS says "outline-color", and no other spelling is read. */
type RingPart = 'width' | 'style' | 'color';

/** The three parts of an "outline" written in one, as "3px solid var(--ink)". A part that is left out is "". */
function splitOutline(value: string): Record<RingPart, string> {
  const out: Record<RingPart, string> = { width: '', style: '', color: '' };
  for (const token of value.trim().split(/\s+/)) {
    if (LINE_STYLE.test(token)) out.style = token;
    else if (IS_WIDTH.test(token)) out.width = token;
    else if (!out.color) out.color = token;
    else throw new Error(`This check cannot read the outline "${value.trim()}".`);
  }
  return out;
}

/** A stylesheet, or a scratch copy of one, as the check takes it. `layout` is the stylesheet of the one layout a page holds, stacked after the shared parts (F.5). */
interface Styles {
  base?: string;
  parts?: string;
  layout?: string;
  contact?: string;
}

/**
 * The stylesheets that draw a ring and what is behind it, parsed, in the order F.5 stacks them: the theme, the base,
 * the shared parts, the stylesheet of the layout and the stylesheet of contact-1, which holds the form card. The base,
 * the shared parts, the layout and contact-1 are given as text, so that a scratch copy can be read in their place.
 */
function sheetsOf(theme: Theme, styles: Styles = {}): Root[] {
  return [
    postcss.parse(theme.css),
    postcss.parse(styles.base ?? baseCss()),
    postcss.parse(styles.parts ?? partsCss()),
    postcss.parse(styles.layout ?? ''),
    postcss.parse(styles.contact ?? contactCss()),
  ];
}

/** The colour of the nearest fill from an element up: its own, or the nearest one behind it. A rule it cannot read on the way stops the check. */
function fillFrom(sheets: Root[], el: El | undefined, missing: string): string {
  for (let node = el; node; node = node.parent) {
    refuseWhatItCannotRead(sheets, node, COLOUR_LIKE);
    const own = winner(rulesFor(sheets, node), ['background', 'background-color']);
    if (own && !SEE_THROUGH.test(own.value.trim())) return own.value.trim();
  }
  throw new Error(missing);
}

// ---------- Where rings are read ----------

/** One place where rings are read: what can take focus there, and where it stands. */
interface Place {
  /** How a report names the place in a list: "the form card of contact-1". */
  name: string;
  /** How a report names the place on a band: "a card on the dark band". */
  named: (band: Band) => string;
  things: readonly Focusable[];
  /** The band of the section the place stands in, and the element the things stand in, directly or in a field. */
  where: (theme: Theme, styles: Styles) => { band: Band; el: El };
}

/** A card on the dark band: where the issue was measured. */
const ON_THE_DARK_BAND: Place = {
  name: 'a card on the dark band',
  named: () => 'a card on the dark band',
  things: IN_A_CARD,
  where: (theme) => ({ band: 'dark', el: cardIn(theme, 'dark') }),
};

/** The form card of E.6 in contact-1, which stands on the dark band: the kit's own case, and no `.ui-card`. */
const IN_THE_FORM_CARD: Place = {
  name: 'the form card of contact-1',
  named: () => 'the form card of contact-1 on the dark band',
  things: IN_THE_FORM,
  where: (theme) => ({ band: 'dark', el: formCardIn(theme) }),
};

/** The page band that each of the three roles of D.1 fills. */
const PAGE_BANDS: Partial<Record<Role, Band>> = { bg: 'page', surface: 'surface', tint: 'tint' };

/**
 * The page band of a card's fill: the band that is filled with the role the theme fills the card with. It stops on
 * a card filled with a role no page band has.
 */
function pageBandOf(theme: Theme, styles: Styles = {}): Band {
  const fill = roleOf(
    theme,
    fillFrom(sheetsOf(theme, styles), cardIn(theme, 'dark'), `This check cannot read what a card is drawn on, under "${theme.id}": nothing behind it has a fill.`)
  );
  const band = PAGE_BANDS[fill];
  if (!band) throw new Error(`This check cannot compare a card filled with --${fill}, under "${theme.id}": no page band has that fill.`);
  return band;
}

/** The same card as on the dark band, with nothing of the dark band around it: on the page band that its fill comes from. */
const ON_ITS_PAGE_BAND: Place = {
  name: 'a card on the page band of its fill',
  named: (band) => `a card on the ${band} band`,
  things: IN_A_CARD,
  where: (theme, styles) => {
    const band = pageBandOf(theme, styles);
    return { band, el: cardIn(theme, band) };
  },
};

/** Every place, each once. */
const PLACES: readonly Place[] = [ON_THE_DARK_BAND, IN_THE_FORM_CARD, ON_ITS_PAGE_BAND];

// ---------- The ring of one thing ----------

/** What the stylesheets say of the ring of one thing that has the focus: the role of the ring, and of the fill behind it. */
interface Reading {
  theme: Theme;
  place: Place;
  thing: Focusable;
  tag: string;
  band: Band;
  ring: Role;
  /** The role that fills what is behind the ring. */
  ground: Role;
}

/** Where the check stops on something that shows no ring under focus: `where` names the thing and its place. */
const noRing = (theme: Theme, where: string, said: string): Error =>
  new Error(`Under "${theme.id}", ${where} shows no ring under focus: ${said}.`);

/**
 * One theme, one place, and in it the ring of one thing. The ring is the element's own, so a rule it cannot read
 * there stops the check. The ring is drawn outside the element, on what is behind it: the nearest fill from the
 * element above it.
 */
function readRing(theme: Theme, place: Place, thing: Focusable, tag: string, styles: Styles = {}): Reading {
  const sheets = sheetsOf(theme, styles);
  const { band, el } = place.where(theme, styles);
  const focusable = thingIn(thing, tag, el);
  const where = `${thing.name} in ${place.named(band)}`;
  refuseWhatItCannotRead(sheets, focusable, RING_LIKE);
  // One part of the ring, as the cascade settles it: the shorthand "outline" sets each part, and a longhand sets its own.
  const part = (one: RingPart): string | undefined => {
    const own = winner(rulesFor(sheets, focusable, FOCUS), [`outline-${one}`, 'outline']);
    if (!own) return undefined;
    return own.prop === 'outline' ? splitOutline(own.value)[one] || undefined : own.value.trim();
  };
  const width = part('width');
  const style = part('style');
  const color = part('color');
  if (!style || /^(none|hidden)$/i.test(style)) throw noRing(theme, where, `its outline-style is ${style ?? 'not set'}`);
  if (width !== undefined && parseFloat(width) === 0) throw noRing(theme, where, `its outline-width is ${width}`);
  if (!color) throw noRing(theme, where, 'nothing sets the color of its outline');
  const offset = winner(rulesFor(sheets, focusable, FOCUS), ['outline-offset'])?.value.trim();
  if (offset && !/^(?:\d*\.)?\d+(?:px|rem|em)?$/.test(offset)) {
    throw new Error(`This check cannot read where the ring of ${where}, under "${theme.id}", is drawn: its outline-offset is ${offset}.`);
  }
  const ground = fillFrom(sheets, focusable.parent, `This check cannot read what is behind the ring of ${where}, under "${theme.id}": nothing behind it has a fill.`);
  return { theme, place, thing, tag, band, ring: roleOf(theme, color), ground: roleOf(theme, ground) };
}

/** Every theme, and in one place every thing that can take focus there. */
const ringsIn = (place: Place, styles: Styles = {}, of: Theme[] = themes()): Reading[] =>
  of.flatMap((theme) => place.things.flatMap((thing) => thing.tags.map((tag) => readRing(theme, place, thing, tag, styles))));

/** The two places on the dark band: a card, and the form card of contact-1. */
const onTheDarkBand = (styles: Styles = {}, of: Theme[] = themes()): Reading[] =>
  [ON_THE_DARK_BAND, IN_THE_FORM_CARD].flatMap((place) => ringsIn(place, styles, of));

/** How a report names where a thing stands: in its place, on its band. */
const stands = (one: Reading): string => `${one.thing.name} in ${one.place.named(one.band)}`;

/** What a reading is, as a report prints it: the thing, the tag it is read as, the place, and the two roles. */
const said = (one: Reading): string =>
  `Under "${one.theme.id}", the ring of ${stands(one)}, as ${'aeiou'.includes(one.tag[0]!) ? 'an' : 'a'} <${one.tag}>: --${one.ring} on --${one.ground}.`;

/** Whether the verifier holds a role to the least contrast of a ring on a fill. */
const held = (ring: Role, ground: Role): boolean => REQUIRED_PAIRS.some((rule) => rule.fg === ring && rule.bg === ground && rule.min >= RING_MIN);

/** Where no pair of the verifier holds a ring to 3:1 on what is behind it. Empty when all is well. */
function ringProblems(found: Reading[]): string[] {
  return found
    .filter((one) => !held(one.ring, one.ground))
    .map(
      (one) =>
        `Under "${one.theme.id}", the ring of ${stands(one)} is --${one.ring} on --${one.ground}, the fill behind it, `
        + `and the verifier holds no pair for --${one.ring} on --${one.ground} at ${RING_MIN}:1`
    );
}

/**
 * Where a card on the dark band draws a ring otherwise than a card on the page band of its fill. Empty when the two
 * agree. A difference is said once, in both places.
 */
function differences(theme: Theme, styles: Styles = {}): string[] {
  const out: string[] = [];
  for (const thing of ON_THE_DARK_BAND.things) {
    for (const tag of thing.tags) {
      const dark = readRing(theme, ON_THE_DARK_BAND, thing, tag, styles);
      const page = readRing(theme, ON_ITS_PAGE_BAND, thing, tag, styles);
      if (dark.ring === page.ring && dark.ground === page.ground) continue;
      out.push(
        `Under "${theme.id}", the ring of ${stands(dark)} is --${dark.ring} on --${dark.ground}, and the ring of ${stands(page)} is --${page.ring} on --${page.ground}`
      );
    }
  }
  return out;
}

/** Where a card on the dark band draws a ring otherwise than a card on a page band, in every theme. */
const allDifferences = (styles: Styles = {}, of: Theme[] = themes()): string[] => of.flatMap((theme) => differences(theme, styles));

// ---------- Every rule that draws a ring is read ----------

/**
 * The rules that draw, move or take away a ring for something no thing here stands for, so that this check would
 * never read their ring. Empty when all is well. A rule is read when it selects something here, in any place, under
 * focus. A rule for a pseudo-element selects no element.
 */
function unreadRings(styles: Styles = {}): string[] {
  const read: El[] = themes().flatMap((theme) =>
    PLACES.flatMap((place) => {
      const { el } = place.where(theme, styles);
      return place.things.flatMap((thing) => thing.tags.map((tag) => thingIn(thing, tag, el)));
    })
  );
  const sheets: [file: string, css: string][] = [
    ...themes().map((theme): [string, string] => [`${STYLES}/${theme.id}.css`, theme.css]),
    [BASE[0], styles.base ?? baseCss()],
    [PARTS[0], styles.parts ?? partsCss()],
    [CONTACT, styles.contact ?? contactCss()],
  ];
  const out: string[] = [];
  for (const [file, css] of sheets) {
    postcss.parse(css).walkRules((rule) => {
      if (!rule.nodes.some((node) => node.type === 'decl' && RING_LIKE.test(node.prop))) return;
      for (const text of rule.selector.split(',')) {
        const selector = selectorOf(text);
        if (selector.at(-1)!.pseudo) continue;
        if (read.some((el) => matches(selector, el, FOCUS))) continue;
        const last = selector.at(-1)!;
        const named = last.classes.length ? last.classes.join('.') : last.tag && last.tag !== '*' ? last.tag : `:${last.states.join(':')}`;
        out.push(`"${text.trim()}" in ${file} draws, moves or takes away a ring, and this check reads no "${named}" in a card.`);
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
  /** How many colour sets are under 3:1. */
  under: number;
  /** The lowest ratio of all, with the colour set it was measured on. */
  lowest: { ratio: number; name: string };
}

function measure(sets: ColourSet[], ring: Role, ground: Role): Measured {
  if (!sets.length) throw new Error('Nothing can be measured: no colour set was given.');
  let lowest: Measured['lowest'] | undefined;
  let under = 0;
  for (const set of sets) {
    const ratio = contrast(set.roles[ring]!, set.roles[ground]!);
    if (!lowest || ratio < lowest.ratio) lowest = { ratio, name: set.name };
    if (ratio < RING_MIN) under += 1;
  }
  return { under, lowest: lowest! };
}

/** A count as a report writes it: 10000 is "10,000". */
const withCommas = (n: number): string => n.toLocaleString('en-US');

/** One pair of the readings, with everything drawn in it, on the base of one theme: measured once. */
interface Run {
  label: string;
  base: Base;
  ring: Role;
  ground: Role;
}

/** The pairs of some readings, each once: by theme, by place and band, and by the two roles. */
function runs(found: Reading[]): Run[] {
  const groups = new Map<string, { theme: Theme; where: string; ring: Role; ground: Role; things: string[] }>();
  for (const one of found) {
    const key = `${one.theme.id}|${one.place.named(one.band)}|${one.ring}|${one.ground}`;
    const group = groups.get(key) ?? { theme: one.theme, where: one.place.named(one.band), ring: one.ring, ground: one.ground, things: [] };
    if (!group.things.includes(one.thing.name)) group.things.push(one.thing.name);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({
    base: group.theme.base,
    ring: group.ring,
    ground: group.ground,
    label: `The ring in ${group.where}, under "${group.theme.id}", of ${group.things.join(', ')}, which is --${group.ring} on --${group.ground}`,
  }));
}

/** One line for a report: what a pair measured over colour sets on a base. */
function line(run: Run, measured: Measured, howMany: number, what: string): string {
  const { lowest } = measured;
  return (
    `${run.label}. On a ${run.base} base, over ${withCommas(howMany)} ${what}: ${withCommas(measured.under)} under ${RING_MIN}:1. `
    + `The lowest is ${lowest.ratio.toFixed(2)}:1 (${lowest.name}).`
  );
}

/**
 * Where a pair is under 3:1 for a colour set. Empty when all is well. A failure gives every colour set with its
 * ratio, and says which are under, so a report holds all that was measured.
 */
function problems(run: Run, sets: ColourSet[]): string[] {
  const ratio = (set: ColourSet): number => contrast(set.roles[run.ring]!, set.roles[run.ground]!);
  const failing = sets.filter((set) => ratio(set) < RING_MIN);
  if (!failing.length) return [];
  return [
    `${run.label}. On a ${run.base} base, ${withCommas(failing.length)} of ${withCommas(sets.length)} colour sets put it under ${RING_MIN}:1. `
    + `Under ${RING_MIN}:1: ${failing.map((set) => set.name).join(', ')}. Ratios:`,
    ...sets.map((set) => `  ${set.name}: ${ratio(set).toFixed(2)}${ratio(set) < RING_MIN ? '' : ' (passes)'}`),
  ];
}

/** Where a pair of some readings is under 3:1 for a preset or for a common brand colour, on the base of each theme. Empty when all is well. */
function presetProblems(found: Reading[]): string[] {
  return runs(found).flatMap((run) => {
    const sets = colourSets(run.base);
    console.log(line(run, measure(sets, run.ring, run.ground), sets.length, 'presets and brand colours'));
    return problems(run, sets);
  });
}

/** Where a pair of some readings is under 3:1 for one of the 10,000 random brand colours, on the base of each theme. Empty when all is well. */
function randomProblems(found: Reading[]): string[] {
  return runs(found).flatMap((run) => {
    const sets = randomOn(run.base);
    const measured = measure(sets, run.ring, run.ground);
    const line_ = line(run, measured, sets.length, 'random brand colours');
    console.log(line_);
    // A sweep of many colour sets is reported by its line, and not by a list of every colour set.
    return measured.under ? [line_] : [];
  });
}

describe('the focus ring in a card on the dark band', () => {
  it('reads every rule that draws, moves or takes away a ring, in a theme, in the base, in the shared parts and in contact-1, for something in a card or in the form card', () => {
    expect(unreadRings()).toEqual([]);
  });

  it('is drawn in a role the verifier holds to 3:1 on the fill behind it, for everything in the card and in the form card of contact-1 that can take focus, in every theme', () => {
    const found = onTheDarkBand();
    for (const one of found) console.log(said(one));
    expect(ringProblems(found)).toEqual([]);
  });

  it('reaches 3:1 there for every preset and common brand colour, on the base of each theme', () => {
    expect(presetProblems(onTheDarkBand())).toEqual([]);
  });

  it('reaches 3:1 there for 10,000 random brand colours, on the base of each theme', () => {
    expect(randomProblems(onTheDarkBand())).toEqual([]);
  });

  it('draws each ring as a card on the page band of its fill does, so that nothing of the dark band reaches into the card, in every theme', () => {
    expect(allDifferences()).toEqual([]);
  });
});

// The same card with nothing of the dark band around it. The ring there was held and reached 3:1 before the fix too,
// so the fault was the dark band's alone, and not the reader's.
describe('the focus ring in a card on the page band of its fill', () => {
  it('is held to 3:1 on the fill behind it, and reaches it for every colour set, as the dark band did not', () => {
    const found = ringsIn(ON_ITS_PAGE_BAND);
    for (const one of found) console.log(said(one));
    expect(ringProblems(found)).toEqual([]);
    expect(presetProblems(found)).toEqual([]);
    expect(randomProblems(found)).toEqual([]);
  });
});

// What follows proves that the check can fail, as vision.md asks of every check. Each fault is put into a scratch
// copy of a stylesheet, so the plan's own text is never touched.

/** A copy of a stylesheet without the one-line rule whose start matches `rule`. It stops when nothing was taken out, so a fault that was not planted is never passed off as one. */
function withoutTheRule(css: string, rule: RegExp): string {
  const out = css.replace(new RegExp(`^${rule.source}[^\\n]*\\n`, 'm'), '');
  if (out === css) throw new Error(`Nothing was taken out: the stylesheet has no rule that matches ${rule}.`);
  return out;
}

/** The rule D.3 gives a card and the form card, one line, as the stylesheet of the shared parts has it. */
const RULE_OF_THE_RING = /^\.ui-card :focus-visible, \.ui-form-card :focus-visible \{ outline-color: var\(--ink\); \}/;

/** The stylesheet of the shared parts with the rule of the ring written otherwise, from its first token. It stops when nothing was changed. */
function withTheRingRuleStartedOtherwise(css: string, start: string): string {
  const out = css.replace(new RegExp(RULE_OF_THE_RING.source, 'm'), start);
  if (out === css) throw new Error(`Nothing was changed: the stylesheet has no rule that matches ${RULE_OF_THE_RING}.`);
  return out;
}

/** The thing a reports names. It stops when this check reads none by that name, so a name is never passed off as a thing. */
function thingNamed(place: Place, name: string): Focusable {
  const thing = place.things.find((one) => one.name === name);
  if (!thing) throw new Error(`This check reads no thing called "${name}" in ${place.name}.`);
  return thing;
}

/** Whether a thing has a ring of its own: a rule of a field gives one to each tag it is read as. A link and a button never have one. */
const hasItsOwnRing = (thing: Focusable): boolean => thing.tags.every((tag) => OWN_RING.includes(tag));

/** One line of a report: the ring of one thing in one place is not held, once for each tag the thing is read as. */
const unheld = (theme: string, place: Place, thing: Focusable, ring: Role, ground: Role): string[] =>
  thing.tags.map(() =>
    `Under "${theme}", the ring of ${thing.name} in ${place.named('dark')} is --${ring} on --${ground}, the fill behind it, `
    + `and the verifier holds no pair for --${ring} on --${ground} at ${RING_MIN}:1`
  );

/** One run of some readings: the pair of a place under a theme. It stops when no reading matches. */
function runOf(found: Reading[], theme: string, place: Place, pair: string): Run {
  const run = runs(found).find((one) => one.label.includes(`under "${theme}"`) && one.label.includes(`in ${place.named('dark')},`) && `${one.ring} on ${one.ground}` === pair);
  if (!run) throw new Error(`Nothing in ${place.name}, under "${theme}", was drawn in ${pair}.`);
  return run;
}

// The fault is the stylesheet before the fix: the rule of the ring taken out of a scratch copy of the shared parts.
describe('the same check on a scratch copy of the shared parts with the rule of the ring taken out', () => {
  /**
   * What had the ring of the dark band on a light card before the fix, in each place: everything that has no ring of its
   * own. On `main` a field gives a ring to its input alone, so in the form card the select, the text area and the button.
   */
  const WITH_THE_RING_OF_THE_BAND: Record<string, readonly string[]> = {
    [ON_THE_DARK_BAND.name]: ON_THE_DARK_BAND.things.filter((thing) => !hasItsOwnRing(thing)).map((thing) => thing.name),
    [IN_THE_FORM_CARD.name]: IN_THE_FORM_CARD.things.filter((thing) => !hasItsOwnRing(thing)).map((thing) => thing.name),
  };

  it('fails as it did before the fix, naming the theme, the place and the roles, and measures it under 3:1', () => {
    const before = { parts: withoutTheRule(partsCss(), RULE_OF_THE_RING) };
    const found = onTheDarkBand(before);
    expect(ringProblems(found)).toEqual(
      [ON_THE_DARK_BAND, IN_THE_FORM_CARD].flatMap((place) =>
        themes().flatMap(({ id: theme }) =>
          WITH_THE_RING_OF_THE_BAND[place.name]!.flatMap((name) => unheld(theme, place, thingNamed(place, name), 'action-light', 'surface'))
        )
      )
    );
    // What the card draws otherwise than a card on the page band of its fill: the ring of everything in it that has no
    // ring of its own. On `main` that is the link, the three buttons, and a select and a text area in a field and in a
    // field in error, where no rule of a field reaches them. A control a rule of a field gives a ring already draws the
    // ring of a page band.
    const drawn = allDifferences(before);
    expect(drawn).toEqual(
      themes().flatMap(({ id }) =>
        WITH_THE_RING_OF_THE_BAND[ON_THE_DARK_BAND.name]!.flatMap((name) => {
          const thing = thingNamed(ON_THE_DARK_BAND, name);
          return thing.tags.map(
            () => `Under "${id}", the ring of ${thing.name} in a card on the dark band is --action-light on --surface, and the ring of ${thing.name} in a card on the surface band is --ink on --surface`
          );
        })
      )
    );
    // Measured under Sunlit, as the issue measured it: on a light base every colour set is under 3:1, Teal and sun at
    // 1.49:1 and a white brand colour at 1.00:1, in the card and in the form card alike.
    const light = colourSets('light');
    for (const place of [ON_THE_DARK_BAND, IN_THE_FORM_CARD] as const) {
      const run = runOf(found, 'sunlit', place, 'action-light on surface');
      expect(measure(light, run.ring, run.ground).under, place.name).toBe(light.length);
      expect(problems(run, light), place.name).toContain('  the preset Teal and sun: 1.49');
      expect(problems(run, light), place.name).toContain('  the brand colour #ffffff: 1.00');
    }
    expect(measure(randomOn('light'), 'action-light', 'surface').under).toBe(10_000);
    // On a dark base every colour set passes by measurement, because the card is dark too. Since issue #84 Teal and sun
    // is worked out from its brand and highlight there, as the nine other presets always were. So under Bold the fault
    // is named by the pairs above, which no measurement holds, and by nothing measured.
    const dark = colourSets('dark');
    for (const place of [ON_THE_DARK_BAND, IN_THE_FORM_CARD] as const) {
      const inBold = runOf(found, 'bold', place, 'action-light on surface');
      expect(held(inBold.ring, inBold.ground), place.name).toBe(false);
      expect(measure(dark, inBold.ring, inBold.ground).under, place.name).toBe(0);
      expect(problems(inBold, dark), place.name).toEqual([]);
    }
    expect(measure(randomOn('dark'), 'action-light', 'surface').under).toBe(0);
  });

  it('fails for the form card alone when only ".ui-form-card" is taken out of the rule', () => {
    const scratch = { parts: withTheRingRuleStartedOtherwise(partsCss(), '.ui-card :focus-visible { outline-color: var(--ink); }') };
    // In the card every ring is held and is the ring of a page band.
    expect(ringProblems(ringsIn(ON_THE_DARK_BAND, scratch))).toEqual([]);
    expect(allDifferences(scratch)).toEqual([]);
    // In the form card what has no ring of its own has the ring of the dark band: on `main` the select, the text area and
    // the button. A control a rule of a field gives a ring keeps it.
    const found = ringsIn(IN_THE_FORM_CARD, scratch);
    expect(ringProblems(found)).toEqual(
      themes().flatMap(({ id: theme }) =>
        WITH_THE_RING_OF_THE_BAND[IN_THE_FORM_CARD.name]!.flatMap((name) =>
          unheld(theme, IN_THE_FORM_CARD, thingNamed(IN_THE_FORM_CARD, name), 'action-light', 'surface')
        )
      )
    );
    // One pair for the controls that keep their own ring, and one for what takes the ring of the band, under each theme on the disk.
    expect(runs(found).map((run) => `${run.ring} on ${run.ground}`)).toEqual(
      themes().flatMap(() => ['action-text on surface', 'action-light on surface'])
    );
    expect(problems(runOf(found, 'sunlit', IN_THE_FORM_CARD, 'action-light on surface'), colourSets('light'))).toContain('  the brand colour #ffffff: 1.00');
  });

  it('fails for a rule heavy enough to cover the rings a field sets for itself, although every ring still reaches 3:1', () => {
    const scratch = {
      parts: withTheRingRuleStartedOtherwise(
        partsCss(),
        '.ui-band-dark .ui-card :focus-visible, .ui-band-dark .ui-form-card :focus-visible { outline-color: var(--ink); }'
      ),
    };
    // Such a rule passes every check of contrast, in both places.
    expect(ringProblems(onTheDarkBand(scratch))).toEqual([]);
    expect(presetProblems(onTheDarkBand(scratch))).toEqual([]);
    // Only the comparison with a page band holds it. Both rules of a field weigh less than such a rule, so in the card
    // each control a field gives a ring loses it: the accent ring, and the red ring in error.
    expect(allDifferences(scratch)).toEqual(
      themes().flatMap(({ id: theme }) =>
        IN_A_CARD.filter(hasItsOwnRing).map(
          (thing) =>
            `Under "${theme}", the ring of ${thing.name} in a card on the dark band is --ink on --surface, and the ring of ${thing.name} in a card on the surface band is `
            + `${thing.within === 'a field in error' ? '--error' : '--action-text'} on --surface`
        )
      )
    );
  });
});

describe('the same check on a scratch copy of a stylesheet that it cannot read', () => {
  it('stops on a ring whose colour is not a role', () => {
    const parts = withTheRingRuleStartedOtherwise(partsCss(), '.ui-card :focus-visible, .ui-form-card :focus-visible { outline-color: #6ee7db; }');
    expect(() => ringsIn(ON_THE_DARK_BAND, { parts })).toThrow('This check cannot read "#6ee7db" as a colour role.');
  });

  it('stops on a rule that changes a ring under a state it does not read', () => {
    const parts = `${partsCss()}.ui-band-dark .ui-card .ui-btn:hover:focus-visible { outline-color: var(--error); }\n`;
    expect(parts).not.toBe(partsCss());
    expect(() => ringsIn(ON_THE_DARK_BAND, { parts })).toThrow(
      'This check cannot read ".ui-band-dark .ui-card .ui-btn:hover:focus-visible", which changes outline-color.'
    );
  });

  it('stops on a rule that changes a ring inside an at-rule', () => {
    const base = `${baseCss()}@media (forced-colors: active) {\n  :focus-visible { outline-color: var(--ink); }\n}\n`;
    expect(base).not.toBe(baseCss());
    expect(() => ringsIn(ON_THE_DARK_BAND, { base })).toThrow('This check cannot read "@media (forced-colors: active) :focus-visible", which changes outline-color.');
  });

  it('stops on a rule that changes the fill behind a ring under a state it does not read', () => {
    const parts = `${partsCss()}.ui-band-dark .ui-card:hover { background: var(--tint); }\n`;
    expect(parts).not.toBe(partsCss());
    expect(() => ringsIn(ON_THE_DARK_BAND, { parts })).toThrow('This check cannot read ".ui-band-dark .ui-card:hover", which changes background.');
  });

  it('stops on a ring drawn on the thing itself, which it cannot read', () => {
    const parts = `${partsCss()}.ui-band-dark .ui-card .ui-btn:focus-visible { outline-offset: -3px; }\n`;
    expect(parts).not.toBe(partsCss());
    expect(() => ringsIn(ON_THE_DARK_BAND, { parts })).toThrow(
      'This check cannot read where the ring of a primary button in a card on the dark band, under "bold", is drawn: its outline-offset is -3px.'
    );
  });

  it('stops on a thing that shows no ring under focus', () => {
    const base = withoutTheRule(baseCss(), /^:focus-visible \{ outline: 3px solid var\(--ink\); outline-offset: 3px; \}/);
    expect(() => ringsIn(ON_THE_DARK_BAND, { base })).toThrow(
      'Under "bold", a link in a card on the dark band shows no ring under focus: its outline-style is not set.'
    );
  });

  it('reports a rule that draws a ring for something no thing here stands for, so that it is never read past', () => {
    const parts = `${partsCss()}.ui-band-dark .ui-badge:focus-visible { outline-color: var(--on-dark-soft); }\n`;
    expect(parts).not.toBe(partsCss());
    expect(unreadRings({ parts })).toEqual([
      '".ui-band-dark .ui-badge:focus-visible" in src/site/parts/parts.css draws, moves or takes away a ring, and this check reads no "ui-badge" in a card.',
    ]);
  });
});

// The fault is in a theme: a card filled with another role. The check reads what is behind the ring from the theme's
// own `--card-bg`, and holds the pairs on that fill.
describe("the same check on a scratch copy of a theme's stylesheet that fills the card with another role", () => {
  const withCardBg = (id: string, role: string): Theme => {
    const theme = themes().find((one) => one.id === id);
    if (!theme) throw new Error(`There is no "${id}" theme to put the fault into.`);
    const css = theme.css.replace(/--card-bg:\s*[^;]+;/, `--card-bg: var(${role});`);
    // The fault is in the copy, and nowhere else.
    expect(css).not.toBe(theme.css);
    return { ...theme, css };
  };

  it('reads the fill from the theme, so a card filled with a dark role draws every ring on that role, where the verifier holds none of them', () => {
    const found = ringsIn(ON_THE_DARK_BAND, {}, [withCardBg('sunlit', '--deeper')]);
    expect([...new Set(found.map((one) => one.ground))]).toEqual(['deeper']);
    const notHeld = ringProblems(found);
    // Every ring is drawn on --deeper there, and the verifier holds no pair on it.
    expect(notHeld).toHaveLength(found.length);
    expect(notHeld).toContain(
      'Under "sunlit", the ring of a link in a card on the dark band is --ink on --deeper, the fill behind it, and the verifier holds no pair for --ink on --deeper at 3:1'
    );
    expect(notHeld).toContain(
      'Under "sunlit", the ring of what a visitor types in a field in a card on the dark band is --action-text on --deeper, the fill behind it, and the verifier holds no pair for --action-text on --deeper at 3:1'
    );
  });

  it('stops on a card filled with a role that no page band has, when it compares that card with a page band', () => {
    expect(() => ringsIn(ON_ITS_PAGE_BAND, {}, [withCardBg('sunlit', '--deeper')])).toThrow(
      'This check cannot compare a card filled with --deeper, under "sunlit": no page band has that fill.'
    );
  });
});

// ---------- The layouts that fill a box around something that takes the focus (issues #288 and #294) ----------

/** An element as Chromium shows it, from the <html> down to a thing that takes the focus: its tag, its classes and its attributes. The thing carries how it is named. */
interface Shown extends Pick<El, 'tag' | 'classes' | 'attrs'> {
  text?: string;
}

/**
 * Where a thing was found on the page of a layout: in a box the layout fills with --highlight (issue #288), or on the
 * colour of a page band inside a section on the dark band (issue #294), where the base gives everything the ring of the
 * dark band.
 */
type On = 'highlight' | 'page band';

/** A thing that takes the focus in one of the two places: the layout, the place, and what the thing stands in. */
interface ShownOn {
  layout: string;
  on: On;
  chain: Shown[];
}

/** How a report names the place a thing was found in. */
const placeNamed = (one: Pick<ShownOn, 'layout' | 'on'>): string =>
  one.on === 'highlight' ? `the box ${one.layout} fills with --highlight` : `the box ${one.layout} fills with the colour of a page band on the dark band`;

/**
 * Runs in Chromium, on the page of one layout: every thing that takes the focus, of every kind (a link, a button, an
 * input, a select, a text area, a summary and a box that takes the focus to scroll), is found when the nearest fill
 * behind it is the colour of `--highlight`, or the colour of one of the three page bands while the thing stands in a
 * section on the dark band. Each comes with what it stands in, from the <html> down to the thing. A fill that lets what is
 * behind it show through is no fill. What a `::before` or an `::after` paints is not read. A thing that is hidden, disabled
 * or kept from the keyboard (the unseen field a form sets against bots) is left out: nothing of it is shown under focus.
 * Which role a fill is, is read after, through the cascade: two roles can have one colour under a theme.
 */
function shownOn(): { on: 'highlight' | 'page band'; chain: Shown[] }[] {
  // A role as Chromium writes its colour: the role is set on the <html>, as "#rrggbb".
  const colourOf = (role: string): string => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(role).trim();
    const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(value);
    if (!hex) throw new Error(`This reading reads ${role} as "#rrggbb", and the page gives "${value}".`);
    return `rgb(${Number.parseInt(hex[1]!, 16)}, ${Number.parseInt(hex[2]!, 16)}, ${Number.parseInt(hex[3]!, 16)})`;
  };
  const highlight = colourOf('--highlight');
  const pageBands = new Set(['--bg', '--surface', '--tint'].map(colourOf));
  const out: { on: 'highlight' | 'page band'; chain: Shown[] }[] = [];
  for (const thing of document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]')) {
    if (thing.closest('[hidden]') || thing.matches(':disabled, [tabindex="-1"], [type="hidden"]')) continue;
    const text = thing.textContent?.trim() || thing.getAttribute('aria-label') || thing.getAttribute('name') || '';
    let on: 'highlight' | 'page band' | undefined;
    for (let node = thing.parentElement; node; node = node.parentElement) {
      const fill = getComputedStyle(node).backgroundColor;
      if (fill === 'transparent' || fill === 'rgba(0, 0, 0, 0)') continue;
      if (fill === highlight) on = 'highlight';
      else if (pageBands.has(fill) && thing.closest('[data-band="dark"]')) on = 'page band';
      break;
    }
    if (!on) continue;
    // What the thing stands in, from the <html> down: the cascade reads the theme there, the band of the section and the
    // class of the layout, and a fill or a ring can be written under any of them.
    const chain: Shown[] = [];
    for (let node: Element | null = thing; node; node = node.parentElement) {
      chain.unshift({ tag: node.localName, classes: [...node.classList], attrs: Object.fromEntries([...node.attributes].map((one) => [one.name, one.value])), ...(node === thing ? { text } : {}) });
    }
    out.push({ on, chain });
  }
  return out;
}

/** The page of one layout under Sunlit with its own preset, as a downloaded site stacks its styles (F.5): the layout with the wording of its fixture, and nothing else on the page. */
function pageOf(layout: string): string {
  const mod = LAYOUTS.get(layout)!;
  const theme = getTheme('sunlit')!;
  const design = { v: 1 as const, theme: theme.id, colours: { preset: theme.colours.preset } as const, sections: [{ id: mod.meta.type, type: mod.meta.type, layout: mod.meta.layout }] };
  const body = renderBody({
    design,
    content: buildFixtureContent(design, 'default'),
    mode: 'preview',
    ctx: { mode: 'preview', href: (target: string) => target, photoSrc: () => '', placeholderSrc: () => '' },
  });
  const styles = buildExportStyles(design, theme.id).join('\n');
  return `<!doctype html><html lang="en" data-theme="${theme.id}" style="${rolesAsStyle(resolveColourSet(design.colours, theme.base).roles)}"><head><meta charset="utf-8" /><style>${styles}</style></head><body>${body}</body></html>`;
}

/** The stylesheet of a layout, as the generator stacks it. */
function sheetOf(layout: string): string {
  const cut = layout.lastIndexOf('-');
  return layoutCss(layout.slice(0, cut) as SectionType, Number(layout.slice(cut + 1)));
}

/** A thing found, as the places above are: where it stands, and what it is. It is read as the tag Chromium shows it in, and it stands in what Chromium showed, from the <html> down. */
function placeOf(one: ShownOn): Place {
  const thing = one.chain.at(-1)!;
  let el: El | undefined;
  for (const shown of one.chain.slice(0, -1)) el = { ...shown, parent: el };
  const named = placeNamed(one);
  return {
    name: named,
    named: () => named,
    things: [{ name: `${thing.tag} "${thing.text}"`, tags: [thing.tag], classes: thing.classes }],
    // A box filled with --highlight stands on the page band; the other stands in a section on the dark band.
    where: () => ({ band: one.on === 'highlight' ? 'page' : 'dark', el: el! }),
  };
}

let browser: Browser | undefined;
let notStarted: string | undefined;
/** Every thing found, in every layout: the layout, the place it was found in, and what the thing stands in. Looked for once, before the tests below. */
const SHOWN: ShownOn[] = [];

beforeAll(async () => {
  try {
    browser = await chromium.launch();
  } catch (error) {
    notStarted = error instanceof Error ? error.message : String(error);
  }
  if (!browser) return;
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  for (const layout of LAYOUTS.keys()) {
    await page.setContent(pageOf(layout));
    for (const found of await page.evaluate(shownOn)) SHOWN.push({ layout, ...found });
  }
  await page.close();
});

afterAll(async () => {
  await browser?.close();
});

/** Where the check stops when Chromium could not be started: a check that was not run is never a pass. */
const notRun = (): string => `Not run: Chromium could not be started, so no layout was drawn and no box was looked for. Install it with "npx playwright install chromium". ${notStarted ?? ''}`.trim();

/** The ring of every thing found in one of the two places, under every theme, read through the cascade with the stylesheet of its layout in the stack. `sheets` stands in for the stylesheet of a layout. */
const readShown = (on: On, sheets: Record<string, string> = {}): Reading[] =>
  themes().flatMap((theme) =>
    SHOWN.filter((one) => one.on === on).flatMap((one) => {
      const place = placeOf(one);
      return place.things.flatMap((thing) => thing.tags.map((tag) => readRing(theme, place, thing, tag, { layout: sheets[one.layout] ?? sheetOf(one.layout) })));
    })
  );

/** The layouts in which a thing was found in one of the two places, each once. */
const layoutsFound = (on: On): string[] => [...new Set(SHOWN.filter((one) => one.on === on).map((one) => one.layout))];

/** Whether a reading is of the bar of hero-7 (issue #294). */
const inHero7 = (one: Reading): boolean => one.place.name === placeNamed({ layout: 'hero-7', on: 'page band' });

/** What was found in one place, said so that a report can quote it. */
function sayFound(on: On): void {
  for (const one of SHOWN.filter((found) => found.on === on)) {
    const thing = one.chain.at(-1)!;
    console.log(`Found: "${one.layout}" holds ${thing.tag}.${thing.classes.join('.')} ("${thing.text}") in ${placeNamed(one)}.`);
  }
}

describe('the focus ring on a box a layout fills with --highlight', () => {
  it('finds every layout that fills a box with --highlight around something that takes the focus, from what each layout renders in Chromium and from no list written by hand', () => {
    if (!browser) throw new Error(notRun());
    // What was found is said, so that a report can quote it.
    sayFound('highlight');
    const found = new Set(layoutsFound('highlight'));
    // The two layouts of the issue are among them, and so is the layout that drew its ring right. hero-10 was among them until issue #365: its block in the highlight colour held the headline and the buttons; now the highlight fills its label alone, which holds no button and nothing that takes the focus.
    for (const layout of ['cta-1', 'pricing-5']) expect(found.has(layout), `"${layout}" was not found, and it holds something that takes the focus in a box filled with --highlight.`).toBe(true);
    expect(found.has('hero-10'), 'hero-10 holds nothing that takes the focus in a box filled with --highlight since issue #365: its label holds words alone').toBe(false);
  });

  it('is drawn in a role the verifier holds to 3:1 on --highlight, for everything found, in every theme', () => {
    if (!browser) throw new Error(notRun());
    const found = readShown('highlight');
    for (const one of found) console.log(said(one));
    // What Chromium found filled with --highlight is filled with it through the cascade too.
    expect([...new Set(found.map((one) => one.ground))]).toEqual(['highlight']);
    expect(ringProblems(found)).toEqual([]);
  });

  it('reaches 3:1 on --highlight for every preset and common brand colour, on the base of each theme', () => {
    if (!browser) throw new Error(notRun());
    expect(presetProblems(readShown('highlight'))).toEqual([]);
  });

  it('reaches 3:1 on --highlight for 10,000 random brand colours, on the base of each theme', () => {
    if (!browser) throw new Error(notRun());
    expect(randomProblems(readShown('highlight'))).toEqual([]);
  });
});

// The fault as it was on `main`: the rule of the ring taken out of a scratch copy of each stylesheet found. The
// stylesheets on disk are never touched.
describe('the same reading on scratch copies of the stylesheets of the layouts found, with the rule of the ring taken out', () => {
  it('fails as before the fix: the ring is --ink on --highlight, which no pair of the verifier holds, and on a dark base it is under 3:1', () => {
    if (!browser) throw new Error(notRun());
    const before: Record<string, string> = {};
    for (const layout of layoutsFound('highlight')) before[layout] = withoutTheRule(sheetOf(layout), /^\.s-[\w-]+ :focus-visible \{ outline-color: var\(--on-highlight\); \}/);
    const found = readShown('highlight', before);
    expect(new Set(found.map((one) => `${one.ring} on ${one.ground}`))).toEqual(new Set(['ink on highlight']));
    expect(ringProblems(found)).toHaveLength(found.length);
    const notHeld = ringProblems(found);
    // The two layouts of the issue are named, each with the ring of the base on the highlight.
    for (const layout of ['cta-1', 'pricing-5']) {
      expect(
        notHeld.some((line) =>
          new RegExp(`^Under "bold", the ring of a "[^"]+" in the box ${layout} fills with --highlight is --ink on --highlight, the fill behind it, and the verifier holds no pair for --ink on --highlight at 3:1$`).test(line)
        ),
        `${layout}: ${notHeld.filter((line) => line.includes(`in the box ${layout} `)).join(' | ') || 'no line names the layout'}`
      ).toBe(true);
    }
    // Measured as the issue measured it: under the two themes with a dark base some colour set is under 3:1, and under the eight with a light base none is.
    const dark = colourSets('dark');
    const light = colourSets('light');
    const run = runs(found);
    expect(new Set(run.map((one) => one.base))).toEqual(new Set(['dark', 'light']));
    for (const one of run) expect(measure(one.base === 'dark' ? dark : light, one.ring, one.ground).under > 0, one.label).toBe(one.base === 'dark');
    expect(measure(randomOn('dark'), 'ink', 'highlight').under).toBeGreaterThan(0);
    expect(measure(randomOn('light'), 'ink', 'highlight').under).toBe(0);
  });
});

// Issue #294. The base gives a section on the dark band a ring in --action-light, which the verifier holds on the two
// dark bands only. A layout can set a box of the colour of a page band into that section, as hero-7 sets its bar, and
// hold in it something that takes the focus: the ring is then --action-light on the colour of a page band.
describe('the focus ring on a box a layout fills with the colour of a page band inside a section on the dark band', () => {
  it('finds every layout that fills a box with the colour of a page band inside a section on the dark band around something that takes the focus, of every kind, from what each layout renders in Chromium and from no list written by hand', () => {
    if (!browser) throw new Error(notRun());
    // What was found is said, so that a report can quote it.
    sayFound('page band');
    const found = SHOWN.filter((one) => one.on === 'page band');
    // The layout of the issue is among them, and what it holds was found in its bar.
    const layouts = new Set(found.map((one) => one.layout));
    expect(layouts.has('hero-7'), '"hero-7" was not found, and it fills its bar with --surface inside a section on the dark band.').toBe(true);
    const inTheBar = found.filter((one) => one.layout === 'hero-7');
    expect(inTheBar).toHaveLength(2);
    for (const one of inTheBar) expect(one.chain.some((shown) => shown.classes.includes('s-hero-7-bar')), 'a thing of hero-7 was found outside its bar.').toBe(true);
    // Every kind of thing that takes the focus is drawn and found. A field's input, select and text area stand in the form
    // cards of the layouts of contact on the dark band, a link and a button beside them.
    const kinds = [...new Set(found.map((one) => one.chain.at(-1)!.tag))].sort();
    for (const kind of ['a', 'button', 'input', 'select', 'textarea']) expect(kinds.includes(kind), `no <${kind}> was found on the colour of a page band inside a section on the dark band: ${kinds.join(', ')} were.`).toBe(true);
  });

  it('is drawn in a role the verifier holds to 3:1 on the fill behind it, for everything found, in every theme', () => {
    if (!browser) throw new Error(notRun());
    // The stylesheet of hero-7 holds the cross-fade of its photos, so this reads a ring with @keyframes in the stack.
    expect(sheetOf('hero-7')).toMatch(/@keyframes s-hero-7-fade/);
    const found = readShown('page band');
    for (const one of found) console.log(said(one));
    // The bar of hero-7 takes the ring of a page band, --ink, on --surface, its fill.
    expect(found.filter(inHero7).map((one) => `${one.ring} on ${one.ground}`)).toEqual(themes().flatMap(() => ['ink on surface', 'ink on surface']));
    expect(ringProblems(found)).toEqual([]);
  });

  it('reaches 3:1 there for every preset and common brand colour, on the base of each theme', () => {
    if (!browser) throw new Error(notRun());
    expect(presetProblems(readShown('page band'))).toEqual([]);
  });

  it('reaches 3:1 there for 10,000 random brand colours, on the base of each theme', () => {
    if (!browser) throw new Error(notRun());
    expect(randomProblems(readShown('page band'))).toEqual([]);
  });
});

// The fault as it was on `main` (issue #294): the rule of the ring taken out of a scratch copy of hero-7's stylesheet.
// The stylesheets on disk are never touched.
describe("the same reading on a scratch copy of hero-7's stylesheet with the rule of the ring taken out", () => {
  /** The rule hero-7 gives its bar, one line. */
  const RULE_OF_THE_BAR = /^\.s-hero-7-bar :focus-visible \{ outline-color: var\(--ink\); \}/;
  const named = placeNamed({ layout: 'hero-7', on: 'page band' });

  it('fails as before the fix: the ring of each button in the bar is --action-light on --surface, which no pair of the verifier holds, and on a light base it is under 3:1', () => {
    if (!browser) throw new Error(notRun());
    const found = readShown('page band', { 'hero-7': withoutTheRule(sheetOf('hero-7'), RULE_OF_THE_BAR) });
    const inTheBar = found.filter(inHero7);
    // Both buttons of the bar, and nothing else of hero-7.
    const things = [...new Set(inTheBar.map((one) => one.thing.name))];
    expect(things).toHaveLength(2);
    // Under every theme, as it was on `main`: --action-light, the ring of the dark band, on --surface, the fill of the bar.
    expect(inTheBar.map((one) => `${one.ring} on ${one.ground}`)).toEqual(themes().flatMap(() => ['action-light on surface', 'action-light on surface']));
    expect(ringProblems(inTheBar)).toEqual(
      themes().flatMap(({ id }) =>
        things.map(
          (thing) =>
            `Under "${id}", the ring of ${thing} in ${named} is --action-light on --surface, the fill behind it, `
            + `and the verifier holds no pair for --action-light on --surface at ${RING_MIN}:1`
        )
      )
    );
    // Everything else found is held as it is on disk: the rule of hero-7 is the only one taken out.
    const rest = found.filter((one) => !inHero7(one));
    expect(rest.length).toBeGreaterThan(0);
    expect(ringProblems(rest)).toEqual([]);
    // Measured as the issue measured it. On a light base every colour set is under 3:1: each preset and brand colour, Teal
    // and sun at 1.49:1, and each of the 10,000 random brand colours. On a dark base the bar is dark too, and every colour
    // set passes, as it did for a card (issue #96).
    const light = colourSets('light');
    const dark = colourSets('dark');
    const run = runs(inTheBar);
    expect(new Set(run.map((one) => one.base))).toEqual(new Set(['dark', 'light']));
    for (const one of run) expect(measure(one.base === 'dark' ? dark : light, one.ring, one.ground).under, one.label).toBe(one.base === 'dark' ? 0 : light.length);
    expect(problems(runOf(inTheBar, 'sunlit', inTheBar[0]!.place, 'action-light on surface'), light)).toContain('  the preset Teal and sun: 1.49');
    expect(measure(randomOn('light'), 'action-light', 'surface').under).toBe(10_000);
    expect(measure(randomOn('dark'), 'action-light', 'surface').under).toBe(0);
    // The two readings over colour sets report it under each of the eight themes with a light base, and under no other.
    const lightThemes = themes().filter((theme) => theme.base === 'light');
    expect(lightThemes).toHaveLength(8);
    const presets = presetProblems(inTheBar);
    const random = randomProblems(inTheBar);
    expect(presets).toHaveLength(lightThemes.length * (light.length + 1));
    expect(random).toHaveLength(lightThemes.length);
    for (const { id } of lightThemes) {
      expect(presets.some((line) => line.includes(`under "${id}"`) && line.includes(`${withCommas(light.length)} of ${withCommas(light.length)} colour sets put it under ${RING_MIN}:1`)), id).toBe(true);
      expect(random.some((line) => line.includes(`under "${id}"`) && line.includes(`${withCommas(10_000)} under ${RING_MIN}:1`)), id).toBe(true);
    }
  });
});

// The reader with the stylesheet of a layout in the stack. The layouts write rules this check cannot read the selector
// of: the cross-fade of hero-7 is @keyframes, and the rows of location-10 are joined with "+". Neither can change a ring
// or a fill, and both are passed. One that could is not.
describe('the same reading on scratch copies of the stylesheet of hero-7 that hold a rule the check cannot read the selector of', () => {
  it('reads the rings of the bar as on disk when the rule sets no ring and no fill', () => {
    if (!browser) throw new Error(notRun());
    const grid = `${sheetOf('hero-7')}.s-hero-7-bar .s-hero-7-actions:has(> :nth-child(2)) a + a { margin-inline-start: var(--space-gap); }\n`;
    expect(grid).not.toBe(sheetOf('hero-7'));
    const found = readShown('page band', { 'hero-7': grid }).filter(inHero7);
    expect(found.map(said)).toEqual(readShown('page band').filter(inHero7).map(said));
  });

  it('stops on the rule when it could change a ring, and names the selector it cannot read', () => {
    if (!browser) throw new Error(notRun());
    const ring = `${sheetOf('hero-7')}.s-hero-7-bar a + a:focus-visible { outline-color: var(--error); }\n`;
    expect(ring).not.toBe(sheetOf('hero-7'));
    expect(() => readShown('page band', { 'hero-7': ring })).toThrow('This check cannot read the selector ".s-hero-7-bar a + a:focus-visible".');
  });
});
