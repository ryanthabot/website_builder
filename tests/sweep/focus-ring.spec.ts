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
 * Issue #294. hero-7 stands on the dark band and ends in a bar it fills with --surface, which holds its two buttons.
 * The rule of D.1 that gives the dark band a ring in --action-light reaches into the bar, as it reached into a card
 * before (issue #96), and nothing in hero-7 gave its ring a colour of its own. The verifier holds --action-light to 4.5:1
 * on the two dark bands only. Measured in a browser before the fix, with Tab presses: the ring of each button was
 * --action-light on the white bar, at 1.49:1 under Sunlit and from 2.15:1 (Corporate) to 2.87:1 (Warm) under the other
 * seven themes with a light base. Under the two themes with a dark base the bar is dark too, and the ring passed, at
 * 5.98:1 under Bold and 3.71:1 under Creative. hero-7's own stylesheet now gives the bar the ring of a page band, --ink,
 * which the verifier holds to 4.5:1 on --surface. Measured after the fix: 12.44:1 under Sunlit, and from 12.44:1 to
 * 15.70:1 over the ten themes, with each theme's own preset.
 *
 * The reading is taken on the gallery's page (K.3), at 1280px: the keyboard focus is moved to each thing in the box
 * that takes it, with Tab presses, and what the browser computes is read: the colour of the ring and the fill of the
 * box it is drawn on. The least WCAG 2.2 asks of a focus indicator is 3:1 (1.4.11 Non-text Contrast, 2.4.13 Focus
 * Appearance), and the kit's baseline asks for a ring on every band. A test is one layout under one theme, and its title
 * names the layout, so it runs in the group of its section type (scripts/sweep-groups.mjs).
 */

/** The least contrast of a focus ring against what it is drawn on. */
const RING_MIN = 3;

/** A layout that fills a box around what takes the focus, so that the ring is drawn on that fill and not on the band of the section. */
interface Box {
  layout: string;
  /** The selector of the box. */
  box: string;
  /** How a title names the box: "block filled with the highlight colour". */
  what: string;
  /** The one word a report names the box by: "block" or "bar". */
  named: string;
  /** The base of the themes under which the fault was measured, where the reading must report the rule put back. */
  faultOn: 'light' | 'dark';
  issue: number;
}

const BOXES: readonly Box[] = [
  { layout: 'cta-1', box: '.s-cta-1-block', what: 'block filled with the highlight colour', named: 'block', faultOn: 'dark', issue: 288 },
  { layout: 'pricing-5', box: '.s-pricing-5-marked', what: 'block filled with the highlight colour', named: 'block', faultOn: 'dark', issue: 288 },
  // The layout that drew its ring right before the fix. The reading passes where the ring is right.
  { layout: 'hero-10', box: '.s-hero-10-block', what: 'block filled with the highlight colour', named: 'block', faultOn: 'dark', issue: 288 },
  // The bar of hero-7: filled with the surface colour inside a section on the dark band.
  { layout: 'hero-7', box: '.s-hero-7-bar', what: 'bar filled with the surface colour', named: 'bar', faultOn: 'light', issue: 294 },
];

/** The rule that puts a layout back as it was before the fix: what the base drew on the box, where nothing of the layout gave its ring a colour. */
const BEFORE_THE_FIX: Record<string, string> = {
  'cta-1': '.s-cta-1-block :focus-visible { outline-color: var(--ink); }',
  'pricing-5': '.s-pricing-5-marked :focus-visible { outline-color: var(--ink); }',
  'hero-7': '.s-hero-7-bar :focus-visible { outline-color: var(--action-light); }',
};

/** What the browser computes for one thing in a box that takes the focus. */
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
  /** The fill of the box the ring is drawn on. */
  fill: string;
}

/** Runs in the page: how many things in the box take the focus. A function given to the page is sent alone, so each one asks for them itself. */
const COUNT = (box: string): number => document.querySelector(box)!.querySelectorAll('a[href], button').length;

/** Runs in the page: whether the thing number `index` of the box has the focus. */
const HAS_THE_FOCUS = ({ box, index }: { box: string; index: number }): boolean =>
  document.querySelector(box)!.querySelectorAll('a[href], button')[index] === document.activeElement;

/** Runs in the page: what is computed for the thing number `index` of the box, which has the focus. */
const RING = ({ box, index }: { box: string; index: number }): Read => {
  const root = document.querySelector(box)!;
  const thing = root.querySelectorAll<HTMLElement>('a[href], button')[index]!;
  const style = getComputedStyle(thing);
  return {
    name: `${thing.tagName.toLowerCase()} "${thing.textContent!.trim()}"`,
    focused: document.activeElement === thing,
    line: style.outlineStyle,
    width: parseFloat(style.outlineWidth),
    offset: parseFloat(style.outlineOffset),
    ring: style.outlineColor,
    fill: getComputedStyle(root).backgroundColor,
  };
};

/** Each thing in the box that takes the focus, with the focus on it: Tab is pressed until the thing has it, then what is computed is read. */
async function readRings(page: Page, box: string): Promise<Read[]> {
  const count = await page.evaluate(COUNT, box);
  const out: Read[] = [];
  for (let index = 0; index < count; index++) {
    let reached = false;
    for (let at = 0; at < 40 && !reached; at++) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(HAS_THE_FOCUS, { box, index });
    }
    if (!reached) throw new Error(`Tab never reached the thing number ${index} of ${box}.`);
    out.push(await page.evaluate(RING, { box, index }));
  }
  return out;
}

/** A colour the browser computes, as "#rrggbb". It stops on anything else, so a colour it cannot read is never passed. */
function hexOf(colour: string): string {
  const found = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(colour);
  if (!found) throw new Error(`This reading cannot read the colour "${colour}".`);
  return `#${[found[1]!, found[2]!, found[3]!].map((one) => Number(one).toString(16).padStart(2, '0')).join('')}`;
}

/** Where a ring is not drawn, is drawn on the thing itself, or is under 3:1 against the box. Empty when all is well. Each fault is said with its numbers. */
function faults({ layout, box, named }: Box, theme: string, read: readonly Read[]): string[] {
  const out: string[] = [];
  for (const one of read) {
    const where = `${layout} under ${theme}: the ring of ${one.name} in the ${named} ${box}`;
    if (!one.focused) out.push(`${where} was read without the focus.`);
    else if (one.line === 'none' || one.line === 'hidden' || !(one.width >= 2)) out.push(`${where} is not drawn: outline ${one.line} ${one.width}px.`);
    else if (one.offset < 0) out.push(`${where} is drawn on the thing itself: outline-offset ${one.offset}px, and this reading holds the ${named}.`);
    else {
      const ratio = contrast(hexOf(one.ring), hexOf(one.fill));
      if (ratio < RING_MIN) out.push(`${where} is ${one.ring} on the ${named}'s ${one.fill}: ${ratio.toFixed(2)}:1, under ${RING_MIN}:1.`);
    }
  }
  return out;
}

for (const one of BOXES) {
  for (const theme of THEMES) {
    test(`${one.layout} at 1280px under ${theme.id}: the focus ring on the ${one.what} keeps 3:1 (issue #${one.issue})`, async ({ page }) => {
      await serveGallery(page);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`http://site.test/${one.layout}/${theme.id}/default.html`);
      const read = await readRings(page, one.box);
      // Something was read: the box holds at least one thing that takes the focus.
      expect(read.length, `${one.layout}: nothing in ${one.box} takes the focus, so no ring was read.`).toBeGreaterThan(0);
      // What was read is said, so that a report can quote it.
      for (const ring of read) console.log(`${one.layout} under ${theme.id}: the ring of ${ring.name} is ${ring.ring}, ${ring.line} ${ring.width}px at ${ring.offset}px, on the ${one.named}'s ${ring.fill}.`);
      expect(faults(one, theme.id, read)).toEqual([]);
    });
  }
}

// What proves that the reading can fail, as vision.md asks of every check: each layout put back as it was before the
// fix, by a rule added to the gallery's page, under the themes with the base on which the fault was measured. The fault
// is planted in the page alone.
for (const one of BOXES) {
  const rule = BEFORE_THE_FIX[one.layout];
  if (!rule) continue;
  for (const theme of THEMES.filter((theme) => theme.base === one.faultOn)) {
    test(`${one.layout} at 1280px under ${theme.id}: the reading reports the ring the base draws on the ${one.named}, under 3:1 (issue #${one.issue}, the known-bad example)`, async ({ page }) => {
      await serveGallery(page, (html) => html.replace('</head>', `<style>${rule}</style></head>`));
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`http://site.test/${one.layout}/${theme.id}/default.html`);
      const read = await readRings(page, one.box);
      expect(read.length).toBeGreaterThan(0);
      // Every thing in the box has the ring of the base on the box, and each is reported with its ratio.
      const found = faults(one, theme.id, read);
      expect(found, `${one.layout} under ${theme.id}: the ring the base draws was not reported.`).toHaveLength(read.length);
      for (const line of found) expect(line).toMatch(/: \d+\.\d\d:1, under 3:1\.$/);
    });
  }
}
