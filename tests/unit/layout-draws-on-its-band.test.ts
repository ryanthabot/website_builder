import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type Page } from '@playwright/test';
import postcss from 'postcss';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { layoutCss } from '../../src/site/contract/catalog';
import { lintLayoutCss } from '../../src/site/contract/lint';
import type { RenderContext } from '../../src/site/contract/section';
import { renderBody } from '../../src/site/generator/render';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import type { Design, SectionInstance, SectionType } from '../../src/site/spec/design';
import { THEMES } from '../../src/site/themes';
import { contrast, fromLch } from '../../src/site/tokens/colour';
import { deriveColourSet } from '../../src/site/tokens/derive';
import { COLOUR_PRESETS, resolveColourSet } from '../../src/site/tokens/presets';
import { REQUIRED_PAIRS, alphaSteps } from '../../src/site/tokens/roles';
import { blocks, readPlan, section } from './plan-read';
import { REFERENCE_LAYOUTS } from './plan-reference-layouts';

/**
 * Issue #152. `footer-1` and `contact-1` ask for the dark band, and the rhythm of E.2 gives the page band to the
 * second of two neighbours that ask for the same band. So a footer under a dark contact section is drawn on `page`,
 * and so is a contact section under another dark section. The two stylesheets wrote the colours of the dark band with
 * no band in the selector, so on the page band they drew light text on the light page.
 *
 * This file reads what Chromium draws, from the real renderer and the real rhythm, with the stylesheets stacked as
 * F.5 stacks them. For every element that holds text in the two layouts it reads its colour, the fill behind it, its
 * size and its weight, and holds the pair to 4.5:1, or to 3:1 for large text. Each link is read again under hover. It
 * stops on anything it cannot read: a colour that is no role of the colour set, a fill that lets what is behind it
 * show through, a link the pointer never reached, a page that holds no text.
 *
 * A reading says what one colour set draws. So every pair that is read is named back to its roles and must be one of
 * REQUIRED_PAIRS, and each of those is measured for every preset, for the common brand colours and for the 10,000
 * random brand colours of derive.test.ts, on a light base and on a dark base.
 *
 * Last, the fault is put back into scratch copies of the two stylesheets, which are read again as they were before
 * the fix. The stylesheets on disk are never touched.
 */

const ROOT = process.cwd();
const FILES = { 'footer-1': 'src/site/sections/footer/1/style.css', 'contact-1': 'src/site/sections/contact/1/style.css' } as const;
type Layout = keyof typeof FILES;
type Sheets = Partial<Record<Layout, string>>;
const WIDTHS = [390, 1280] as const;
/** The colours of the dark band that the two layouts wrote with no band in the selector. */
const OF_THE_DARK_BAND = ['on-dark', 'on-dark-soft', 'action-light'];
/** When this file exists, the pages are kept beside it as pictures, for a person to look at. */
const SHOTS = 'artifacts/issue-152/screenshots';
const readFile = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

// ---------- The themes, and the stylesheets of a page as F.5 stacks them ----------

interface Theme {
  id: string;
  base: 'light' | 'dark';
  preset: string;
  css: string;
}

/** Every theme with a stylesheet: each file under src/site/themes/styles/, and each one plan.md gives under Appendix D until a task makes the file. */
function themes(): Theme[] {
  const out: Theme[] = THEMES.map((theme) => ({ id: theme.id, base: theme.base, preset: theme.colours.preset, css: theme.css }));
  const given = blocks(section(readPlan(), /^## Appendix D/));
  for (const css of given.filter((one) => one.lang === 'css')) {
    const text = css.body.join('\n');
    const id = /\[data-theme="([\w-]+)"\]/.exec(text)?.[1];
    if (!id || out.some((one) => one.id === id)) continue;
    const module = given.filter((one) => one.lang === 'ts').find((one) => one.body.includes(`  id: '${id}',`))?.body.join('\n');
    const base = module && /^ {2}base: '(light|dark)',\r?$/m.exec(module)?.[1];
    const preset = module && /colours: \{ preset: '([\w-]+)' \}/.exec(module)?.[1];
    if (!base || !preset) throw new Error(`This check cannot read the theme "${id}" that plan.md gives: it needs its base and its colour set.`);
    out.push({ id, base: base as Theme['base'], preset, css: `${text}\n` });
  }
  if (!out.length) throw new Error('No theme has a stylesheet this check can read, so nothing was drawn.');
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

const THEMES_READ = themes();
const ALPHA = ':root {\n' + Object.entries(alphaSteps()).map(([name, value]) => `  ${name}: ${value};`).join('\n') + '\n}\n';
const BASE = readFile('src/site/themes/styles/base.css');
const PARTS = readFile('src/site/parts/parts.css');
/** A transition would be caught on its way from one colour to another. */
const STILL = '*, *::before, *::after { transition: none !important; }';
const PRESETS = COLOUR_PRESETS.map((preset) => preset.id);

/** A colour set by role, in lower case, as Chromium writes a colour. */
const lower = (roles: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(roles).map(([role, hex]) => [role, hex.toLowerCase()]));
/** Every role a colour is in a colour set. */
const namesIn = (roles: Record<string, string>): Record<string, string[]> => {
  const out: Record<string, string[]> = {};
  for (const [role, hex] of Object.entries(roles)) (out[hex] ??= []).push(role);
  return out;
};

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};

const sectionOf = (id: string, type: SectionType): SectionInstance => ({ id, type, layout: 1 });
/** The page of the issue, where the rhythm gives the footer the page band. */
const REFERENCE: Design = {
  v: 1,
  theme: 'sunlit',
  colours: { preset: 'teal-sun' },
  sections: [sectionOf('header', 'header'), sectionOf('hero', 'hero'), { id: 'faq', type: 'faq', layout: 2 }, sectionOf('contact', 'contact'), sectionOf('footer', 'footer')],
};
/** A second contact section under a dark one, which the rhythm gives the page band. */
const SECOND: Design = {
  ...REFERENCE,
  sections: [sectionOf('header', 'header'), sectionOf('hero', 'hero'), sectionOf('contact', 'contact'), sectionOf('booking', 'contact'), sectionOf('footer', 'footer')],
};
/** A footer under a section on the page band keeps the dark band it asks for. */
const DARK_FOOTER: Design = { ...REFERENCE, sections: [sectionOf('header', 'header'), sectionOf('hero', 'hero'), sectionOf('footer', 'footer')] };

/** The page of a design under a theme and a colour set, as F.5 stacks its stylesheets. `sheets` stands in for the stylesheet of a layout, as a scratch copy with a fault in it. */
function pageOf(theme: Theme, preset: string, design: Design, sheets: Sheets = {}): string {
  const roles = Object.entries(resolveColourSet({ preset }, theme.base).roles)
    .map(([role, hex]) => `--${role}:${hex}`)
    .join(';');
  const used = [...new Set(design.sections.map((section) => `${section.type}-${section.layout}`))];
  const layouts = used.map((key) => {
    const cut = key.lastIndexOf('-');
    return sheets[key as Layout] ?? layoutCss(key.slice(0, cut) as SectionType, Number(key.slice(cut + 1)));
  });
  if (layouts.some((css) => !css)) throw new Error(`A layout of the page has no stylesheet: ${used.join(', ')}.`);
  return [
    '<!doctype html>',
    `<html data-theme="${theme.id}" style="${roles}">`,
    '<head><meta charset="utf-8"><style>',
    STILL,
    theme.css,
    ALPHA,
    BASE,
    PARTS,
    ...layouts,
    '</style></head>',
    `<body>${renderBody({ design, content: buildFixtureContent(design, 'default'), mode: 'export', ctx })}</body>`,
    '</html>',
  ].join('\n');
}

// ---------- What Chromium draws ----------

/** One element that holds text: what it is, where, and what Chromium draws for it. */
interface Reading {
  layout: Layout;
  /** The band the rhythm gave the section, as its root says. */
  band: string;
  /** The element, as "p.s-footer-1-name". */
  where: string;
  /** The first words it holds. */
  text: string;
  /** Read with the pointer over the link. */
  hover: boolean;
  /** The colour of the text and the fill behind it, as "#rrggbb". */
  colour: string;
  fill: string;
  /** The roles the two colours are in the colour set of the page, as "on-dark" and "bg". */
  fg: string;
  bg: string;
  size: number;
  weight: number;
}

/** What was read on a page: the texts of one layout, and the readings this check could not make. */
interface Read {
  layout: Layout;
  readings: Reading[];
  /** Why a text could not be read, one line each. Empty when all were. */
  unread: string[];
}

/** The roles two colours are in a colour set: a pair the verifier holds when there is one, and else the first role of each. */
function named(colour: string, fill: string, names: Record<string, string[]>): [string, string] | undefined {
  const held = (fg: string, bg: string): boolean => REQUIRED_PAIRS.some((rule) => (rule.fg === fg && rule.bg === bg) || (rule.fg === bg && rule.bg === fg));
  for (const fg of names[colour] ?? []) for (const bg of names[fill] ?? []) if (held(fg, bg)) return [fg, bg];
  const fg = names[colour]?.[0];
  const bg = names[fill]?.[0];
  return fg && bg ? [fg, bg] : undefined;
}

/**
 * Every text of one section: its colour, the fill behind it, its size and weight, and each link again under hover.
 * `id` is the section on the page, as the rhythm gave it its band.
 */
async function read(page: Page, layout: Layout, id: string, names: Record<string, string[]>): Promise<Read> {
  const band = await page.$eval(`#${id}`, (el) => el.getAttribute('data-band') ?? '');
  const found = await page.evaluate((root) => {
    const parse = (value: string): number[] | null => {
      const match = /^rgba?\(([^)]+)\)$/.exec(value.trim());
      return match ? match[1]!.split(/[\s,/]+/).filter(Boolean).map(Number) : null;
    };
    const hex = (rgb: number[]): string => '#' + rgb.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    /** The first fill behind an element that nothing shows through. */
    const behind = (el: Element): { hex: string; why?: undefined } | { hex?: undefined; why: string } => {
      for (let at: Element | null = el; at; at = at.parentElement) {
        const value = getComputedStyle(at).backgroundColor;
        const rgb = parse(value);
        if (!rgb) return { why: `it cannot read the fill "${value}"` };
        const alpha = rgb[3] ?? 1;
        if (alpha === 0) continue;
        if (alpha < 1) return { why: 'a fill lets what is behind it show through' };
        return { hex: hex(rgb) };
      }
      return { why: 'no fill is behind it' };
    };
    const of = (el: Element): { where: string; text: string; size: number; weight: number } & ({ colour: string; fill: string } | { why: string }) => {
      const style = getComputedStyle(el);
      const colour = parse(style.color);
      const fill = behind(el);
      const where = el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).join('.')}` : '');
      const text = (el.textContent ?? '').trim().slice(0, 40);
      const size = parseFloat(style.fontSize);
      const weight = parseInt(style.fontWeight, 10) || 400;
      if (!colour) return { where, text, size, weight, why: `it cannot read the colour "${style.color}"` };
      if (fill.hex === undefined) return { where, text, size, weight, why: fill.why };
      return { where, text, size, weight, colour: hex(colour), fill: fill.hex };
    };
    const target = document.getElementById(root)!;
    const out: ({ where: string; text: string; size: number; weight: number } & ({ colour: string; fill: string } | { why: string }))[] = [];
    const seen = new Set<Element>();
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!node.nodeValue?.trim() || !el || seen.has(el) || el.closest('[hidden]')) continue;
      seen.add(el);
      out.push(of(el));
    }
    // Each link in its turn, with the pointer over it. One page holds them all, so each is read once.
    const links = [...target.querySelectorAll('a')];
    return { out, links: links.length };
  }, id);
  // The links are hovered one at a time, as each needs the pointer; the rest is read at once.
  const readings: Reading[] = [];
  const unread: string[] = [];
  for (const one of found.out) {
    if ('why' in one) unread.push(`${layout} ("${one.text}" in ${one.where}): ${one.why}.`);
  }
  const rest = found.out.filter((one): one is typeof one & { colour: string; fill: string } => !('why' in one));
  const toReading = (one: { where: string; text: string; colour: string; fill: string; size: number; weight: number }, hover: boolean): Read => {
    const roles = named(one.colour, one.fill, names);
    if (!roles) return { layout, readings: [], unread: [`${layout} ("${one.text}" in ${one.where}): ${one.colour} on ${one.fill} is not two roles of the colour set.`] };
    return { layout, readings: [{ layout, band, where: one.where, text: one.text, hover, colour: one.colour, fill: one.fill, fg: roles[0], bg: roles[1], size: one.size, weight: one.weight }], unread: [] };
  };
  for (const one of rest) {
    const made = toReading(one, false);
    readings.push(...made.readings);
    unread.push(...made.unread);
  }
  for (let at = 0; at < found.links; at++) {
    // The link is brought to the middle of the window first, where nothing is drawn over it, and at once: the page
    // scrolls smoothly, and at the edge of the window the sticky header can be over a link (issue #152, on CI).
    const spot = await page.evaluate(({ root, at }) => {
      const el = document.querySelectorAll(`#${root} a`)[at]!;
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      const box = el.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width, height: box.height };
    }, { root: id, at });
    if (!spot.width || !spot.height) {
      unread.push(`${layout}, its link ${at + 1}: it has no box on the page, so the pointer cannot be brought over it.`);
      continue;
    }
    await page.mouse.move(spot.x, spot.y);
    const one = await page.evaluate(({ root, at, x, y }) => {
      const named = (node: Element | null): string =>
        node ? node.tagName.toLowerCase() + (typeof node.className === 'string' && node.className ? `.${node.className.trim().split(/\s+/).join('.')}` : '') : 'nothing';
      const el = document.querySelectorAll(`#${root} a`)[at]!;
      const over = document.elementFromPoint(x, y);
      const style = getComputedStyle(el);
      return {
        reached: el.matches(':hover'),
        colour: style.color,
        where: named(el),
        text: (el.textContent ?? '').trim().slice(0, 40),
        covered: over === el || (over !== null && el.contains(over)) ? undefined : named(over),
      };
    }, { root: id, at, x: spot.x, y: spot.y });
    const atRest = rest.find((other) => other.where === one.where && other.text === one.text);
    const match = /^rgb\(([^)]+)\)$/.exec(one.colour.trim());
    const colour = match ? '#' + match[1]!.split(/[\s,]+/).map((v) => Number(v).toString(16).padStart(2, '0')).join('') : undefined;
    if (!one.reached) unread.push(`${layout} ("${one.text}" in ${one.where}) under hover: the pointer is not over it${one.covered ? `; ${one.covered} is drawn over its middle` : ''}.`);
    else if (!atRest || !colour) unread.push(`${layout} ("${one.text}" in ${one.where}) under hover: ${atRest ? `it cannot read the colour "${one.colour}"` : 'it was not read at rest'}.`);
    else {
      const made = toReading({ where: one.where, text: one.text, colour, fill: atRest.fill, size: atRest.size, weight: atRest.weight }, true);
      readings.push(...made.readings);
      unread.push(...made.unread);
    }
  }
  return { layout, readings, unread };
}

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
async function open(width: number): Promise<Page> {
  if (!browser) {
    throw new Error(`Not run: Chromium could not be started, so this check was not run. Install it with "npx playwright install chromium". ${notStarted ?? ''}`.trim());
  }
  return browser.newPage({ viewport: { width, height: 900 } });
}

/**
 * Every page read under the themes given: each layout on the page band and on the dark band, for every preset, at
 * every width. `sheets` stands in for the stylesheets of the two layouts.
 */
async function readAll(page: Page, sheets: Sheets, themes: Theme[]): Promise<Read[]> {
  const out: Read[] = [];
  for (const theme of themes) {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const preset of PRESETS) {
        const names = namesIn(lower(resolveColourSet({ preset }, theme.base).roles));
        await page.setContent(pageOf(theme, preset, REFERENCE, sheets));
        // On the page of the issue the contact section keeps the dark band, and the footer is given the page band.
        out.push(await read(page, 'footer-1', 'footer', names), await read(page, 'contact-1', 'contact', names));
        await page.setContent(pageOf(theme, preset, SECOND, sheets));
        // Under a dark contact section the second one is given the page band. The rhythm reads the band each section
        // asks for, so the footer under those two is given the page band as well; it is read on the dark band on a page of its own.
        out.push(await read(page, 'contact-1', 'booking', names));
        await page.setContent(pageOf(theme, preset, DARK_FOOTER, sheets));
        out.push(await read(page, 'footer-1', 'footer', names));
      }
    }
  }
  return out;
}

// ---------- What the readings say ----------

/** The least a text needs: 4.5:1, or 3:1 for large text, 24px or 18.66px in bold (WCAG 2.2, 1.4.3). */
const minimum = (one: Reading): number => (one.size >= 24 || (one.size >= 18.66 && one.weight >= 700) ? 3 : 4.5);
/** Whether the verifier holds the pair a reading names to at least what the text needs. A ratio is the same both ways, so a pair is held either way round. */
const held = (one: Reading): boolean => {
  const min = minimum(one);
  return REQUIRED_PAIRS.some((rule) => rule.min >= min && ((rule.fg === one.fg && rule.bg === one.bg) || (rule.fg === one.bg && rule.bg === one.fg)));
};
const said = (one: Reading): string => `under "${one.layout}" on the ${one.band} band, ${one.where} ("${one.text}")${one.hover ? ' under hover' : ''}`;

/** What the readings hold: the problems, how many readings are under their minimum, and the pairs the verifier holds that were read. */
function problemsIn(read: Read[]): { problems: string[]; under: number; pairs: string[] } {
  const problems: string[] = [];
  const pairs = new Set<string>();
  let under = 0;
  for (const { layout, readings, unread } of read) {
    problems.push(...unread);
    if (!readings.length) problems.push(`Nothing was read under "${layout}": a page holds no text in it.`);
    for (const one of readings) {
      const ratio = contrast(one.colour, one.fill);
      if (ratio < minimum(one)) {
        under++;
        problems.push(`${said(one)} is drawn --${one.fg} on --${one.bg} (${one.colour} on ${one.fill}): ${ratio.toFixed(2)}:1, under ${minimum(one)}:1.`);
      } else if (!held(one)) {
        problems.push(`${said(one)} is drawn --${one.fg} on --${one.bg} (${one.colour} on ${one.fill}), which is no pair the verifier holds to ${minimum(one)}:1.`);
      } else pairs.add(`${one.fg} on ${one.bg}`);
    }
  }
  return { problems, under, pairs: [...pairs].sort() };
}

/** How a report names what a page drew: the readings, and the least ratio on each band of each layout. */
function report(all: Reading[]): string {
  const least = (ones: Reading[]): string => (ones.length ? Math.min(...ones.map((one) => contrast(one.colour, one.fill))).toFixed(2) : 'none');
  return `${all.length} readings, ${all.filter((one) => one.hover).length} under hover, the least ${least(all)}:1. `
    + (['footer-1', 'contact-1'] as const).map((layout) => `${layout}: page ${least(all.filter((one) => one.layout === layout && one.band === 'page'))}:1, dark ${least(all.filter((one) => one.layout === layout && one.band === 'dark'))}:1`).join('; ');
}

// ---------- The stylesheets as they were before the fix ----------

/** The dark band as a stylesheet writes it: the class on its own, or on the root of the layout beside the class of the layout. */
const DARK = /\.ui-band-dark(?![\w-])/;

/** A selector with the dark band taken out: a compound that was the band alone is left out, and the band is taken out of one it shares with the class of the layout. */
const withoutTheBand = (selector: string): string =>
  selector.trim().split(/\s+/).map((compound) => compound.replace(DARK, '')).filter((compound) => compound !== '').join(' ');

/**
 * A scratch copy of a stylesheet with the dark band taken off every rule written under it, so that the colours of the
 * dark band are drawn on every band: the fault of issue #152. It stops when no rule is written under the dark band,
 * so a fault that was not planted is never passed off as one.
 */
function beforeTheFix(css: string, file: string): string {
  const root = postcss.parse(css);
  let planted = 0;
  root.walkRules((rule) => {
    const under = rule.selectors.filter((selector) => DARK.test(selector));
    if (!under.length) return;
    planted += under.length;
    const rest = rule.selectors.filter((selector) => !DARK.test(selector));
    if (rest.length) rule.selectors = rest;
    else rule.remove();
    // The copy goes to the end of the stylesheet, where it wins over the rule it came from, as it did before the fix.
    root.append(rule.clone({ selector: under.map(withoutTheBand).join(', ') }));
  });
  if (!planted) throw new Error(`Nothing was planted in ${file}: no rule of it is written under the dark band.`);
  return root.toString();
}

const BEFORE: Sheets = {
  'footer-1': beforeTheFix(layoutCss('footer', 1), FILES['footer-1']),
  'contact-1': beforeTheFix(layoutCss('contact', 1), FILES['contact-1']),
};

describe('footer-1 and contact-1 draw on the band the rhythm gives them', () => {
  for (const theme of THEMES_READ) {
    it(`under "${theme.id}", every text measures at its minimum in Chromium on the page band and on the dark band, for all ten presets at 390px and 1280px, and every link under hover`, async () => {
      const page = await open(WIDTHS[0]!);
      try {
        const read = await readAll(page, {}, [theme]);
        const { problems, under, pairs } = problemsIn(read);
        const all = read.flatMap((one) => one.readings);
        console.log(`Chromium ${page.context().browser()?.version() ?? 'of an unknown version'}, under "${theme.id}": ${report(all)} ${under} under the minimum.`);
        console.log(`  Pairs read under "${theme.id}": ${pairs.join(', ')}.`);
        expect(problems).toEqual([]);
        // Both pages were drawn as the issue describes: each layout was read on the page band and on the dark band.
        for (const layout of ['footer-1', 'contact-1'] as const) {
          expect([...new Set(all.filter((one) => one.layout === layout).map((one) => one.band))].sort()).toEqual(['dark', 'page']);
        }
      } finally {
        await page.close();
      }
    });
  }

  it('reads the texts and the links of the two layouts, so that nothing passes by reading nothing', async () => {
    const page = await open(WIDTHS[1]!);
    try {
      const theme = THEMES_READ.find((one) => one.id === 'sunlit') ?? THEMES_READ[0]!;
      const names = namesIn(lower(resolveColourSet({ preset: 'teal-sun' }, theme.base).roles));
      await page.setContent(pageOf(theme, 'teal-sun', REFERENCE));
      const footer = await read(page, 'footer-1', 'footer', names);
      const contact = await read(page, 'contact-1', 'contact', names);
      const texts = (read: Read, hover = false): number => read.readings.filter((one) => one.hover === hover).length;
      console.log(`At 1280px under "${theme.id}", footer-1 holds ${texts(footer)} texts and ${texts(footer, true)} links, and contact-1 holds ${texts(contact)} texts and ${texts(contact, true)} links.`);
      expect([footer.unread, contact.unread]).toEqual([[], []]);
      // The business name, the tagline, a link, the phone, the email, an hour, the copyright line: and their links under hover.
      expect(texts(footer)).toBeGreaterThanOrEqual(7);
      expect(texts(footer, true)).toBeGreaterThanOrEqual(3);
      // The heading, its sentence, two steps with their numbers, the details, and the labels and the button of the form.
      expect(texts(contact)).toBeGreaterThanOrEqual(12);
      expect(texts(contact, true)).toBeGreaterThanOrEqual(1);
      for (const one of [...footer.readings, ...contact.readings]) expect(one.band, said(one)).toBe(one.layout === 'footer-1' ? 'page' : 'dark');
    } finally {
      await page.close();
    }
  });

  it('on the dark band draws what it drew before the change: the same colour on the same fill for every text and every link under hover', async () => {
    const page = await open(WIDTHS[1]!);
    try {
      const theme = THEMES_READ.find((one) => one.id === 'sunlit') ?? THEMES_READ[0]!;
      const drawn = async (sheets: Sheets, preset: string): Promise<string[]> => {
        const names = namesIn(lower(resolveColourSet({ preset }, theme.base).roles));
        await page.setContent(pageOf(theme, preset, REFERENCE, sheets));
        // The contact section is dark on the first page, and the footer on the third.
        const contact = (await read(page, 'contact-1', 'contact', names)).readings;
        await page.setContent(pageOf(theme, preset, DARK_FOOTER, sheets));
        const footer = (await read(page, 'footer-1', 'footer', names)).readings;
        return [...contact, ...footer].filter((one) => one.band === 'dark').map((one) => `${said(one)}: ${one.colour} on ${one.fill}`);
      };
      const now = [...(await drawn({}, 'teal-sun')), ...(await drawn({}, PRESETS.at(-1)!))];
      const then = [...(await drawn(BEFORE, 'teal-sun')), ...(await drawn(BEFORE, PRESETS.at(-1)!))];
      console.log(`On the dark band, ${now.length} readings, and ${then.length} from the stylesheets as they were before the change.`);
      expect(now.length).toBeGreaterThan(20);
      // The seven links of the footer and the link of the contact section, each under hover.
      expect(now.filter((one) => one.includes('under hover')).length).toBeGreaterThanOrEqual(8);
      expect(then).toEqual(now);
    } finally {
      await page.close();
    }
  });

  it('draws only pairs the verifier holds, and each holds for every preset, for the common brand colours and for 10,000 random brand colours, on a light base and on a dark base', async () => {
    const page = await open(WIDTHS[0]!);
    let pairs: string[] = [];
    try {
      ({ pairs } = problemsIn(await readAll(page, {}, [THEMES_READ[0]!])));
    } finally {
      await page.close();
    }
    // What the two layouts draw, by its roles. A pair is held either way round, and is measured as it was read: its text on its fill.
    const read = REQUIRED_PAIRS.flatMap((rule) => {
      const asRead = pairs.find((pair) => {
        const [fg, bg] = pair.split(' on ') as [string, string];
        return (rule.fg === fg && rule.bg === bg) || (rule.fg === bg && rule.bg === fg);
      });
      return asRead ? [{ ...rule, asRead, fg: asRead.slice(0, asRead.indexOf(' on ')), bg: asRead.slice(asRead.indexOf(' on ') + 4) }] : [];
    });
    console.log(`Pairs read: ${read.map((one) => `${one.fg} on ${one.bg} (${one.min})`).join(', ')}.`);
    expect(read.length).toBeGreaterThanOrEqual(8);
    const sets: [string, Record<string, string>][] = [];
    for (const base of ['light', 'dark'] as const) {
      for (const preset of COLOUR_PRESETS) sets.push([`${base} ${preset.id}`, lower(resolveColourSet({ preset: preset.id }, base).roles)]);
      for (const brand of ['#2ec4b6', '#f49a7a', '#111827', '#facc15', '#ffffff', '#000000', '#ff00ff', '#65a30d']) sets.push([`${base} ${brand}`, lower(deriveColourSet({ brand, base }).roles)]);
    }
    // The fixed-seed generator of derive.test.ts, so every run measures the same 10,000 colours.
    let seed = 20261124;
    const random = (): number => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let at = 0; at < 10_000; at++) {
      const brand = fromLch({ L: 0.3 + random() * 0.6, C: random() * 0.3, H: random() * 360 });
      for (const base of ['light', 'dark'] as const) sets.push([`${base} ${brand}`, lower(deriveColourSet({ brand, base }).roles)]);
    }
    const failing: string[] = [];
    let least = Infinity;
    for (const [name, roles] of sets) {
      for (const rule of read) {
        const ratio = contrast(roles[rule.fg]!, roles[rule.bg]!);
        least = Math.min(least, ratio);
        if (ratio < rule.min) failing.push(`${rule.asRead}, ${name}: ${ratio.toFixed(2)}:1, under ${rule.min}:1`);
      }
    }
    console.log(`${sets.length} colour sets hold ${read.length} pairs, the least ${least.toFixed(2)}:1.`);
    expect(failing).toEqual([]);
  });

  for (const theme of THEMES_READ) {
    it(`under "${theme.id}", reports the stylesheets as they were before the fix: the colours of the dark band on the page band`, async () => {
      const page = await open(WIDTHS[0]!);
      try {
        const read = await readAll(page, BEFORE, [theme]);
        const { problems, under } = problemsIn(read);
        const all = read.flatMap((one) => one.readings);
        const ofTheDarkBand = all.filter((one) => one.band === 'page' && OF_THE_DARK_BAND.includes(one.fg));
        const underOnThePage = ofTheDarkBand.filter((one) => contrast(one.colour, one.fill) < minimum(one));
        // On a light base the colours of the dark band are light on light, and under the minimum. On a dark base some
        // can still be read, but none of them is a pair the verifier holds on a page band. Every one is reported, and
        // each of the three by name.
        const light = theme.base === 'light';
        console.log(`Before the fix, under "${theme.id}": ${report(all)} ${under} readings under the minimum; on the page band ${underOnThePage.length} of ${ofTheDarkBand.length} readings in a colour of the dark band.`);
        expect(ofTheDarkBand.length).toBeGreaterThan(10);
        expect([...new Set(ofTheDarkBand.map((one) => one.fg))].sort()).toEqual([...OF_THE_DARK_BAND].sort());
        expect(ofTheDarkBand.filter((one) => !problems.some((problem) => problem.startsWith(said(one)))).map(said)).toEqual([]);
        for (const role of OF_THE_DARK_BAND) {
          expect(problems.filter((one) => one.includes('on the page band') && one.includes(`--${role} on --bg`)).length).toBeGreaterThan(0);
        }
        // The dark band was always right: nothing on it is reported.
        expect(all.filter((one) => one.band === 'dark').map(said).filter((at) => problems.some((one) => one.startsWith(at)))).toEqual([]);
        // The fault as the issue measured it, with the colour set of the theme.
        const roles = lower(resolveColourSet({ preset: theme.preset }, theme.base).roles);
        const ratio = (role: string): number => contrast(roles[role]!, roles.bg!);
        console.log(`  Under "${theme.id}" with "${theme.preset}": --on-dark on --bg ${ratio('on-dark').toFixed(2)}:1, --on-dark-soft on --bg ${ratio('on-dark-soft').toFixed(2)}:1, --action-light on --bg ${ratio('action-light').toFixed(2)}:1.`);
        if (!light) {
          // Some can still be read on a dark base, and the rest is under the minimum. Each is reported either way.
          expect(underOnThePage.length).toBeGreaterThan(0);
          expect(underOnThePage.length).toBeLessThan(ofTheDarkBand.length);
          return;
        }
        // Light on light: every one is under its minimum.
        expect(ofTheDarkBand.filter((one) => !underOnThePage.includes(one)).map(said)).toEqual([]);
        for (const role of OF_THE_DARK_BAND) expect(ratio(role)).toBeLessThan(4.5);
      } finally {
        await page.close();
      }
    });
  }

  it('stops when no fault was planted, and says a text under its minimum, a pair the verifier does not hold, and a text it cannot read', () => {
    expect(() => beforeTheFix('.s-footer-1-name { color: var(--ink); }', 'a stylesheet written for this check')).toThrow(
      'Nothing was planted in a stylesheet written for this check: no rule of it is written under the dark band.',
    );
    // The band is taken out wherever it is written: on its own, and on the root beside the class of the layout.
    expect(withoutTheBand('.ui-band-dark .s-footer-1-name')).toBe('.s-footer-1-name');
    expect(withoutTheBand('.s-footer-1.ui-band-dark .ui-nav a:hover')).toBe('.s-footer-1 .ui-nav a:hover');
    const base: Reading = { layout: 'footer-1', band: 'page', where: 'p.s-footer-1-name', text: 'A name', hover: false, colour: '#000000', fill: '#ffffff', fg: 'ink', bg: 'bg', size: 16, weight: 400 };
    const read = (one: Reading, unread: string[] = []): Read[] => [{ layout: one.layout, readings: [one], unread }];
    expect(problemsIn(read(base))).toEqual({ problems: [], under: 0, pairs: ['ink on bg'] });
    // --body on --bg is held to 4.5:1, and this body colour is just under it.
    expect(problemsIn(read({ ...base, fg: 'body', colour: '#777777' }))).toEqual({
      problems: ['under "footer-1" on the page band, p.s-footer-1-name ("A name") is drawn --body on --bg (#777777 on #ffffff): 4.48:1, under 4.5:1.'],
      under: 1,
      pairs: [],
    });
    // The same colour as a role the verifier holds on no page band: it reads well, and is still reported.
    expect(problemsIn(read({ ...base, fg: 'on-highlight' })).problems).toEqual([
      'under "footer-1" on the page band, p.s-footer-1-name ("A name") is drawn --on-highlight on --bg (#000000 on #ffffff), which is no pair the verifier holds to 4.5:1.',
    ]);
    // Large text needs 3:1 only.
    expect(problemsIn(read({ ...base, fg: 'body', colour: '#777777', size: 24 })).problems).toEqual([]);
    expect(problemsIn(read({ ...base, fg: 'body', colour: '#777777', size: 24 }, ['a link the pointer never reached'])).problems).toEqual([
      'a link the pointer never reached',
    ]);
    expect(problemsIn([{ layout: 'footer-1', readings: [], unread: ['a link the pointer never reached'] }]).problems).toEqual([
      'a link the pointer never reached',
      'Nothing was read under "footer-1": a page holds no text in it.',
    ]);
  });

  it('keeps the stylesheets on disk the same text as the reference layouts the tests of the plan copy, and the stylesheet check accepts both', () => {
    for (const [layout, file] of Object.entries(FILES)) {
      const [type, n] = layout.split('-') as [SectionType, string];
      expect(readFile(file).replace(/\r\n/g, '\n'), layout).toBe((REFERENCE_LAYOUTS[file] ?? '').replace(/\r\n/g, '\n'));
      expect(lintLayoutCss(layoutCss(type, Number(n)), type, Number(n)), layout).toEqual([]);
    }
  });
});

// For a person to look at, as vision.md asks: the page of the issue before and after the change. Not run unless asked.
(existsSync(join(ROOT, SHOTS)) ? it : it.skip)('keeps pictures of the page before and after the change, beside the file that asks for them', async () => {
  const theme = THEMES_READ.find((one) => one.id === 'sunlit') ?? THEMES_READ[0]!;
  const page = await open(WIDTHS[0]!);
  try {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      for (const [name, sheets] of [['before', BEFORE], ['after', {}]] as const) {
        await page.setContent(pageOf(theme, 'teal-sun', REFERENCE, sheets));
        const clip = await page.evaluate(() => {
          const contact = document.getElementById('contact')!.getBoundingClientRect();
          const footer = document.getElementById('footer')!.getBoundingClientRect();
          return { x: 0, y: Math.max(0, contact.top + window.scrollY - 8), width: document.documentElement.clientWidth, height: contact.height + footer.height + 8 };
        });
        mkdirSync(join(ROOT, 'artifacts/issue-152'), { recursive: true });
        const path = join(ROOT, 'artifacts/issue-152', `${name}-${width}.png`);
        await page.screenshot({ path, fullPage: true, clip });
        console.log(`Kept ${path}.`);
      }
    }
  } finally {
    await page.close();
  }
});
