import { expect, test, type Page } from '@playwright/test';
import { library } from '../helpers/vite';

type Serve = typeof import('../helpers/serve');
type Themes = typeof import('../../src/site/themes');
type Colour = typeof import('../../src/site/tokens/colour');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { serveGallery } = await library<Serve>('/tests/helpers/serve.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { contrast } = await library<Colour>('/src/site/tokens/colour.ts');

/**
 * Issue #288. cta-1 fills its block with --highlight and holds its buttons, and pricing-5 fills the band of the marked
 * plan with --highlight and holds its primary button. The ring of the keyboard focus is --ink (D.1), and on a dark base
 * --ink is nearly as light as --highlight. Measured in a browser before the fix, with Tab presses: the ring of the
 * primary button was 1.32:1 against the block under Bold and 1.21:1 under Creative, on both layouts, and the ghost link
 * of cta-1 with it. The rule of D.1 that gives the dark band a ring in --action-light reaches neither layout, since both
 * stand on the page band, and neither gave its ring a colour of its own. Under the eight themes with a light base the
 * ring was 6.99:1 to 12.61:1. hero-10, whose block is filled the same way, gives its ring --on-highlight, the one colour
 * the verifier holds on the highlight, from 7.04:1 to 11.74:1 over the ten presets on both bases.
 *
 * The reading is taken on the gallery's page (K.3), at 1280px: the keyboard focus is moved to each thing in the block
 * that takes it, with Tab presses, and what the browser computes is read: the colour of the ring and the fill of the
 * block it is drawn on. The least WCAG 2.2 asks of a focus indicator is 3:1 (1.4.11 Non-text Contrast, 2.4.11 Focus
 * Appearance), and the kit's baseline asks for a ring on every band. A test is one layout under one theme, and its title
 * names the layout, so it runs in the group of its section type (scripts/sweep-groups.mjs).
 */

/** The least contrast of a focus ring against what it is drawn on. */
const RING_MIN = 3;

/** A layout whose block is filled with --highlight and holds what takes the focus: the layout, and its block. */
const BLOCKS = [
  { layout: 'cta-1', block: '.s-cta-1-block' },
  { layout: 'pricing-5', block: '.s-pricing-5-marked' },
  // The layout that drew its ring right before the fix. The reading passes where the ring is right.
  { layout: 'hero-10', block: '.s-hero-10-block' },
];

/** The rule that puts a layout back as it was before the fix, when nothing of the layout gave its ring a colour and the base drew it in --ink on the block. */
const BEFORE_THE_FIX: Record<string, string> = {
  'cta-1': '.s-cta-1-block :focus-visible { outline-color: var(--ink); }',
  'pricing-5': '.s-pricing-5-marked :focus-visible { outline-color: var(--ink); }',
};

/** What the browser computes for one thing in a block that takes the focus. */
interface Read {
  /** How a report names it: `a "Get a quote"`. */
  name: string;
  focused: boolean;
  /** The line of the ring, as CSS names it: "solid", or "none" when no ring is drawn. */
  line: string;
  width: number;
  offset: number;
  /** The ring, as the browser computes it: "rgb(252, 243, 240)". */
  ring: string;
  /** The fill of the block the ring is drawn on. */
  block: string;
}

/** Runs in the page: how many things in the block take the focus. A function given to the page is sent alone, so each one asks for them itself. */
const COUNT = (selector: string): number => document.querySelector(selector)!.querySelectorAll('a[href], button').length;

/** Runs in the page: whether the thing number `index` of the block has the focus. */
const HAS_THE_FOCUS = ({ selector, index }: { selector: string; index: number }): boolean =>
  document.querySelector(selector)!.querySelectorAll('a[href], button')[index] === document.activeElement;

/** Runs in the page: what is computed for the thing number `index` of the block, which has the focus. */
const RING = ({ selector, index }: { selector: string; index: number }): Read => {
  const root = document.querySelector(selector)!;
  const thing = root.querySelectorAll<HTMLElement>('a[href], button')[index]!;
  const style = getComputedStyle(thing);
  return {
    name: `${thing.tagName.toLowerCase()} "${thing.textContent!.trim()}"`,
    focused: document.activeElement === thing,
    line: style.outlineStyle,
    width: parseFloat(style.outlineWidth),
    offset: parseFloat(style.outlineOffset),
    ring: style.outlineColor,
    block: getComputedStyle(root).backgroundColor,
  };
};

/** Each thing in the block that takes the focus, with the focus on it: Tab is pressed until the thing has it, then what is computed is read. */
async function readRings(page: Page, block: string): Promise<Read[]> {
  const count = await page.evaluate(COUNT, block);
  const out: Read[] = [];
  for (let index = 0; index < count; index++) {
    let reached = false;
    for (let at = 0; at < 40 && !reached; at++) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(HAS_THE_FOCUS, { selector: block, index });
    }
    if (!reached) throw new Error(`Tab never reached the thing number ${index} of ${block}.`);
    out.push(await page.evaluate(RING, { selector: block, index }));
  }
  return out;
}

/** A colour the browser computes, as "#rrggbb". It stops on anything else, so a colour it cannot read is never passed. */
function hexOf(colour: string): string {
  const found = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(colour);
  if (!found) throw new Error(`This reading cannot read the colour "${colour}".`);
  return `#${[found[1]!, found[2]!, found[3]!].map((one) => Number(one).toString(16).padStart(2, '0')).join('')}`;
}

/** Where a ring is not drawn, is drawn on the thing itself, or is under 3:1 against the block. Empty when all is well. Each fault is said with its numbers. */
function faults(layout: string, theme: string, block: string, read: readonly Read[]): string[] {
  const out: string[] = [];
  for (const one of read) {
    const where = `${layout} under ${theme}: the ring of ${one.name} in ${block}`;
    if (!one.focused) out.push(`${where} was read without the focus.`);
    else if (one.line === 'none' || one.line === 'hidden' || !(one.width >= 2)) out.push(`${where} is not drawn: outline ${one.line} ${one.width}px.`);
    else if (one.offset < 0) out.push(`${where} is drawn on the thing itself: outline-offset ${one.offset}px, and this reading holds the block.`);
    else {
      const ratio = contrast(hexOf(one.ring), hexOf(one.block));
      if (ratio < RING_MIN) out.push(`${where} is ${one.ring} on the block's ${one.block}: ${ratio.toFixed(2)}:1, under ${RING_MIN}:1.`);
    }
  }
  return out;
}

for (const { layout, block } of BLOCKS) {
  for (const theme of THEMES) {
    test(`${layout} at 1280px under ${theme.id}: the focus ring on the block filled with the highlight colour keeps 3:1 (issue #288)`, async ({ page }) => {
      await serveGallery(page);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`http://site.test/${layout}/${theme.id}/default.html`);
      const read = await readRings(page, block);
      // Something was read: the block holds at least one thing that takes the focus.
      expect(read.length, `${layout}: nothing in ${block} takes the focus, so no ring was read.`).toBeGreaterThan(0);
      // What was read is said, so that a report can quote it.
      for (const one of read) console.log(`${layout} under ${theme.id}: the ring of ${one.name} is ${one.ring}, ${one.line} ${one.width}px at ${one.offset}px, on the block's ${one.block}.`);
      expect(faults(layout, theme.id, block, read)).toEqual([]);
    });
  }
}

// What proves that the reading can fail, as vision.md asks of every check: each layout put back as it was before the
// fix, by a rule added to the gallery's page, under the themes with a dark base. The fault is planted in the page alone.
for (const { layout, block } of BLOCKS) {
  const rule = BEFORE_THE_FIX[layout];
  if (!rule) continue;
  for (const theme of THEMES.filter((one) => one.base === 'dark')) {
    test(`${layout} at 1280px under ${theme.id}: the reading reports the ring the base draws on the block, under 3:1 (issue #288, the known-bad example)`, async ({ page }) => {
      await serveGallery(page, (html) => html.replace('</head>', `<style>${rule}</style></head>`));
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`http://site.test/${layout}/${theme.id}/default.html`);
      const read = await readRings(page, block);
      expect(read.length).toBeGreaterThan(0);
      // Every thing in the block has the ring of the base on the block, and each is reported with its ratio.
      const found = faults(layout, theme.id, block, read);
      expect(found, `${layout} under ${theme.id}: the ring the base draws was not reported.`).toHaveLength(read.length);
      for (const one of found) expect(one).toMatch(/: \d+\.\d\d:1, under 3:1\.$/);
    });
  }
}
