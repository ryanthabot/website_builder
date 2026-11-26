import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import { h, type ComponentType } from 'preact';
import { render } from 'preact-render-to-string';
import postcss, { type Declaration } from 'postcss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Chip, Eyebrow, Figure } from '../../src/site/parts';
import { COLOUR_PRESETS } from '../../src/site/tokens/presets';
import { alphaSteps } from '../../src/site/tokens/roles';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

/**
 * Issue 71. Four faults in the stylesheets and the shared parts that every layout is built on. Each is held by a
 * check that failed on the code as it was, and by the line as it was written, which its check must report. This file
 * began as the reproduction of the issue, and stays as its regression test.
 *
 * - A border names its line style once. `--border-style` holds "solid", so a `solid` written beside it made
 *   "1px solid solid", which no browser draws. Read in every stylesheet of the plan, in the five layouts of E.5 and
 *   in the stylesheets of a page, and measured in Chromium.
 * - Every rule of a field reaches the select, as it reaches the input and the text area. The form of E.6 has one.
 * - base.css holds the kit's lines: two for reduced motion, one for print, and a rule for `hidden`. Each is taken out
 *   in memory, and the check must say which is gone.
 * - `Eyebrow`, `Chip` and `Figure` put a mark given to them on the element that holds the text. A marketing line drawn
 *   through them is exported, and check-site.mjs finds a line that is still an example by its mark alone.
 * - The contract test of Task 1.9 reads every marketing rule through `sampleMarks`, so each item of a list and each
 *   nested field is read as well. That it can fail is held by tests/unit/plan-tasks-1-6-to-1-9.test.ts.
 * - The files of Task 1.6 are one text with plan.md, so that a change to one is a change to the other.
 *
 * A section of the plan is found by its heading and a stylesheet by its file, never by line number.
 */

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
const BASE = 'src/site/themes/styles/base.css';
const SUNLIT = 'src/site/themes/styles/sunlit.css';
const PARTS_CSS = 'src/site/parts/parts.css';
const PARTS_TSX = 'src/site/parts/index.tsx';
const PARTS_TEST = 'tests/unit/parts.test.tsx';
const CONTRACT_TEST = 'tests/unit/contract.test.ts';

// ---------- Reading plan.md ----------

/** One fenced block of the plan: its language, its lines, the plan line its first line is on, and the nearest line above it that says something. */
type Block = { lang: string; body: string[]; line: number; before: string };

const levelOf = (line: string): number => /^(#+) /.exec(line)?.[1]?.length ?? 0;

const BLOCKS: Block[] = (() => {
  const out: Block[] = [];
  for (let at = 0; at < PLAN.length; at++) {
    const open = /^(`{3,}|~{3,})(\S*)\s*$/.exec(PLAN.at(at) ?? '');
    if (!open) continue;
    const fence = open[1] ?? '```';
    const body: string[] = [];
    let close = at + 1;
    for (; close < PLAN.length && !(PLAN.at(close) ?? '').startsWith(fence); close++) body.push(PLAN.at(close) ?? '');
    if (close === PLAN.length) throw new Error(`A code block of plan.md is not closed: ${PLAN.at(at)}.`);
    let above = at - 1;
    while (above >= 0 && (PLAN.at(above) ?? '').trim() === '') above--;
    out.push({ lang: open[2] ?? '', body, line: at + 2, before: above === -1 ? '' : PLAN.at(above) ?? '' });
    at = close;
  }
  return out;
})();

/** The fenced blocks of one section of the plan: from its heading to the next heading of the same or a higher level. */
function sectionBlocks(heading: RegExp): Block[] {
  const start = PLAN.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, at) => at > start && levelOf(line) >= levelOf(PLAN.at(start) ?? ''));
  return BLOCKS.filter((block) => block.line - 1 >= start && (end === -1 || block.line - 1 < end));
}

/** A file the plan names on a line, in backticks. The first one on the line. */
const fileNamed = (line: string): string | undefined =>
  /`((?:src|tests|scripts|public)\/[\w./-]+?\.[a-z]+|[\w.-]+\.(?:ts|tsx|js|mjs|json|jsonc|css))`/.exec(line)?.[1];
const isCode = (lang: string): boolean => ['ts', 'tsx', 'js', 'mjs', 'css', 'json'].includes(lang);
const taskHeading = (task: string): RegExp => new RegExp(`^### Task ${task.replaceAll('.', String.raw`\.`)}: `);

// ---------- Stylesheets ----------

interface Sheet { name: string; css: string; where: (line: number) => string }
interface Styled { selectors: string[]; media: string | undefined; decls: Record<string, string> }

const LINE_STYLE = /\b(?:none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset)\b/i;
const STYLE_TOKEN = /var\(\s*--border-style\b/i;
/** The value with every var() taken out, so that only what is written beside them is read. */
const withoutVar = (value: string): string => value.replace(/var\((?:[^()]|\([^()]*\))*\)/g, ' ');

/** The border declarations that name --border-style and, beside it, a line-style word. No browser draws one. */
function bordersNamedTwice(sheet: Sheet): string[] {
  const out: string[] = [];
  postcss.parse(sheet.css).walkDecls(/^border(?:-(?:top|right|bottom|left|block|block-start|block-end|inline|inline-start|inline-end))?$/, (decl) => {
    if (STYLE_TOKEN.test(decl.value) && LINE_STYLE.test(withoutVar(decl.value))) {
      out.push(`${sheet.where(decl.source?.start?.line ?? 0)}: ${decl.prop}: ${decl.value.trim()}`);
    }
  });
  return out;
}

/** Every rule of a stylesheet: its selectors, the at-rule it sits under, and what it declares. */
function rulesOf(css: string): Styled[] {
  const out: Styled[] = [];
  postcss.parse(css).walkRules((rule) => {
    const parent = rule.parent;
    out.push({
      selectors: rule.selectors.map((selector) => selector.replace(/\s+/g, ' ')),
      media: parent !== undefined && 'name' in parent ? `${parent.name} ${parent.params}` : undefined,
      decls: Object.fromEntries(
        rule.nodes.filter((node): node is Declaration => node.type === 'decl').map((node): [string, string] => [node.prop, node.important ? `${node.value} !important` : node.value]),
      ),
    });
  });
  return out;
}

/** An input of a field, with or without a state: `.ui-field input`, `.ui-field-error input:focus-visible`. */
const INPUT_OF_A_FIELD = /^\.ui-field(?:-error)? input(?::[\w-]+)?$/;

/** Every selector of a stylesheet that reads the input of a field, with no select read beside it. */
function fieldRulesWithoutSelect(css: string): string[] {
  const selectors = rulesOf(css).flatMap((rule) => rule.selectors);
  return selectors.filter((selector) => INPUT_OF_A_FIELD.test(selector) && !selectors.includes(selector.replace(' input', ' select')));
}

/** The kit's four lines for reduced motion (styles.css 1261 to 1264). */
const KIT_LINES = [
  'animation-duration: 0.01ms !important;',
  'animation-iteration-count: 1 !important;',
  'transition-duration: 0.01ms !important;',
  'transition-delay: 0ms !important;',
] as const;
const PRINT_REVEAL = 'in print, a rule that shows what reveal hid';
const HIDDEN_RULE = '[hidden] { display: none !important; }';

/** What base.css lacks of what this check holds it to: each of the kit's lines, the rule that shows in print what reveal hid, and a rule for hidden. */
function lackingFromBase(css: string): string[] {
  const rules = rulesOf(css);
  const motion = rules.find((rule) => rule.media === 'media (prefers-reduced-motion: reduce)' && rule.selectors.join(', ') === '*, *::before, *::after');
  const lacking: string[] = [];
  for (const line of KIT_LINES) {
    const [property, value] = line.replace(' !important;', '').split(': ') as [string, string];
    if (motion?.decls[property] !== `${value} !important`) lacking.push(line);
  }
  if (!rules.some((rule) => rule.media === 'media print' && rule.selectors.some((selector) => /\[data-reveal\]/.test(selector)) && rule.decls.opacity === '1 !important')) lacking.push(PRINT_REVEAL);
  if (!rules.some((rule) => rule.media === undefined && rule.selectors.includes('[hidden]') && rule.decls.display === 'none !important')) lacking.push(HIDDEN_RULE);
  return lacking;
}

// ---------- The files, and the pages they make ----------

const text = (file: string): string => readFileSync(join(ROOT, file), 'utf8');

const planSheets: Sheet[] = BLOCKS.filter((block) => block.lang === 'css')
  .map((block) => ({ name: 'plan.md', css: block.body.join('\n'), where: (line) => `plan.md:${block.line + line - 1}` }));
const REFERENCE_LINES = text('tests/unit/plan-reference-layouts.ts').split(/\r?\n/);
const referenceSheets: Sheet[] = Object.entries(REFERENCE_LAYOUTS).filter(([file]) => file.endsWith('.css')).map(([file, css]) => ({
  name: file,
  css,
  where: (line) => `tests/unit/plan-reference-layouts.ts:${REFERENCE_LINES.findIndex((line) => line.includes(`'${file}': String.raw\``)) + line}`,
}));

const ROLES_STYLE = Object.entries(COLOUR_PRESETS.find((preset) => preset.id === 'teal-sun')?.roles ?? {}).map(([role, hex]) => `--${role}:${hex}`).join(';');
const ALPHA_CSS = `:root {\n${Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n')}\n}`;
/** The stylesheets of a page as F.5 stacks them: the theme, the see-through steps, then the base, the parts and what the test adds. */
const stacked = (...styles: string[]): string[] => [text(SUNLIT), ALPHA_CSS, ...styles];

/** A page with the stylesheets stacked as F.5 stacks them, and the roles of "Teal and sun" on <html>. */
function pageOf(styles: string[], body: string): string {
  return [
    '<!doctype html>',
    `<html lang="en" data-theme="sunlit" class="js" style="${ROLES_STYLE}">`,
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    ...styles.map((css) => `<style>${css}</style>`),
    '</head>',
    `<body class="ui-band-page"><a class="ui-skip-link" href="#main">Skip to content</a><main id="main" style="padding:16px">${body}</main></body>`,
    '</html>',
  ].join('\n');
}

/** The parts of Appendix D.3 that have a border, and the controls of the form of E.6, each in a field. */
const PARTS_PAGE = `
  <div class="ui-card" id="card">A card</div>
  <p><span class="ui-chip" id="chip">A chip</span></p>
  <div class="ui-field">
    <label for="contact-name">Name</label>
    <input id="contact-name" name="name" type="text" autocomplete="name" />
  </div>
  <div class="ui-field">
    <label for="contact-service">What do you need?</label>
    <select id="contact-service" name="service"><option value="">Choose</option></select>
  </div>
  <div class="ui-field">
    <label for="contact-message">Message</label>
    <textarea id="contact-message" name="message" rows="3"></textarea>
  </div>
  <span id="as-card-border" style="color:var(--card-border)">.</span>
  <span id="as-chip-border" style="color:var(--chip-border)">.</span>
  <span id="as-input-border" style="color:var(--input-border)">.</span>
  <span id="as-field" style="background:var(--field)">.</span>
  <span id="as-field-radius" style="border-radius:var(--field-radius)">.</span>`;

/** A page with an endless animation, a delayed transition, what reveal has not shown yet, and two shut elements. */
const MOTION_CSS = `
@keyframes spin { to { rotate: 1turn; } }
.spin { width: 1rem; height: 1rem; background: var(--action); animation: spin 1s linear infinite; }
.delayed { transition: opacity 0.3s ease 0.2s; }
.panel { display: grid; padding: var(--pad-item); background: var(--surface); }`;
const MOTION_PAGE = `
  <p id="reveal" data-reveal>Rises into place when it enters the viewport</p>
  <p id="revealed" data-reveal class="is-in">Already in view</p>
  <div id="spin" class="spin"></div>
  <p id="delayed" class="delayed">Waits before it fades</p>
  <div id="panel" class="panel" hidden>A shut panel, with a rule of a layout that gives it a display</div>
  <div id="plain" hidden>A shut element, with no rule of its own</div>`;

let browser: Browser;

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

type Style = Record<string, string>;
interface Controls { card: Style; chip: Style; input: Style; textarea: Style; select: Style }
const BORDER = ['border-top-width', 'border-top-style', 'border-top-color', 'border-radius', 'min-height', 'height', 'background-color'];

async function open(html: string): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  await page.setContent(html);
  return page;
}

async function computed(page: Page, selector: string, properties: string[]): Promise<Style> {
  return page.evaluate(
    ([target, props]) => {
      const style = getComputedStyle(document.querySelector(target)!);
      return Object.fromEntries(props.map((property) => [property, style.getPropertyValue(property)]));
    },
    [selector, properties] as [string, string[]],
  );
}

/** What the theme sets for the width and the style of a border, read from its own tokens on <html>. */
async function borderOfTheTheme(page: Page): Promise<{ width: string; style: string }> {
  return page.evaluate(() => {
    const theme = getComputedStyle(document.documentElement);
    return { width: theme.getPropertyValue('--border-w').trim(), style: theme.getPropertyValue('--border-style').trim() };
  });
}

/** What the browser says of the card, the chip and the three controls: each top border as one string, and everything read. */
async function borders(page: Page): Promise<{ drawn: Record<keyof Controls, string>; read: Controls }> {
  const read: Controls = {
    card: await computed(page, '#card', BORDER),
    chip: await computed(page, '#chip', BORDER),
    input: await computed(page, '#contact-name', BORDER),
    textarea: await computed(page, '#contact-message', BORDER),
    select: await computed(page, '#contact-service', BORDER),
  };
  // A border as the issue's table writes it: "0px none", or "1px solid rgb(225, 232, 229)".
  const one = (style: Style): string => `${style['border-top-width']} ${style['border-top-style']}${style['border-top-style'] === 'none' ? '' : ` ${style['border-top-color']}`}`;
  return { drawn: { card: one(read.card), chip: one(read.chip), input: one(read.input), textarea: one(read.textarea), select: one(read.select) }, read };
}

// ---------- A border names its line style once ----------

/** The line as D.3 wrote it before issue 71, and as it is written since. */
const OLD_BORDER = '.s-faq-1-list { border-top: var(--border-w) var(--border-style) solid var(--line); }';
const NEW_BORDER = '.s-faq-1-list { border-top: var(--border-w) var(--border-style) var(--line); }';

describe('a border names its line style once', () => {
  it('in every stylesheet of the plan', () => {
    const found = planSheets.flatMap((sheet) => bordersNamedTwice(sheet));
    expect(found, `${found.length} declarations:\n${found.map((one) => `  ${one}`).join('\n')}`).toEqual([]);
  });

  it('in the five layouts of E.5', () => {
    const found = referenceSheets.flatMap((sheet) => bordersNamedTwice(sheet));
    expect(found, `${found.length} declarations:\n${found.map((one) => `  ${one}`).join('\n')}`).toEqual([]);
  });

  it('in the base stylesheet, the theme and the parts of a page', () => {
    const found = [BASE, SUNLIT, PARTS_CSS].flatMap((file) => bordersNamedTwice({ name: file, css: text(file), where: (line) => `${file}:${line}` }));
    expect(found, `${found.length} declarations:\n${found.map((one) => `  ${one}`).join('\n')}`).toEqual([]);
  });

  it('and the check reports the line as it was written, and not the lines that are right', () => {
    const sheet = (css: string): Sheet => ({ name: 'a stylesheet of one line', css, where: () => 'line 1' });
    expect(bordersNamedTwice(sheet(OLD_BORDER))).toEqual(['line 1: border-top: var(--border-w) var(--border-style) solid var(--line)']);
    expect(bordersNamedTwice(sheet(NEW_BORDER))).toEqual([]);
    // A line style written out beside another token names the style once, so it is right.
    expect(bordersNamedTwice(sheet('.s-faq-1 { border: var(--btn-border-w) solid transparent; }'))).toEqual([]);
  });

  it('Chromium draws the border of a card, a chip and the three controls of a field: a width above 0, the style of the theme, the colour of a role', async () => {
    const page = await open(pageOf(stacked(text(BASE), text(PARTS_CSS)), PARTS_PAGE));
    const { drawn, read } = await borders(page);
    const theme = await borderOfTheTheme(page);
    const colour = async (id: string): Promise<string> => (await computed(page, `#${id}`, ['color'])).color ?? '';
    const roles = { card: await colour('as-card-border'), chip: await colour('as-chip-border'), field: await colour('as-input-border') };
    await page.close();
    const top = { card: drawn.card, chip: drawn.chip, input: drawn.input, textarea: drawn.textarea, select: drawn.select };
    for (const [name, border] of Object.entries(top)) expect(parseFloat(read[name as keyof Controls]['border-top-width'] ?? '0'), `${name}: ${border}`).toBeGreaterThan(0);
    expect(Object.fromEntries(Object.entries(read).map(([name, style]) => [name, style['border-top-style']]))).toEqual({ card: theme.style, chip: theme.style, input: theme.style, textarea: theme.style, select: theme.style });
    expect(top).toEqual({
      card: `${theme.width} ${theme.style} ${roles.card}`,
      chip: `${theme.width} ${theme.style} ${roles.chip}`,
      input: `${theme.width} ${theme.style} ${roles.field}`,
      textarea: `${theme.width} ${theme.style} ${roles.field}`,
      select: `${theme.width} ${theme.style} ${roles.field}`,
    });
  });
});

// ---------- Every rule of a field reaches the select ----------

/** The rules of a field as D.3 wrote them before issue 71: the input and the text area, and no select. */
const OLD_FIELD_RULES = `.ui-field input,
.ui-field textarea { width: 100%; }
.ui-field input::placeholder,
.ui-field textarea::placeholder { color: var(--muted); }
.ui-field input:focus-visible { outline: 3px solid var(--action-text); }
.ui-field-error input { border-color: var(--error); }
.ui-field-error input:focus-visible { outline-color: var(--error); }`;

describe('every rule of a field reaches the select', () => {
  it('in parts.css, beside every selector that reads the input of a field there is one that reads a select', () => {
    const missing = fieldRulesWithoutSelect(text(PARTS_CSS));
    expect(missing, `${missing.length} selectors read the input with no select beside them:\n${missing.map((one) => `  ${one}`).join('\n')}`).toEqual([]);
  });

  it('and the check reports the rules as they were written', () => {
    // Four, and not five: the hint is the placeholder of an input and of a text area, and a select has none.
    expect(fieldRulesWithoutSelect(OLD_FIELD_RULES)).toEqual([
      '.ui-field input',
      '.ui-field input:focus-visible',
      '.ui-field-error input',
      '.ui-field-error input:focus-visible',
    ]);
  });

  it('Chromium draws a select in a field as a field: at least 44px high, filled with the field, with its radius and its border', async () => {
    const page = await open(pageOf(stacked(text(BASE), text(PARTS_CSS)), PARTS_PAGE));
    const { read } = await borders(page);
    const theme = await borderOfTheTheme(page);
    const one = async (id: string, property: string): Promise<string> => (await computed(page, `#${id}`, [property]))[property] ?? '';
    const field = { fill: await one('as-field', 'background-color'), radius: await one('as-field-radius', 'border-radius'), border: `${theme.width} ${theme.style} ${await one('as-input-border', 'color')}` };
    await page.close();
    const select = read.select;
    const measured = { height: select.height, 'min-height': select['min-height'], fill: select['background-color'], radius: select['border-radius'], border: `${select['border-top-width']} ${select['border-top-style']} ${select['border-top-color']}` };
    expect(parseFloat(select.height ?? '0'), `the select is ${select.height ?? 'not drawn'} high`).toBeGreaterThanOrEqual(44);
    expect({ fill: measured.fill, radius: measured.radius, border: measured.border }).toEqual(field);
  });
});

// ---------- base.css holds the kit's lines ----------

describe('base.css holds the kit’s lines for motion, for print and for hidden', () => {
  const base = (): string => text(BASE);

  it('under reduced motion, every element runs an animation once and waits for no transition', () => {
    const lacking = lackingFromBase(base());
    expect(lacking.filter((line) => (KIT_LINES as readonly string[]).includes(line)), 'lines the kit has for reduced motion').toEqual([]);
  });

  it('in print, what reveal hid is shown', () => {
    expect(lackingFromBase(base()).filter((line) => line === PRINT_REVEAL)).toEqual([]);
  });

  it('an element with the attribute hidden is hidden by a stylesheet', () => {
    expect(lackingFromBase(base()).filter((line) => line === HIDDEN_RULE)).toEqual([]);
  });

  it('and the check reports each line taken out', () => {
    const whole = base();
    for (const line of KIT_LINES) expect(lackingFromBase(whole.replace(line, '')), line).toEqual([line]);
    const withoutPrint = whole.split('\n').filter((line) => !/\[data-reveal\][^{]*\{[^}]*opacity: 1 !important/.test(line)).join('\n');
    expect(lackingFromBase(withoutPrint)).toEqual([PRINT_REVEAL]);
    const withoutHidden = whole.split('\n').filter((line) => !/^\[hidden\]/.test(line)).join('\n');
    expect(lackingFromBase(withoutHidden)).toEqual([HIDDEN_RULE]);
  });

  it('Chromium: under reduced motion, an endless animation runs once and no transition waits', async () => {
    const page = await open(pageOf(stacked(text(BASE), text(PARTS_CSS), MOTION_CSS), MOTION_PAGE));
    await page.emulateMedia({ media: 'screen', reducedMotion: 'reduce' });
    const spin = await computed(page, '#spin', ['animation-iteration-count']);
    const delayed = await computed(page, '#delayed', ['transition-delay']);
    await page.close();
    expect({ 'animation-iteration-count': spin['animation-iteration-count'], 'transition-delay': delayed['transition-delay'] }).toEqual({ 'animation-iteration-count': '1', 'transition-delay': '0s' });
  });

  it('Chromium: an element with the attribute hidden, that a rule gives a display, is not shown', async () => {
    const page = await open(pageOf(stacked(text(BASE), text(PARTS_CSS), MOTION_CSS), MOTION_PAGE));
    const measured = { 'with a rule of a layout': (await computed(page, '#panel', ['display'])).display ?? '', 'with no rule of its own': (await computed(page, '#plain', ['display'])).display ?? '' };
    await page.close();
    expect(measured).toEqual({ 'with a rule of a layout': 'none', 'with no rule of its own': 'none' });
  });

  it('Chromium: in print, what reveal has not shown yet is on the page', async () => {
    const page = await open(pageOf(stacked(text(BASE), text(PARTS_CSS), MOTION_CSS), MOTION_PAGE));
    // Changing the media starts the fade that .js [data-reveal] puts on its opacity (--reveal-time). A page is printed
    // at the end of every transition, so the style is read once the fade is over.
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(800);
    const measured = { 'not yet revealed': (await computed(page, '#reveal', ['opacity'])).opacity ?? '', revealed: (await computed(page, '#revealed', ['opacity'])).opacity ?? '' };
    await page.close();
    expect(measured).toEqual({ 'not yet revealed': '1', revealed: '1' });
  });
});

// ---------- The shared parts carry the mark ----------

type Part = (props: Record<string, unknown>) => unknown;
const PARTS = { Eyebrow, Chip, Figure } as unknown as Record<'Eyebrow' | 'Chip' | 'Figure', Part>;
const drawn = (Part: Part, props: Record<string, unknown>, ...children: string[]): string =>
  render(h(Part as ComponentType<Record<string, unknown>>, props, ...children));

describe('the shared parts that hold a marketing line carry the mark', () => {
  it('Eyebrow, Chip and Figure put a mark given to them on the element that holds the text, and nowhere else', () => {
    const mark = { 'data-sample': '' };
    const got = {
      Eyebrow: drawn(PARTS.Eyebrow, mark, 'Family run since 2012'),
      Chip: drawn(PARTS.Chip, mark, 'Starting price'),
      Figure: drawn(PARTS.Figure, { value: '£100', label: 'Starting price', ...mark }),
    };
    expect(got).toEqual({
      Eyebrow: '<p class="ui-eyebrow" data-sample="">Family run since 2012</p>',
      Chip: '<span class="ui-chip" data-sample="">Starting price</span>',
      // The label is the marketing line. The figure is a fact, and facts are never marked.
      Figure: '<div class="ui-figure"><span class="ui-figure-value">£100</span><span class="ui-figure-label" data-sample="">Starting price</span></div>',
    });
  });
});

// ---------- The contract test of Task 1.9, and the files of Task 1.6 ----------

describe('the plan and the files of Task 1.6', () => {
  it('the contract test of Task 1.9 asks sampleMarks for the lines of a layout, so no path is skipped', () => {
    const test = sectionBlocks(taskHeading('1.9')).find((block) => fileNamed(block.before) === CONTRACT_TEST)?.body.join('\n') ?? '';
    const marks = /it\('marks every marketing line[^']*', \(\) => \{[\s\S]*?\n {6}\}\);/.exec(test)?.[0] ?? '';
    expect(marks, 'the test of the mark in the contract test of Task 1.9').toMatch(/sampleMarks\(/);
    expect(marks).not.toMatch(/includes\('\*'\)|includes\('\.'\)/);
  });

  it('the base stylesheet, the theme, the parts and the test of the parts are the text of plan.md', () => {
    const same = (one: string, other: string): boolean => one.replaceAll('\r', '').trimEnd() === other.replaceAll('\r', '').trimEnd();
    const of: [RegExp, string][] = [[/^### D\.1 /, BASE], [/^### D\.2 /, SUNLIT], [/^### D\.3 /, PARTS_TSX], [/^### D\.3 /, PARTS_CSS], [taskHeading('1.6'), PARTS_TEST]];
    const differ = of
      .filter(([heading, file]) => {
        const given = sectionBlocks(heading).find((block) => isCode(block.lang) && fileNamed(block.before) === file)?.body.join('\n');
        return given === undefined || !same(given, text(file));
      })
      .map(([, file]) => file);
    expect(differ, 'files that differ from the block of plan.md that gives them').toEqual([]);
  });
});
