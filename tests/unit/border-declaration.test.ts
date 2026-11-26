import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import postcss from 'postcss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveColourSet } from '../../src/site/tokens/presets';
import { ALPHA_STEPS, COLOUR_ROLES, alphaSteps } from '../../src/site/tokens/roles';
import { blocks, readPlan, section } from './plan-read';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

/**
 * Issue #97. D.3 gave a card, a chip and the control of a field a border with the line style written twice: once as
 * the token of the theme, `var(--border-style)`, which Sunlit and Bold both set to `solid`, and once as the word, as in
 * `border: var(--border-w) var(--border-style) solid var(--card-border)`. A border takes one width, one line style and
 * one colour, so once the tokens were put in the declaration read `1px solid solid …`, and a browser dropped it.
 *
 * A dropped declaration is not passed over. It leaves the border as it was before any stylesheet touched it, with no
 * line style and no width. So a card, a chip and a field were drawn with no border. The red edge D.3 gives a field in
 * error was not drawn either, because that rule sets only the colour of a border that is not there.
 *
 * Measured by this file before the change, in Chromium 159 from the plan's own stylesheets, under Sunlit and under Bold:
 * a card, a chip, an input and a text area, on each of the four bands, and an input in error and a chip in a card on the
 * dark band, 42 readings in all, were each drawn with the line style "none" and a width of 0px. Ten declarations had
 * the fault, not three, of the 17 border declarations the stylesheets make: the card, the chip and the field of D.3;
 * the two lines of the FAQ of E.4, the example every one of the 150 layouts follows; and five in the five reference
 * layouts of tests/unit/plan-reference-layouts.ts, which are written like E.4. All ten now write the line style once, as
 * the token, as M.4 and N.3 already did.
 *
 * The check reads the stylesheets of a page of a client site as F.5 stacks them: the theme, the base, the shared parts
 * and the stylesheet of each layout. A file a task has made is read; until then the plan's own block is, which is the
 * same text a builder copies. For every declaration of a border it puts the tokens of the theme in and reads what is
 * left: at most one width, one line style and one colour, or a declaration a browser drops. It holds three things:
 * - Every border the stylesheets declare is one a browser keeps, under every theme.
 * - The reader reads what Chromium reads. For every declaration of the plan, and for values written to be kept and to
 *   be dropped, Chromium computes from the shorthand what it computes from the three longhands the reader says it holds.
 * - A card, a chip and a field, drawn by Chromium from the plan's own stylesheets, have the edge D.3 means: the width
 *   and the line style of the theme, in the colour the plan names for that thing on that band.
 *
 * A field is read through the controls its rules name. D.3 on `main` names the input and the text area in the rule that
 * gives a field its edge, and the input alone in the rule that gives a field in error its red edge. Pull request #77
 * joins the select to both, and the text area to the second (issue #71). Both rules are read from the stylesheet of the
 * shared parts by their selectors, so that a field is read as the stylesheet writes it and not as it was written when
 * this file was (issue #112): the rule a fault is planted in is the one that is there, and Chromium draws each control
 * the rules name. A rule that names no input, or no text area for the edge, is no rule of a field, and the check stops.
 * A control the rules leave out has no edge from D.3, so its edge is not read and a report says so: on `main` that is
 * the select, and the text area and the select of a field in error.
 *
 * It stops on anything it cannot read, so it cannot pass by overlooking a declaration: a word that is not a width, a
 * line style or a colour, a function other than a plain `var()`, a token that is neither a style token of the theme nor
 * a colour role or a step of one, and a token a theme does not set exactly once. The focus ring is an outline, and this
 * check does not read it. A section of the plan is found by its heading and a stylesheet by its file, never by line
 * number.
 *
 * Last, the fault is put back into scratch copies of the stylesheets, and each check must report it as it did before
 * the fix, for all ten declarations and for one alone. The plan's own text is never touched.
 */

const ROOT = process.cwd();
const PLAN = readPlan();
const STYLES = 'src/site/themes/styles';
const SECTIONS = 'src/site/sections';

// ---------- The stylesheets of a page, as F.5 stacks them ----------

/** A stylesheet: its file, its text, and where the text was read. */
interface Sheet {
  file: string;
  css: string;
  /** "the file", or the part of plan.md that gives the text until a task makes the file. Empty for a value written for this check. */
  from: string;
  /** The line of plan.md the text starts on, counted from 1, when the plan gives it. */
  at?: number;
}

const readFile = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

/** A stylesheet the repository has as a file. */
const onDisk = (path: string): Sheet => ({ file: path, css: readFile(path), from: 'the file' });

/** The stylesheets plan.md gives under a heading, as blocks of the plan. */
const inThePlan = (file: string, heading: RegExp, name: string): Sheet[] =>
  blocks(section(PLAN, heading))
    .filter((one) => one.lang === 'css')
    .map((one): Sheet => ({ file, css: `${one.body.join('\n')}\n`, from: `plan.md under ${name}`, at: one.line }));

/** A stylesheet as the repository has it, or as plan.md gives it under a heading. */
const fileOrPlan = (file: string, heading: RegExp, name: string): Sheet[] =>
  existsSync(join(ROOT, file)) ? [onDisk(file)] : inThePlan(file, heading, name);

/** The stylesheet of the shared parts: the file Task 1.6 makes, and until then the block of D.3 with the styles M.4 and N.3 say are added to it. */
const parts = (): Sheet[] => {
  const file = 'src/site/parts/parts.css';
  return existsSync(join(ROOT, file))
    ? [onDisk(file)]
    : [...inThePlan(file, /^### D\.3 /, 'D.3'), ...inThePlan(file, /^### M\.4 /, 'M.4'), ...inThePlan(file, /^### N\.3 /, 'N.3')];
};

/** The stylesheet of each layout: the files a task makes, and until then the block of E.4 and the reference layouts of E.5. */
function layouts(): Sheet[] {
  const example = fileOrPlan('src/site/sections/faq/1/style.css', /^### E\.4 /, 'E.4');
  const reference = Object.entries(REFERENCE_LAYOUTS)
    .filter(([path]) => path.endsWith('/style.css'))
    .map(([path, css]): Sheet => (existsSync(join(ROOT, path)) ? onDisk(path) : { file: path, css, from: 'the reference layouts of E.5' }));
  // Any other stylesheet of a layout on disk, for when the library grows.
  const folder = join(ROOT, SECTIONS);
  const others = existsSync(folder)
    ? readdirSync(folder, { recursive: true })
        .map((name) => `${SECTIONS}/${String(name).replace(/\\/g, '/')}`)
        .filter((path) => path.endsWith('/style.css'))
    : [];
  const known = new Set([...example, ...reference].map((one) => one.file));
  return [...example, ...reference, ...others.filter((path) => !known.has(path)).map(onDisk)];
}

/** A theme as far as this check reads it: its stylesheet, its base and the colour set the plan shows it with. */
interface Theme {
  id: string;
  base: 'light' | 'dark';
  preset: string;
  sheet: Sheet;
}

/** The themes plan.md gives a stylesheet for, and the heading each is under. D.5 gives the other eight as briefs only. */
const IN_THE_PLAN: { id: string; heading: RegExp; name: string }[] = [
  { id: 'sunlit', heading: /^### D\.2 /, name: 'D.2' },
  { id: 'bold', heading: /^### D\.4 /, name: 'D.4' },
];

/**
 * Every theme with a stylesheet to read: each one under src/site/themes/styles/ that holds a theme's block, and each
 * one of the list above. base.css is in the same folder and is no theme's stylesheet.
 */
function themes(): Theme[] {
  const folder = join(ROOT, STYLES);
  const files = existsSync(folder) ? readdirSync(folder).filter((name) => name.endsWith('.css')) : [];
  const ids = new Set(IN_THE_PLAN.map((one) => one.id));
  for (const name of files) {
    const id = /\[data-theme="([\w-]+)"\]/.exec(readFile(`${STYLES}/${name}`))?.[1];
    if (id) ids.add(id);
  }
  const out = [...ids].sort().map((id) => {
    const known = IN_THE_PLAN.find((one) => one.id === id);
    const sheet = existsSync(join(ROOT, `${STYLES}/${id}.css`))
      ? onDisk(`${STYLES}/${id}.css`)
      : known && inThePlan(`${STYLES}/${id}.css`, known.heading, known.name)[0];
    const module = existsSync(join(ROOT, `src/site/themes/${id}.ts`))
      ? readFile(`src/site/themes/${id}.ts`)
      : known && blocks(section(PLAN, known.heading)).filter((one) => one.lang === 'ts').find((one) => one.body.includes(`  id: '${id}',`))?.body.join('\n');
    const base = module && /^ {2}base: '(light|dark)',\r?$/m.exec(module)?.[1];
    const preset = module && /colours: \{ preset: '([\w-]+)' \}/.exec(module)?.[1];
    if (!sheet || !base || !preset) {
      throw new Error(`This check cannot read the theme "${id}": it needs ${STYLES}/${id}.css and its base and its colour set, as files or as blocks of plan.md.`);
    }
    return { id, base: base as Theme['base'], preset, sheet } satisfies Theme;
  });
  if (!out.length) throw new Error('No theme has a stylesheet this check can read, so no border was read.');
  return out;
}

const THEMES = themes();

/** The see-through steps, as F.5 writes them. They name the roles, so they are the same for every colour set. */
const ALPHA = ':root {\n' + Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n') + '\n}\n';

const BASE = fileOrPlan(`${STYLES}/base.css`, /^### D\.1 /, 'D.1');

/** Every stylesheet a page of a client site stacks: each theme's own, then the shared ones. */
const sheetsOf = (): Sheet[] => [...THEMES.map((one) => one.sheet), ...sharedSheets(), ...layouts()];

// ---------- Every border the stylesheets declare ----------

type Side = 'top' | 'bottom' | 'left' | 'right';

/** The properties that take a line style, and the side of a box each one sets first. A page is written across, from the left. */
const TAKES_A_LINE_STYLE: Record<string, Side> = {
  border: 'top',
  'border-top': 'top',
  'border-right': 'right',
  'border-bottom': 'bottom',
  'border-left': 'left',
  'border-block': 'top',
  'border-block-start': 'top',
  'border-block-end': 'bottom',
  'border-inline': 'left',
  'border-inline-start': 'left',
  'border-inline-end': 'right',
};

/** One declaration of a border in a stylesheet. */
interface Border {
  sheet: Sheet;
  /** The line it is on: of plan.md when the plan gives the text, and of the file otherwise. */
  line: number;
  /** The rule it is in, as a report names it: its selector, and the at-rule around it. */
  where: string;
  prop: string;
  value: string;
  important: boolean;
  side: Side;
}

/** Every declaration of a border in a stylesheet. */
function bordersIn(sheet: Sheet): Border[] {
  const out: Border[] = [];
  postcss.parse(sheet.css).walkDecls((decl) => {
    const prop = decl.prop.toLowerCase();
    const side = TAKES_A_LINE_STYLE[prop];
    if (!side) return;
    const rule = decl.parent;
    const around = rule?.parent?.type === 'atrule' ? `, inside @${rule.parent.name} ${rule.parent.params}` : '';
    const selector = rule?.type === 'rule' ? rule.selector.replace(/\s+/g, ' ').trim() : prop;
    out.push({
      sheet,
      line: (sheet.at ?? 1) + (decl.source?.start?.line ?? 1) - 1,
      where: `"${selector}"${around}`,
      prop,
      value: decl.value,
      important: !!decl.important,
      side,
    });
  });
  return out;
}

/** How a report names a declaration. */
const named = (one: Border): string =>
  `${one.sheet.file}${one.sheet.from ? `, ${one.sheet.from}` : ''}, line ${one.line}: ${one.where} declares "${one.prop}: ${one.value}"`;

/** How a report writes a selector: the words as they are, with one space between them. */
const namedSelector = (selector: string): string => selector.replace(/\s+/g, ' ').trim();

/** A declaration written for this check, in no stylesheet. */
const written = (decl: string): Border => {
  const cut = decl.indexOf(':');
  const prop = decl.slice(0, cut).trim();
  return { sheet: { file: 'a value written for this check', css: '', from: '' }, line: 1, where: `"${prop}"`, prop, value: decl.slice(cut + 1).trim(), important: false, side: TAKES_A_LINE_STYLE[prop] ?? 'top' };
};

// ---------- What a browser keeps of one declaration ----------

/** The three things a border is made of. */
const KINDS = ['width', 'style', 'colour'] as const;
type Kind = (typeof KINDS)[number];

/** How a report names a kind, and the word CSS writes the longhand of it with. */
const SAID: Record<Kind, string> = { width: 'width', style: 'line style', colour: 'colour' };
const LONGHAND: Record<Kind, string> = { width: 'width', style: 'style', colour: 'color' };

/** One thing a border is made of, once the tokens are put in. */
interface Part {
  kind: Kind;
  /** What it is, such as "1px", "solid" or "var(--line)". */
  text: string;
  /** How it is written in the declaration: the word itself, or the token it came from. */
  from: string;
}

/** What a browser keeps of a declaration: one width, one line style and one colour at most. */
interface Kept {
  width?: Part;
  style?: Part;
  colour?: Part;
}

/** What a browser keeps of a declaration, or why it drops it. `parts` is all it is made of once the tokens are put in. */
type Reading = { kept: Kept; parts: Part[] } | { dropped: string; parts: Part[] };

const LINE_STYLES = new Set(['none', 'hidden', 'dotted', 'dashed', 'solid', 'double', 'groove', 'ridge', 'inset', 'outset']);
const WIDTHS = /^(?:thin|medium|thick|0|(?:\d+\.?\d*|\.\d+)(?:px|rem|em))$/;
const COLOURS = /^(?:transparent|currentcolor|#[0-9a-f]{3,8})$/;

/** Whether a token is a colour: a role, or a see-through step of one, such as `--on-dark-15`. */
function isAColour(name: string): boolean {
  const roles = COLOUR_ROLES as readonly string[];
  const step = /^(.+)-(\d\d)$/.exec(name);
  return roles.includes(name) || (!!step && roles.includes(step[1]!) && (ALPHA_STEPS as readonly number[]).includes(Number(step[2])));
}

/** The words a theme writes a style token with. It stops when the theme does not set it, sets it twice, or sets it by way of itself. */
function tokenOf(theme: Theme, name: string, seen: string[]): string {
  const values: string[] = [];
  postcss.parse(theme.sheet.css).walkDecls(`--${name}`, (decl) => {
    values.push(decl.value);
  });
  if (!values.length) throw new Error(`The stylesheet of "${theme.id}" does not set --${name}, so this check cannot put it in.`);
  if (values.length > 1) throw new Error(`The stylesheet of "${theme.id}" sets --${name} ${values.length} times, and this check reads one line.`);
  if (seen.includes(name)) throw new Error(`"--${name}" of "${theme.id}" is defined by way of itself.`);
  return values[0]!;
}

/** A word of a value that is not a `var()`: a width, a line style or a colour. Anything else stops the check. */
function literal(word: string, decl: string): Part {
  const lower = word.toLowerCase();
  if (LINE_STYLES.has(lower)) return { kind: 'style', text: lower, from: word };
  if (WIDTHS.test(lower)) return { kind: 'width', text: lower, from: word };
  if (COLOURS.test(lower)) return { kind: 'colour', text: lower, from: word };
  throw new Error(`This check cannot read "${word}" in "${decl}": it is not a width, a line style or a colour.`);
}

/**
 * What a declaration is made of once the tokens of a theme are put in. It stops on anything it cannot read: a function
 * but a plain `var()`, a quoted text or a comma, a word that is none of the three, and a token that is neither a style
 * token of the theme nor a colour.
 */
function partsOf(theme: Theme, border: Border, value = border.value, seen: string[] = []): Part[] {
  const decl = `${border.prop}: ${border.value}`;
  const text = value.replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
  if (/[(),'"\\]/.test(text.replace(/var\(--[\w-]+\)/g, ''))) {
    throw new Error(`This check cannot read "${decl}": it holds a function but a plain var(), a quoted text or a comma.`);
  }
  return text.split(/\s+/).flatMap((word) => {
    if (!word) return [];
    const token = /^var\(--([\w-]+)\)$/.exec(word);
    if (!token) return [literal(word, decl)];
    const name = token[1]!;
    // A role is a colour. A page writes the roles on <html>, as F.4 says, so one is left as it is written.
    if (isAColour(name)) return [{ kind: 'colour', text: word, from: word } satisfies Part];
    return partsOf(theme, border, tokenOf(theme, name, seen), [...seen, name]).map((one) => ({ ...one, from: word }));
  });
}

/** How a report names the parts of one kind: `"solid"`, or `"solid" from var(--border-style)`. */
const saidParts = (ones: Part[]): string => ones.map((one) => (one.from === one.text ? `"${one.text}"` : `"${one.text}" from ${one.from}`)).join(' and ');

/** What a browser keeps of a border declaration under a theme. */
function read(theme: Theme, border: Border): Reading {
  const parts = partsOf(theme, border);
  const of = (kind: Kind): Part[] => parts.filter((one) => one.kind === kind);
  for (const kind of KINDS) {
    const ones = of(kind);
    if (ones.length > 1) return { dropped: `it takes the ${SAID[kind]} ${ones.length === 2 ? 'twice' : `${ones.length} times`}: ${saidParts(ones)}`, parts };
  }
  if (!parts.length) return { dropped: 'nothing is left of it once its tokens are put in', parts };
  return { kept: { width: of('width')[0], style: of('style')[0], colour: of('colour')[0] }, parts };
}

/** One declaration read under one theme. */
interface Found {
  theme: Theme;
  border: Border;
  reading: Reading;
}

/**
 * Every border declaration read: a theme's own stylesheet under that theme, and every other stylesheet under every
 * theme. It stops when no stylesheet declares a border, so nothing is read as a pass.
 */
function everyReading(sheets: Sheet[] = sheetsOf()): Found[] {
  const out: Found[] = [];
  for (const sheet of sheets) {
    const own = THEMES.find((one) => one.sheet.file === sheet.file);
    for (const border of bordersIn(sheet)) {
      for (const theme of own ? [own] : THEMES) out.push({ theme, border, reading: read(theme, border) });
    }
  }
  if (!out.length) throw new Error('No stylesheet declares a border, so none was read.');
  return out;
}

/** Where a browser drops a border the stylesheets declare. Empty when all is well. */
function droppedProblems(found: Found[]): string[] {
  return found.flatMap(({ theme, border, reading }) =>
    'dropped' in reading
      ? [
          `${named(border)}. Under "${theme.id}" it comes to "${border.prop}: ${reading.parts.map((one) => one.text).join(' ')}", and a browser drops it, because ${reading.dropped}. `
            + 'A border takes one width, one line style and one colour, so nothing of it is drawn.',
        ]
      : [],
  );
}

// ---------- What Chromium draws ----------

/** What Chromium computes for the border of one side: its line style, its width and its colour. */
type Computed = [style: string, width: string, colour: string];

let browser: Browser | undefined;
let notStarted: string | undefined;

beforeAll(async () => {
  try {
    browser = await chromium.launch();
  } catch (error) {
    notStarted = error instanceof Error ? error.message : String(error);
  }
});

afterAll(async () => {
  await browser?.close();
});

/** A new page in Chromium, or an error that says the check was not run. A check that was not run is never a pass. */
async function open(): Promise<Page> {
  if (!browser) {
    throw new Error(`Not run: Chromium could not be started, so this check was not run. Install it with "npx playwright install chromium". ${notStarted ?? ''}`.trim());
  }
  return browser.newPage();
}

/** The stylesheets every page shares, after its theme's own: the base and the shared parts. */
const sharedSheets = (): Sheet[] => [...BASE, ...parts()];

/**
 * The page of a client site under a theme, as F.5 stacks its stylesheets: the theme, the see-through steps, the base
 * and the shared parts, with the colour set of the theme on <html>. `shared` stands in for the last two, as a scratch
 * copy with a fault in it.
 */
function pageOf(theme: Theme, body = '', shared: Sheet[] = sharedSheets()): string {
  const roles = Object.entries(resolveColourSet({ preset: theme.preset }, theme.base).roles)
    .map(([role, hex]) => `--${role}:${hex}`)
    .join(';');
  return [
    '<!doctype html>',
    `<html data-theme="${theme.id}" style="${roles}">`,
    '<head><meta charset="utf-8"><style>',
    theme.sheet.css,
    ALPHA,
    ...shared.map((one) => one.css),
    '</style></head>',
    `<body>${body}</body>`,
    '</html>',
  ].join('\n');
}

/** What Chromium computes for one side of the border of an element that each declaration is put on, one after the other. */
async function drawnIn(page: Page, asks: { css: string; side: Side }[]): Promise<Computed[]> {
  return page.evaluate((all) => all.map(({ css, side }) => {
    const el = document.createElement('div');
    el.style.cssText = css;
    document.body.appendChild(el);
    const style = getComputedStyle(el);
    const drawn: Record<string, [string, string, string]> = {
      top: [style.borderTopStyle, style.borderTopWidth, style.borderTopColor],
      bottom: [style.borderBottomStyle, style.borderBottomWidth, style.borderBottomColor],
      left: [style.borderLeftStyle, style.borderLeftWidth, style.borderLeftColor],
      right: [style.borderRightStyle, style.borderRightWidth, style.borderRightColor],
    };
    document.body.removeChild(el);
    return drawn[side]!;
  }), asks);
}

/** How a report names what Chromium computes. */
const saidComputed = (one: Computed): string => `the line style "${one[0]}", a width of "${one[1]}", the colour "${one[2]}"`;

/**
 * The two things Chromium is asked to draw for one reading: the declaration itself, and what the reader says a browser
 * holds of it. A dropped declaration leaves no longhand, as it leaves no border. The two come back in that order.
 */
const askedFor = ({ border, reading }: Found): { css: string; side: Side }[] => {
  const side = border.side;
  const shorthand = { css: `${border.prop}: ${border.value}${border.important ? ' !important' : ''}`, side };
  if (!('kept' in reading)) return [shorthand, { css: '', side }];
  const longhands = KINDS.flatMap((kind) => {
    const part = reading.kept[kind];
    return part ? [`border-${side}-${LONGHAND[kind]}: ${part.text}`] : [];
  }).join('; ');
  return [shorthand, { css: longhands, side }];
};

/** Values written for this check, and whether a browser keeps them. The reader must say the same of each. */
const SCRATCH: { value: string; kept: boolean }[] = [
  { value: 'var(--border-w) var(--border-style) var(--card-border)', kept: true },
  { value: '1px solid #ff0000', kept: true },
  { value: 'var(--btn-border-w) solid transparent', kept: true },
  { value: '0', kept: true },
  { value: 'solid', kept: true },
  { value: 'var(--border-style) var(--line)', kept: true },
  { value: 'thin dotted currentcolor', kept: true },
  { value: '1px hidden #ff0000', kept: true },
  // The declaration as the plan writes it before the fix, and the other ways of writing one thing twice.
  { value: 'var(--border-w) var(--border-style) solid var(--card-border)', kept: false },
  { value: '1px solid solid #ff0000', kept: false },
  { value: 'var(--border-style) dotted #ff0000', kept: false },
  { value: 'var(--border-w) 2px solid #ff0000', kept: false },
  { value: '1px solid transparent var(--line)', kept: false },
];

/** Every scratch value under every theme, with what the reader says of it. */
const scratchReadings = (): (Found & { said: boolean })[] =>
  THEMES.flatMap((theme) =>
    SCRATCH.map((one) => {
      const border = written(`border: ${one.value}`);
      return { theme, border, reading: read(theme, border), said: one.kept };
    }),
  );

/** One reading with what Chromium computed for it: from the declaration, and from what the reader says it holds. */
interface Drawn {
  found: Found;
  declaration: Computed;
  held: Computed;
}

/** What Chromium computes for every reading, a page for each theme. */
async function drawnByChromium(page: Page, found: Found[]): Promise<Drawn[]> {
  const out: Drawn[] = [];
  for (const theme of THEMES) {
    const mine = found.filter((one) => one.theme === theme);
    await page.setContent(pageOf(theme));
    const computed = await drawnIn(page, mine.flatMap(askedFor));
    mine.forEach((_one, at) => out.push({ found: mine[at]!, declaration: computed[at * 2]!, held: computed[at * 2 + 1]! }));
  }
  return out;
}

/** Where Chromium computes from a declaration something else than what the reader says it holds. Empty when the two agree everywhere. */
const disagreements = (drawn: Drawn[]): string[] =>
  drawn.flatMap(({ found, declaration, held }) =>
    declaration.every((value, at) => value === held[at]) ? [] : [`Chromium draws from "${found.border.prop}: ${found.border.value}" under "${found.theme.id}": ${saidComputed(declaration)}. From the width, the line style and the colour the reader says it holds, it draws: ${saidComputed(held)}.`],
  );

describe('a border that the stylesheets of a client site declare', () => {
  it('is one a browser keeps, under every theme', () => {
    const found = everyReading();
    for (const theme of THEMES) {
      const mine = found.filter((one) => one.theme === theme);
      console.log(`Under "${theme.id}", ${mine.length} border declarations are read, and the reader says a browser drops ${mine.filter((one) => 'dropped' in one.reading).length} of them.`);
    }
    expect(droppedProblems(found)).toEqual([]);
  });

  it('is read as Chromium reads it: for every declaration of the plan, and for values written to be kept and to be dropped, Chromium draws from the shorthand what it draws from the three longhands the reader says it holds', async () => {
    const page = await open();
    try {
      const drawn = [...(await drawnByChromium(page, everyReading())), ...(await drawnByChromium(page, scratchReadings()))];
      const version = page.context().browser()?.version() ?? 'an unknown version';
      const plan = drawn.slice(0, everyReading().length);
      const scratch = drawn.slice(plan.length);
      // How many readings Chromium draws no border from.
      const noEdge = (ones: Drawn[]): number => ones.filter((one) => one.declaration[0] === 'none' && one.declaration[1] === '0px').length;
      const saidDropped = (ones: Drawn[]): number => ones.filter((one) => 'dropped' in one.found.reading).length;
      console.log(
        `Chromium ${version}. Of the ${plan.length} readings of the plan's own declarations, the reader says a browser drops ${saidDropped(plan)}, `
          + `and Chromium draws the line style "none" and a width of "0px" from ${noEdge(plan.filter((one) => 'dropped' in one.found.reading))} of those. `
          + `Of the ${scratch.length} readings of the values written for this check, the reader says a browser drops ${saidDropped(scratch)}, `
          + `and Chromium draws the line style "none" and a width of "0px" from ${noEdge(scratch.filter((one) => 'dropped' in one.found.reading))} of those.`,
      );
      // 1. From the shorthand, Chromium draws what it draws from the width, the line style and the colour the reader says it holds.
      expect(disagreements(drawn)).toEqual([]);
      // 2. A declaration the reader says a browser drops leaves no border: no line style, and no width.
      const anEdgeFromADropped = drawn.filter((one) => 'dropped' in one.found.reading && (one.declaration[0] !== 'none' || one.declaration[1] !== '0px'));
      expect(anEdgeFromADropped.map((one) => `"${one.found.border.prop}: ${one.found.border.value}" under "${one.found.theme.id}" draws ${saidComputed(one.declaration)}`)).toEqual([]);
      // 3. A declaration the reader says a browser keeps keeps its line style.
      const lostStyle = drawn.filter((one) => 'kept' in one.found.reading && one.found.reading.kept.style && one.declaration[0] !== one.found.reading.kept.style.text);
      expect(lostStyle.map((one) => `"${one.found.border.prop}: ${one.found.border.value}" under "${one.found.theme.id}"`)).toEqual([]);
      // 4. The values written for this check are read as they are said to be: the broken ones dropped, the others kept.
      const misread = scratchReadings().filter((one) => ('dropped' in one.reading) === one.said);
      expect(misread.map((one) => `"border: ${one.border.value}" under "${one.theme.id}"`)).toEqual([]);
    } finally {
      await page.close();
    }
  });

  it('stops on a declaration it cannot read, so that it is never read past', () => {
    const theme = THEMES[0]!;
    expect(() => read(theme, written('border: 1px soild var(--line)'))).toThrow(
      'This check cannot read "soild" in "border: 1px soild var(--line)": it is not a width, a line style or a colour.',
    );
    expect(() => read(theme, written('border: 1px inherit'))).toThrow('This check cannot read "inherit"');
    // --tap-min is set by the base stylesheet, and not by a theme.
    expect(() => read(theme, written('border: var(--tap-min) solid var(--line)'))).toThrow(`The stylesheet of "${theme.id}" does not set --tap-min, so this check cannot put it in.`);
    expect(() => read(theme, written('border: var(--border-w, 2px) solid var(--line)'))).toThrow('it holds a function but a plain var(), a quoted text or a comma.');
    expect(() => read(theme, written('border: 1px solid color-mix(in srgb, var(--line) 50%, transparent)'))).toThrow('it holds a function but a plain var(), a quoted text or a comma.');
    // A token a theme sets twice cannot be put in.
    const twice: Theme = { ...theme, sheet: { ...theme.sheet, css: `${theme.sheet.css}\n[data-theme="${theme.id}"] { --border-w: 3px; }\n` } };
    expect(() => read(twice, written('border: var(--border-w) solid var(--line)'))).toThrow(`The stylesheet of "${theme.id}" sets --border-w 2 times, and this check reads one line.`);
  });
});

// ---------- A card, a chip and a field, through the cascade ----------

type Band = 'page' | 'surface' | 'tint' | 'dark';
const BANDS: Band[] = ['page', 'surface', 'tint', 'dark'];

/** One thing D.3 gives an edge, on a band. */
interface Thing {
  /** How a report names it. */
  name: string;
  band: Band;
  /** The elements between the band and the thing, from the outside in. */
  within: { tag: string; classes: string[] }[];
  tag: string;
  classes: string[];
  /** The token or the role the edge is drawn in, as D.3 names it for that thing on that band. */
  edge: string;
}

// ---------- The controls of a field, as its rules name them ----------

/** A rule of a field of D.3: what a report calls it, and the selectors it is written with. */
const EDGE_RULE: readonly [what: string, selector: RegExp] = ['the rule that gives the controls of a field their edge', /^\.ui-field (input|textarea|select)$/];
/** The rule of D.3 that gives a field in error its red edge, in the same words. */
const RED_RULE: readonly [what: string, selector: RegExp] = ['the rule that gives the controls of a field in error the red edge', /^\.ui-field-error (input|textarea|select)$/];

/** A rule of a field: its selector as a report writes it, and the controls it names, in its order. */
interface FieldRule {
  rule: string;
  controls: string[];
}

/**
 * A rule of a field in the stylesheet of the shared parts. It stops when the stylesheet holds no such rule, or more
 * than one, so one rule is never read in the place of another.
 */
function ruleOfAField([what, selector]: readonly [what: string, selector: RegExp]): FieldRule {
  const found: FieldRule[] = [];
  for (const sheet of parts()) {
    postcss.parse(sheet.css).walkRules((rule) => {
      if (!rule.selectors.every((one) => selector.test(one.trim()))) return;
      found.push({ rule: namedSelector(rule.selector), controls: rule.selectors.map((one) => selector.exec(one.trim())?.[1] ?? '') });
    });
  }
  if (found.length !== 1) {
    throw new Error(`This check cannot read ${what}: the stylesheet of the shared parts holds ${found.length} such rules, and this check reads one.`);
  }
  return found[0]!;
}

/** The rule that gives the controls of a field their edge. */
const EDGE: FieldRule = ruleOfAField(EDGE_RULE);
/** The rule that gives the controls of a field in error the red edge. */
const RED: FieldRule = ruleOfAField(RED_RULE);

// A rule that names no input names no field to read, and a rule of the edge that names no text area is not D.3's. The
// check stops on either, rather than read a field that is not there.
for (const { rule, controls } of [EDGE, RED]) {
  if (!controls.includes('input')) throw new Error(`This check cannot read "${rule}": it names no input, so there is no field to read.`);
}
if (!EDGE.controls.includes('textarea')) throw new Error(`This check cannot read "${EDGE.rule}": it names no text area, so it is not the rule of a field of D.3.`);

/** How a report names a control of a field: its tag, and "text area" for a text area. */
const saidControl = (control: string): string => (control === 'textarea' ? 'text area' : control);

/** How a report lists things: "a", "a and b", or "a, b and c". */
const listed = (things: readonly string[]): string =>
  things.length <= 1 ? things.join('') : `${things.slice(0, -1).join(', ')} and ${things.at(-1)!}`;

/** How a report names the controls of a rule, in its order: "the input and the text area", or "the input, the text area and the select". */
const saidControls = (controls: readonly string[]): string => listed(controls.map((one) => `the ${saidControl(one)}`));

/** The three controls a rule of a field can name. */
const CONTROLS = ['input', 'textarea', 'select'];

/** The controls the rules of D.3 leave out, so whose edge is not read: in a field, and in a field in error. Said for a report, and never held. */
const NOT_READ: string[] = [
  ...CONTROLS.filter((control) => !EDGE.controls.includes(control)).map((control) => `the ${saidControl(control)} of a field`),
  ...CONTROLS.filter((control) => !RED.controls.includes(control)).map((control) => `the ${saidControl(control)} of a field in error`),
];

const THINGS: Thing[] = BANDS.flatMap((band): Thing[] => [
  { name: `a card on the ${band} band`, band, within: [], tag: 'div', classes: ['ui-card'], edge: 'var(--card-border)' },
  { name: `a chip on the ${band} band`, band, within: [], tag: 'span', classes: ['ui-chip'], edge: band === 'dark' ? 'var(--on-dark-30)' : 'var(--chip-border)' },
  ...EDGE.controls.map((control): Thing => ({ name: `the ${saidControl(control)} of a field on the ${band} band`, band, within: [{ tag: 'div', classes: ['ui-field'] }], tag: control, classes: [], edge: 'var(--input-border)' })),
  ...RED.controls.map(
    (control): Thing => ({ name: `the ${saidControl(control)} of a field in error on the ${band} band`, band, within: [{ tag: 'div', classes: ['ui-field', 'ui-field-error'] }], tag: control, classes: [], edge: 'var(--error)' }),
  ),
  // A card on the dark band is a piece of a page band, and a chip in it keeps the edge of a chip on a page band.
  ...(band === 'dark' ? [{ name: 'a chip in a card on the dark band', band, within: [{ tag: 'div', classes: ['ui-card'] }], tag: 'span', classes: ['ui-chip'], edge: 'var(--chip-border)' } satisfies Thing] : []),
]);

/** The page's markup for each band, with every thing on it in a container, as a layout puts it. */
const markupOfBands = (): string =>
  BANDS.map((band) => {
    const things = THINGS.map((thing, at) => ({ thing, at })).filter(({ thing }) => thing.band === band);
    const inside = things
      .map(({ thing, at }) => {
        const open = (one: { tag: string; classes: string[] }): string => `<${one.tag}${one.classes.length ? ` class="${one.classes.join(' ')}"` : ''}>`;
        return `<div class="ui-container">${thing.within.map(open).join('')}<${thing.tag} id="thing-${at}"${thing.classes.length ? ` class="${thing.classes.join(' ')}"` : ''}></${thing.tag}>${thing.within.map(() => '</div>').join('')}</div>`;
      })
      .join('');
    return `<section class="ui-band-${band}" data-band="${band}">${inside}</section>`;
  }).join('');

/**
 * Where Chromium draws a thing otherwise than with the edge D.3 means: the width and the line style of the theme, in
 * the colour the plan names for that thing on that band. Empty when all is well. `shared` stands in for the base and
 * the shared parts, as a scratch copy with a fault in it.
 */
async function edgesDrawnIn(page: Page, shared: Sheet[] = sharedSheets()): Promise<string[]> {
  const problems: string[] = [];
  for (const theme of THEMES) {
    await page.setContent(pageOf(theme, `<main>${markupOfBands()}</main>`, shared));
    const drawn = await page.evaluate(
      (ids) =>
        ids.map((id) => {
          const style = getComputedStyle(document.getElementById(id)!);
          return [style.borderTopStyle, style.borderTopWidth, style.borderTopColor] as [string, string, string];
        }),
      THINGS.map((_thing, at) => `thing-${at}`),
    );
    // What D.3 means for the edge of a thing: the width and the line style of the theme, in the colour it names.
    const meant = await drawnIn(page, THINGS.map((thing) => ({ css: `border-top: var(--border-w) var(--border-style) ${thing.edge}`, side: 'top' as const })));
    THINGS.forEach((thing, at) => {
      if (drawn[at]!.every((value, side) => value === meant[at]![side])) return;
      problems.push(`Under "${theme.id}", ${thing.name} is drawn with ${saidComputed(drawn[at]!)}. D.3 means it to be drawn with ${saidComputed(meant[at]!)}.`);
    });
  }
  return problems;
}

describe("a card, a chip and a field, drawn by Chromium from the plan's own stylesheets", () => {
  it('are drawn with the edge D.3 means: the width and the line style of the theme, in the colour the plan names for that thing on that band, under every theme', async () => {
    const page = await open();
    try {
      const problems = await edgesDrawnIn(page);
      console.log(`Chromium draws ${THEMES.length * THINGS.length} things from the plan's own stylesheets, and ${problems.length} of them otherwise than with the edge D.3 means.`);
      console.log(`The rules of a field name ${saidControls(EDGE.controls)} for the edge, in "${EDGE.rule}", and ${saidControls(RED.controls)} for the red edge of a field in error, in "${RED.rule}".`);
      console.log(NOT_READ.length ? `The edge of ${listed(NOT_READ)} is not read: no rule of D.3 gives it one.` : 'Every control of a field is read, in a field and in a field in error.');
      expect(problems).toEqual([]);
    } finally {
      await page.close();
    }
  });
});

// What follows proves that the checks can fail, as vision.md asks of every check. The fault of issue #97 is put back
// into scratch copies of the stylesheets, so the plan's own text is never touched.

/**
 * The ten rules that wrote the line style twice before the fix, as a report writes their selectors. The rule of a field
 * is named as the stylesheet writes it, since #77 adds the select to it.
 */
const BEFORE_THE_FIX: string[] = [
  '.ui-card',
  '.ui-chip',
  EDGE.rule,
  '.s-faq-1-list',
  '.s-faq-1-item',
  '.s-header-1.ui-nav-open .s-header-1-panel',
  '.s-faq-2-list',
  '.s-faq-2-item',
  '.s-contact-1 select, .s-contact-1 textarea',
  '.s-footer-1-copy',
];

/** The three of them in the shared parts, which give a card, a chip and a field their edge. */
const OF_THE_PARTS: string[] = BEFORE_THE_FIX.slice(0, 3);

/**
 * Copies of the stylesheets with the line style written twice in the border of each rule named: the word `solid` after
 * the token of the theme, as the plan had it. It stops when a rule was not found, so a fault that was not planted is
 * never passed off as one.
 */
function withTheLineStyleTwice(sheets: Sheet[], rules: string[]): Sheet[] {
  const planted = new Set<string>();
  const out = sheets.map((sheet) => {
    const root = postcss.parse(sheet.css);
    let changed = false;
    root.walkRules((rule) => {
      const name = namedSelector(rule.selector);
      if (!rules.includes(name)) return;
      rule.walkDecls((decl) => {
        if (!decl.value.includes('var(--border-style) ')) return;
        decl.value = decl.value.replace('var(--border-style) ', 'var(--border-style) solid ');
        planted.add(name);
        changed = true;
      });
    });
    return changed ? { ...sheet, css: root.toString() } : sheet;
  });
  const missing = rules.filter((one) => !planted.has(one));
  if (missing.length) {
    throw new Error(`Nothing was planted in ${missing.join(', ')}: no stylesheet has that rule with a border in the line style of the theme.`);
  }
  return out;
}

describe('the same checks on scratch copies of the stylesheets with the line style written twice, as the plan had it before the fix', () => {
  it('the reader reports the ten declarations under each theme, as it did before the fix', () => {
    const problems = droppedProblems(everyReading(withTheLineStyleTwice(sheetsOf(), BEFORE_THE_FIX)));
    expect(problems).toHaveLength(BEFORE_THE_FIX.length * THEMES.length);
    // Every one of the ten is named under each theme, and nothing else is.
    for (const theme of THEMES) {
      const mine = problems.filter((one) => one.includes(`Under "${theme.id}"`));
      expect(mine).toHaveLength(BEFORE_THE_FIX.length);
      // A rule inside an at-rule is named with the at-rule after its selector, so the selector is looked for on its own.
      for (const selector of BEFORE_THE_FIX) expect(mine.filter((one) => one.includes(`"${selector}"`))).toHaveLength(1);
    }
    // The first is the card, under the first theme, with the reason.
    expect(problems[0]).toMatch(
      /^src\/site\/parts\/parts\.css, (?:the file|plan\.md under D\.3), line \d+: "\.ui-card" declares "border: var\(--border-w\) var\(--border-style\) solid var\(--card-border\)"\. Under "bold" it comes to "border: 2px solid solid var\(--line-strong\)", and a browser drops it, because it takes the line style twice: "solid" from var\(--border-style\) and "solid"\. A border takes one width, one line style and one colour, so nothing of it is drawn\.$/,
    );
  });

  it('Chromium draws no border from a card, a chip or a field on a page whose shared parts have the fault, as it did before the fix', async () => {
    const page = await open();
    try {
      const problems = await edgesDrawnIn(page, withTheLineStyleTwice(sharedSheets(), OF_THE_PARTS));
      expect(problems).toHaveLength(THEMES.length * THINGS.length);
      expect(problems.filter((one) => !one.includes('is drawn with the line style "none", a width of "0px"'))).toEqual([]);
      expect(problems[0]).toMatch(
        /^Under "bold", a card on the page band is drawn with the line style "none", a width of "0px", the colour "[^"]+"\. D\.3 means it to be drawn with the line style "solid", a width of "2px", the colour "[^"]+"\.$/,
      );
    } finally {
      await page.close();
    }
  });

  it('fail for one declaration with the fault alone, naming that thing and nothing else', async () => {
    const chip = BEFORE_THE_FIX[1]!;
    const problems = droppedProblems(everyReading(withTheLineStyleTwice(sheetsOf(), [chip])));
    expect(problems).toHaveLength(THEMES.length);
    expect(problems.filter((one) => !one.includes('".ui-chip" declares "border: var(--border-w) var(--border-style) solid var(--chip-border)"'))).toEqual([]);
    const page = await open();
    try {
      const drawn = await edgesDrawnIn(page, withTheLineStyleTwice(sharedSheets(), [chip]));
      const chips = THINGS.filter((thing) => thing.classes.includes('ui-chip'));
      expect(drawn).toHaveLength(THEMES.length * chips.length);
      expect(drawn.filter((one) => !chips.some((thing) => one.includes(` ${thing.name} is drawn with`)))).toEqual([]);
    } finally {
      await page.close();
    }
  });

  it('stops when a rule to plant the fault in is not in the stylesheets, so a fault that was not planted is never passed off as one', () => {
    expect(() => withTheLineStyleTwice(sheetsOf(), ['.ui-card', '.ui-nothing'])).toThrow(
      'Nothing was planted in .ui-nothing: no stylesheet has that rule with a border in the line style of the theme.',
    );
  });
});
