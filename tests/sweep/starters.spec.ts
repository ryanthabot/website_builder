import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

type Starters = typeof import('../../src/site/starters/index');
type Actions = typeof import('../../src/builder/state/actions');
type Project = typeof import('../../src/site/generator/project');
type Input = typeof import('../fixtures/input');
type Serve = typeof import('../helpers/serve');
type Sweep = typeof import('./sweep');
type Audit = typeof import('./audit');

// A test in Playwright gets the library through Vite, never by importing it (K.3).
const { STARTERS } = await library<Starters>('/src/site/starters/index.ts');
const { applyStarter } = await library<Actions>('/src/builder/state/actions.ts');
const { generateProject } = await library<Project>('/src/site/generator/project.ts');
const { projectInput } = await library<Input>('/tests/fixtures/input.ts');
const { serveProject } = await library<Serve>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<Sweep>('/tests/sweep/sweep.ts');
const { audit } = await library<Audit>('/tests/sweep/audit.ts');

type Starter = Starters['STARTERS'][number];
type ProjectFile = import('./sweep').ProjectFile;

/**
 * The sweep of the starting designs (Task 2.4): every one of the twenty, as a whole page that a download would write
 * from its design and its example wording, on the 13 widths, and under the audit at 390px and 1280px. Each is swept in
 * its own theme, and under the default theme too when that is another one: a visitor may switch to it with one control.
 * Its accessibility audit reads each page as a visitor who has asked for less motion gets it, so that a slideshow never
 * cross-fades while it is read (plan.md, Task 2.4; the reason is written where the audit is made, in `foundAt`).
 * A test's title names no layout ("hero-3"), so each belongs to the group `rest` of the sweep (scripts/sweep-groups.mjs).
 */

/** The default theme, Sunlit. */
const DEFAULT_THEME = 'sunlit';
/** The widths the audit reads, as the sweep of the layouts does. */
const AUDITED = [390, 1280];
const SITE = 'http://site.test/index.html';

/** The themes a starting design is swept under: its own, and the default when that is another one. */
const themesOf = (starter: Starter): string[] => (starter.design.theme === DEFAULT_THEME ? [DEFAULT_THEME] : [starter.design.theme!, DEFAULT_THEME]);

/**
 * The site a download writes from a starting design, in the theme given: what the builder holds once the design is
 * chosen. With one fact, which every download has: a design cannot be sent without a business name (B.3), and the
 * title of its page and the wordmark of its header are made from it. The fixture's name stands in for it.
 */
async function siteOf(starter: Starter, theme: string): Promise<ProjectFile[]> {
  const applied = applyStarter(starter);
  const input = projectInput();
  input.design = { ...applied.design, theme };
  input.content = { ...applied.content, site: { ...applied.content.site, businessName: input.content.site.businessName } };
  input.examples = applied.examples;
  return generateProject(input);
}

/**
 * Waits until the page is as a visitor at rest sees it: its fonts are there, every image has been asked for and
 * painted, and nothing that was hidden until it was scrolled to is still coming. Runs in the page.
 */
async function settled(): Promise<void> {
  await document.fonts.ready;
  // A lazy image is asked for as it comes into view, so the page is walked to its end and brought back. At once: the
  // page scrolls smoothly by its own stylesheet, and a reading made while it is still moving reads a moving page.
  const jump = (top: number): void => window.scrollTo({ top, behavior: 'instant' });
  for (let top = 0; top < document.documentElement.scrollHeight; top += 400) {
    jump(top);
    await new Promise((done) => setTimeout(done, 20));
  }
  jump(0);
  await Promise.all([...document.images].map((one) => one.decode().catch(() => undefined)));
  // What reveal was hiding comes with a transition, and a text half-way through it has no colour of its own yet: those
  // are waited for, and nothing else. A slideshow cross-fades for ever, and a drawer's animation never ends.
  const finite = (how: Animation): boolean => how.effect?.getComputedTiming().iterations !== Infinity;
  await Promise.all(
    [...document.querySelectorAll('[data-reveal]')].flatMap((one) => one.getAnimations().filter(finite).map((how) => how.finished.catch(() => undefined))),
  );
}

/** What is wrong with the page at each width, when nothing is: nothing wrong gives an empty list. The page is loaded again at each width. */
async function sidewaysAt(page: import('@playwright/test').Page, widths: number[]): Promise<string[]> {
  const wrong: string[] = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(SITE);
    const read = await page.evaluate(measure);
    if (read.overflow !== 0) wrong.push(`at ${width}px it scrolls sideways by ${read.overflow}px: ${read.offenders.join(', ')}`);
  }
  return wrong;
}

/**
 * What the audit finds on the page at each of the audited widths, when nothing is: nothing found gives an empty list.
 *
 * The page is read as a visitor who has asked for less motion gets it, at rest: a slideshow never starts its
 * cross-fade, and nothing waits to be scrolled to before it shows. The audit reads what is in the window, so at each
 * width the window is made as tall as the page: the whole of the page is audited, where a window of a phone's height
 * would read its first screen alone. Nothing in a site's layouts depends on the height of the window (only a shut menu
 * caps its own), and the bar for phones, which stands at the foot of the window once the main button has left the
 * screen, stays shut while the whole page is in view.
 *
 * Why at rest, and with less motion: mid-fade, the second photo of a slideshow is drawn a third larger than its frame
 * and clipped by it, so its box reaches under the frame, into the band of words beneath. The browser shows those words
 * clear (the frame clips the photo), but axe compares boxes and not what a frame clips, and while the photo is fading
 * it counts that box over them: "overlapped by another element". With less motion the photo is never shown, so the
 * reading is the same on every run.
 */
async function foundAt(page: import('@playwright/test').Page): Promise<string[]> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const found: string[] = [];
  for (const width of AUDITED) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(SITE);
    await page.evaluate(settled);
    // Twice: a page can grow a little once its images have a window to fill.
    for (let round = 0; round < 2; round++) {
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      if (page.viewportSize()?.height === height) break;
      await page.setViewportSize({ width, height });
      await page.evaluate(settled);
    }
    for (const one of (await audit(page)).found) found.push(`at ${width}px: ${one}`);
  }
  return found;
}

for (const starter of STARTERS) {
  const others = themesOf(starter).filter((theme) => theme !== starter.design.theme);

  test(`${starter.id}, ${starter.name}: the whole page does not scroll sideways at ${WIDTHS.length} widths, and under the default theme at 390px and 1280px`, async ({ page }) => {
    await serveProject(page, await siteOf(starter, starter.design.theme));
    expect(await sidewaysAt(page, WIDTHS), `${starter.id} on ${starter.design.theme}`).toEqual([]);
    for (const theme of others) {
      // A page of its own for the other theme, so that one site's answers never stand in for another's.
      const other = await page.context().newPage();
      try {
        await serveProject(other, await siteOf(starter, theme));
        expect(await sidewaysAt(other, AUDITED), `${starter.id} on ${theme}`).toEqual([]);
      } finally {
        await other.close();
      }
    }
  });

  test(`${starter.id}, ${starter.name}: no accessibility violation at 390px and 1280px, on its theme and under the default theme`, async ({ page }) => {
    await serveProject(page, await siteOf(starter, starter.design.theme));
    expect(await foundAt(page), `${starter.id} on ${starter.design.theme}`).toEqual([]);
    for (const theme of others) {
      const other = await page.context().newPage();
      try {
        await serveProject(other, await siteOf(starter, theme));
        expect(await foundAt(other), `${starter.id} on ${theme}`).toEqual([]);
      } finally {
        await other.close();
      }
    }
  });
}

// The readings can fail. Each is given a page known to be reported.

test('the sweep of the starting designs reports a page known to scroll sideways', async ({ page }) => {
  await serveProject(page, await siteOf(STARTERS[0]!, STARTERS[0]!.design.theme), (html) => html.replace('</body>', '<div style="width:3000px">wide</div></body>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  expect((await page.evaluate(measure)).overflow).toBeGreaterThan(0);
  // And the same reading, on the page as the download writes it.
  expect(await sidewaysAt(page, [390]), 'a box 3000px wide is on the page').toEqual([expect.stringMatching(/^at 390px it scrolls sideways by \d+px: div\.?$/)]);
});

test('the audit of the starting designs reports a sentence known to be too pale, and a picture known to have no description', async ({ page }) => {
  const files = await siteOf(STARTERS[0]!, STARTERS[0]!.design.theme);
  await serveProject(page, files, (html) => html.replace('<body>', '<body><p style="margin:0;padding:16px;color:#999999;background:#ffffff">A sentence known to be too pale on its background</p>'));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  await page.evaluate(settled);
  expect((await audit(page)).found).toEqual([expect.stringMatching(/^color-contrast: 1 nodes: /)]);
  await serveProject(page, files, (html) => html.replace('<body>', '<body><img src="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2740%27 height=%2740%27%3E%3Crect width=%2740%27 height=%2740%27/%3E%3C/svg%3E" />'));
  await page.goto(SITE);
  await page.evaluate(settled);
  expect((await audit(page)).found).toEqual([expect.stringMatching(/^image-alt: 1 nodes: /)]);
});
