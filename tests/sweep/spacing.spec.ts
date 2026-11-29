import { expect, test, type Page } from '@playwright/test';
import { library } from '../helpers/vite';

type Blank = typeof import('../../src/builder/blank');
type Marks = typeof import('../../src/builder/marks');
type Context = typeof import('../../src/shared/preview/context');
type Updates = typeof import('../../src/shared/preview/updates');
type Themes = typeof import('../../src/site/themes');
type Serve = typeof import('../helpers/serve');
type Spacing = typeof import('./spacing');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { blankDesign, ruleExamples } = await library<Blank>('/src/builder/blank.ts');
const { builderMarks } = await library<Marks>('/src/builder/marks.ts');
const { previewDocument } = await library<Context>('/src/shared/preview/context.ts');
const { asWithScript } = await library<Updates>('/src/shared/preview/updates.ts');
const { THEMES } = await library<Themes>('/src/site/themes/index.ts');
const { serveProject } = await library<Serve>('/tests/helpers/serve.ts');
const { spacingReadings, spacingFaults, SPACING_LIMITS, cardRoom, cardRoomFault } = await library<Spacing>('/tests/sweep/spacing.ts');

/**
 * The spacing of the reference page (issue #235, decision D and F). The page is the one a visitor sees first: the blank
 * design, as the builder's own frame draws it, with the marks of what is empty. Its gaps are read from the boxes at
 * 1280px and at 390px under the default theme, and held to three numbers; and the room over the first label of its form
 * card is read under every theme. Each reading is given a page known to be reported.
 *
 * A test's title names no layout ("hero-1"), so each belongs to the group `rest` of the sweep (scripts/sweep-groups.mjs).
 */

const WIDTHS = [1280, 390] as const;
const SITE = 'http://site.test/index.html';

/** The reference page of a blank design in a theme, as the builder's frame writes it before its script would run. */
function pageOf(theme: string = 'sunlit'): string {
  const blank = blankDesign();
  const chosen = THEMES.find((one) => one.id === theme)!;
  const design = { ...blank, theme, colours: { preset: chosen.colours.preset } as const };
  const content = ruleExamples(design);
  return previewDocument({ design, content, examples: content, marks: builderMarks(design) });
}

/** The page as the builder shows it: what the client site's script does at its start is done for it, and its fonts are there. */
async function settled(page: Page): Promise<void> {
  await page.evaluate(`(${asWithScript.toString()})(document)`);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

test('the reference page of a blank design, as the builder shows it: at most 48px under the header at 1280px and 24px at 390px, no empty area taller than 160px, and at most 48px of blank under a heading', async ({ page }) => {
  await serveProject(page, [{ path: 'public/index.html', data: pageOf() }]);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(SITE);
    await settled(page);
    const reading = await page.evaluate(spacingReadings);
    expect(reading.width, `${width}px: the window the page was read in`).toBe(width);
    expect(spacingFaults(reading, SPACING_LIMITS[width])).toEqual([]);
  }
});

test('the form card of the reference page has room over its first label under every theme, at 1280px and at 390px', async ({ page }) => {
  const wrong: string[] = [];
  for (const theme of THEMES) {
    // A page of its own for each theme, served in the place of the one before.
    await serveProject(page, [{ path: 'public/index.html', data: pageOf(theme.id) }]);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(SITE);
      await settled(page);
      wrong.push(...cardRoomFault(await page.evaluate(cardRoom), width).map((one) => `${theme.id}: ${one}`));
    }
  }
  expect(wrong).toEqual([]);
});

// The readings can fail. Each is given a page known to be reported, by the same reading.

test('the reading of the header reports a page whose first section stands far under the header, at both widths', async ({ page }) => {
  await serveProject(page, [{ path: 'public/index.html', data: pageOf() }], (html) => html.replace('</head>', '<style>main > section:first-of-type { padding-block-start: 9rem !important; }</style></head>'));
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(SITE);
    await settled(page);
    const faults = spacingFaults(await page.evaluate(spacingReadings), SPACING_LIMITS[width]);
    expect(faults.filter((one) => one.includes('between the header')), `${width}px`).toHaveLength(1);
  }
});

test('the reading of the empty area reports a hole of 400px inside a section at 1280px, and reads no empty area at 390px', async ({ page }) => {
  // A hole in the column of text of the contact section, between its heading and its steps.
  await serveProject(page, [{ path: 'public/index.html', data: pageOf() }], (html) => html.replace('<ol class="s-contact-1-steps">', '<div class="s-known-bad" style="height:400px"></div><ol class="s-contact-1-steps">'));
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(SITE);
    await settled(page);
    const faults = spacingFaults(await page.evaluate(spacingReadings), SPACING_LIMITS[width]);
    const holes = faults.filter((one) => one.includes('emptiest area'));
    if (width === 1280) expect(holes, '1280px').toEqual([expect.stringMatching(/^at 1280px, the emptiest area inside a section is [45]\d\dpx tall in "#contact", and at most 160px may be\.$/)]);
    else expect(holes, '390px').toEqual([]);
  }
});

test('the reading of the heading reports 120px of blank under a heading, at both widths', async ({ page }) => {
  await serveProject(page, [{ path: 'public/index.html', data: pageOf() }], (html) => html.replace('<div class="s-faq-1-list">', '<div class="s-known-bad" style="height:120px"></div><div class="s-faq-1-list">'));
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(SITE);
    await settled(page);
    const faults = spacingFaults(await page.evaluate(spacingReadings), SPACING_LIMITS[width]);
    expect(faults.filter((one) => one.includes('under a heading')), `${width}px`).toEqual([expect.stringMatching(new RegExp(`^at ${width}px, 1[2-9]\\dpx of blank stand under a heading in "#faq", and at most 48 may\\.$`))]);
  }
});

test('the reading of the form card reports a card whose first label is cut by its top edge, at both widths', async ({ page }) => {
  await serveProject(page, [{ path: 'public/index.html', data: pageOf() }], (html) => html.replace('</head>', '<style>.ui-form-card { padding-block-start: 0 !important; }</style></head>'));
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(SITE);
    await settled(page);
    expect(cardRoomFault(await page.evaluate(cardRoom), width), `${width}px`).toEqual([expect.stringMatching(new RegExp(`^at ${width}px, the form card has \\d+px of room over its first label, which needs \\d+px: the label is cut by the card's top edge\\.$`))]);
  }
});
