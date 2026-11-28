import { expect, test, type Page } from '@playwright/test';
import { bringSection, designer, fillRequiredFacts, openBuilder } from '../helpers/builder';
import { library } from '../helpers/vite';
import { stubTurnstile } from '../helpers/turnstile';

// The double needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which
// TypeScript erases.
const { installApiMock, seedDesign } = await library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

/**
 * The builder's own look (issue #234), for what a browser can read: the bar with the four steps, the controls of the
 * toolbar, the canvas, the one bar of a phone, the anchors of the wording step, and the start screen. The pictures are
 * in artifacts/234/ (artifacts/234/shots.mjs); this holds what they show.
 *
 * From Task 3.9 on (PR #248) the home page is the owner's page around the designer (plan.md O.6), so the tool is read on
 * two pages, and no reading is dropped:
 * - on a private link, where the home page's content is hidden and the tool is the page, as it was written to be: its
 *   wordmark is shown, its canvas fills the window and the page does not scroll. (Its bar is found by its class there
 *   too, as on the home page: the designer stands inside the page's <main> on every page of this site, so its bar is no
 *   banner anywhere.)
 * - on the home page, where the tool is one part of the page: its bar stands inside the page's <main> and is no banner,
 *   the step's heading is an h2 under the page's own h1, its wordmark is not shown, and its start screen is a card whose
 *   own title is not shown.
 */

/** The name of the current step is the heading of the step: an h1 where the tool is the page, an h2 on the home page. */
const stepHeading = (page: Page) => page.locator('[aria-current="step"] :is(h1, h2)');
const steps = (page: Page) => page.getByRole('navigation', { name: 'Steps' });
const bars = (page: Page) => page.locator('.b-preview [data-section-id]');
const sideways = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * Opens the tool where it is the page: a private link whose design the double holds (J.1). "Change the design" opens the
 * builder's steps on the design step.
 */
async function openToolPage(page: Page): Promise<void> {
  await installApiMock(page);
  await page.goto(`/d/${seedDesign({ version: 1 })}`);
  await page.getByRole('button', { name: 'Change the design' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Design' })).toBeVisible();
}

test('the bar shows the four steps, marks the current one, and an earlier step goes back', async ({ page }) => {
  await openBuilder(page);
  // The four steps are in the markup on every project; on a phone only the current one is shown.
  await expect(steps(page).locator('li')).toContainText(['Design', 'Your wording', 'Your photos', 'Review and send']);
  // The current step is marked, and its name is the heading of the page.
  await expect(page.locator('[aria-current="step"]')).toContainText('Design');
  await expect(stepHeading(page)).toHaveText('Design');
  // The name of the current step is the heading of the page, at the size of the other steps in the line.
  expect(await stepHeading(page).evaluate((el) => getComputedStyle(el).fontSize)).toBe('14px');
  // A later step is shown and is not a control.
  await expect(steps(page).locator('li').nth(1).getByRole('button')).toHaveCount(0);
  await expect(steps(page).getByRole('button', { name: 'Back to design' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await expect(stepHeading(page)).toHaveText('Your wording');
  await page.getByRole('button', { name: 'Back to design' }).click();
  await expect(stepHeading(page)).toHaveText('Design');
});

test('"Next" lies outside the preview, the canvas fills the window, and the frame is as wide as the canvas at 1280px', async ({ page }, testInfo) => {
  // Where the tool is the page. On the home page the tool is one part of the page, read by the next test. The bar is
  // found by its class there too: the designer stands inside the page's <main> on every page of this site (O.6), so its
  // bar is no banner anywhere, and the tool's own main is not the page's only one.
  await openToolPage(page);
  const barOfTool = designer(page).locator('.b-bar');
  await expect(barOfTool.getByRole('button', { name: 'Next: your wording' })).toBeVisible();
  await expect(designer(page).locator('.b-main').getByRole('button', { name: 'Next: your wording' })).toHaveCount(0);
  const bar = (await barOfTool.boundingBox())!;
  const canvas = (await page.locator('.b-canvas').boundingBox())!;
  expect(canvas.y).toBeGreaterThanOrEqual(bar.y + bar.height - 1);
  expect(canvas.y + canvas.height).toBeCloseTo(page.viewportSize()!.height, 0);
  // The page itself does not scroll: the site scrolls inside its frame.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight)).toBe(0);
  if (testInfo.project.name !== 'e2e') return;
  const frame = page.locator('iframe[name="preview"]');
  expect((await frame.boundingBox())!.width).toBeGreaterThanOrEqual(1100);
  expect(await frame.evaluate((el) => getComputedStyle(el.parentElement!).boxShadow)).not.toBe('none');
  await page.getByRole('radio', { name: 'Phone' }).check();
  await expect(frame).toHaveCSS('width', '390px');
  await page.getByRole('radio', { name: 'Tablet' }).check();
  await expect(frame).toHaveCSS('width', '768px');
});

test('on the home page the tool is one part of the page: its bar is found by its class inside the designer\'s region, stands over the canvas, is no banner and shows no name', async ({ page }) => {
  await openBuilder(page);
  // The bar is the tool's, found by its class inside the designer's region. On the home page it stands inside the page's
  // <main>, so it is no banner: the page's own header is.
  const bar = designer(page).locator('.b-bar');
  await expect(bar).toHaveCount(1);
  await expect(page.getByRole('banner').getByRole('button', { name: 'Next: your wording' })).toHaveCount(0);
  await expect(bar.getByRole('button', { name: 'Next: your wording' })).toBeVisible();
  // "Next" lies outside the preview: it is in the bar, and not in the tool's main, where the preview is.
  await expect(designer(page).locator('.b-main').getByRole('button', { name: 'Next: your wording' })).toHaveCount(0);
  // The bar does not stick over the page's own header, which carries the name: the bar shows no name a second time.
  expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe('static');
  await expect(bar.locator('.b-brand')).toBeHidden();
  // The canvas stands under the bar.
  const barBox = (await bar.boundingBox())!;
  const canvas = (await page.locator('.b-canvas').boundingBox())!;
  expect(canvas.y).toBeGreaterThanOrEqual(barBox.y + barBox.height - 1);
  // The page is the owner's, and goes on under the tool: it scrolls, where the tool's own page does not. Its one h1 is the page's own, outside the designer.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight)).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(await page.getByRole('heading', { level: 1 }).evaluate((el) => el.closest('[aria-label="The designer"]') === null)).toBe(true);
});

test('every control of the toolbar is a button or a radio with a name, 44px at least, with an edge or a fill', async ({ page }, testInfo) => {
  await openBuilder(page);
  const controls = page.locator('.b-toolbar button, .b-toolbar .b-seg-option');
  await expect(controls).toHaveCount(6);
  const tops: number[] = [];
  for (let at = 0; at < 6; at++) {
    const one = controls.nth(at);
    const box = (await one.boundingBox())!;
    expect(box.height, `control ${at}`).toBeGreaterThanOrEqual(43);
    const drawn = await one.evaluate((el) => {
      const style = getComputedStyle(el);
      const edge = ['Top', 'Right', 'Bottom', 'Left'].reduce((most, side) => Math.max(most, parseFloat((style as unknown as Record<string, string>)[`border${side}Width`] ?? '0')), 0);
      return { edge, fill: style.backgroundColor, button: el.tagName === 'BUTTON', text: el.textContent?.trim() ?? '' };
    });
    expect(drawn.edge > 0 || drawn.fill !== 'rgba(0, 0, 0, 0)', `control ${at} has an edge or a fill`).toBe(true);
    if (drawn.button) expect(drawn.text, `control ${at} has a name`).not.toBe('');
    tops.push(box.y);
  }
  if (testInfo.project.name !== 'e2e') return;
  // At 1280px all six stand in one row.
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
});

test('at 390px the toolbar wraps evenly, one section bar stands over no content and follows the nearest section, and the steps are one short line', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await openBuilder(page);
    // Every row of the toolbar is filled to its right edge: nothing is orphaned or indented.
    const rows = await page.evaluate(() => {
      const toolbar = document.querySelector('.b-toolbar')!;
      const right = toolbar.getBoundingClientRect().right - parseFloat(getComputedStyle(toolbar).paddingRight);
      const byTop = new Map<number, number>();
      for (const item of toolbar.children) {
        const box = item.getBoundingClientRect();
        byTop.set(Math.round(box.top), Math.max(byTop.get(Math.round(box.top)) ?? 0, box.right));
      }
      return { right, ends: [...byTop.values()] };
    });
    expect(rows.ends.length).toBeGreaterThan(1);
    for (const end of rows.ends) expect(Math.abs(end - rows.right)).toBeLessThan(2);
    expect(await sideways(page)).toBe(0);
    // The one bar of a phone: above the frame, never over its content, and the bar of the section nearest the top.
    await expect(bars(page)).toHaveCount(1);
    await expect(bars(page)).toHaveAttribute('data-section-id', 'header');
    const over = await page.evaluate(() => {
      const frame = document.querySelector('iframe[name="preview"]')!.getBoundingClientRect();
      const bar = document.querySelector('.b-preview [data-section-id]')!.getBoundingClientRect();
      return bar.bottom > frame.top && bar.top < frame.bottom;
    });
    expect(over).toBe(false);
    await bringSection(page, 'faq');
    await expect(bars(page)).toHaveAttribute('data-section-id', 'faq');
    await expect(bars(page)).toHaveCount(1);
    // The steps are one short line, with one button that goes back. The bar is found by its class inside the designer's region.
    await page.getByRole('button', { name: 'Next: your wording' }).click();
    await expect(page.locator('[aria-current="step"]')).toContainText('Step 2 of 4:');
    await expect(page.locator('[aria-current="step"] .b-step-of')).toBeVisible();
    await expect(page.locator('.b-back')).toBeVisible();
    await expect(designer(page).locator('.b-bar').getByRole('listitem')).toHaveCount(1);
  } finally {
    await context.close();
  }
});

test('the wording step has a short list of anchors that jump to their forms', async ({ page }) => {
  await openBuilder(page);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  const anchors = page.getByRole('navigation', { name: 'Forms' }).getByRole('link');
  await expect(anchors).toHaveText(['Your business', 'Header', 'Hero', 'FAQ', 'Contact and booking', 'Footer']);
  await anchors.filter({ hasText: /^FAQ$/ }).click();
  await expect(page.getByRole('group', { name: 'FAQ', exact: true })).toBeInViewport();
  expect(new URL(page.url()).hash).toBe('#form-faq');
  expect(await sideways(page)).toBe(0);
});

test('the start screen has a heading of at most 48px, 32px on a phone, whose "one-page" never breaks at its hyphen, and three steps in one row', async ({ page }, testInfo) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await expect(designer(page).getByRole('link', { name: 'Start from scratch' })).toBeVisible();
  // The start screen's own title is the first heading of its block: an h1 where the start screen is the page, an h2 on the
  // home page. It is read where it is shown.
  const title = designer(page).locator('.b-start > :is(h1, h2):first-of-type');
  if (await title.isVisible()) {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Design your one-page website');
    const size = await title.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size).toBeLessThanOrEqual(testInfo.project.name === 'e2e-phone' ? 32 : 48);
    expect(await title.evaluate((el) => getComputedStyle(el).textWrap)).toBe('balance');
    // "one-page" is on one line: the hyphen is never at the end of one.
    expect(await title.locator('.b-nowrap').evaluate((el) => el.getClientRects().length)).toBe(1);
  } else {
    // On the home page the title is not shown (plan.md O.6: the page's own h1 stands right above the card). It is read as
    // hidden, and the page's one h1 is read as the owner's: it stands outside the designer.
    await expect(title).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    expect(await page.getByRole('heading', { level: 1 }).evaluate((el) => el.closest('[aria-label="The designer"]') === null)).toBe(true);
  }
  await expect(designer(page).getByRole('link', { name: 'Start from scratch' })).toBeVisible();
  // The three steps, in one row.
  const tiles = designer(page).locator('.b-start-step');
  await expect(tiles).toHaveCount(3);
  await expect(tiles.first().locator('svg')).toHaveCount(1);
  const tops = await tiles.evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
  expect(await sideways(page)).toBe(0);
});
test('every icon of the tool has its drawing on the design step and on the wording step', async ({ page }, testInfo) => {
  await openBuilder(page);
  // What the page's icons point at and hold nowhere.
  const missing = (): Promise<string[]> =>
    page.evaluate(() =>
      [...document.querySelectorAll<SVGUseElement>('svg use')]
        .map((use) => use.getAttribute('href') ?? '')
        .filter((href) => href !== '' && document.getElementById(href.slice(1)) === null),
    );
  // The two lists that open from the toolbar (the theme, a section to add) show a caret.
  await expect(page.locator('.b-toolbar .b-caret')).toHaveCount(2);
  expect(await missing()).toEqual([]);
  // Where the caret is shown, it is drawn: a `use` that points at nothing draws an empty box.
  if (testInfo.project.name === 'e2e') {
    expect(await page.locator('.b-toolbar .b-caret').first().evaluate((el) => (el as SVGSVGElement).getBBox().width)).toBeGreaterThan(4);
  }
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  expect(await missing()).toEqual([]);
});

/** What is wrong on the step that is showing, when nothing is: nothing overlaps in the bar, the name of the step and every choice of the width are inside the window and whole, and the page does not scroll sideways. Where the wordmark is shown, it is inside the window and whole too, and overlaps no step. */
const faults = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const rect = (el: Element) => el.getBoundingClientRect();
    const over = (a: DOMRect, b: DOMRect): boolean => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
    const out: string[] = [];
    const brand = document.querySelector('.b-brand')!;
    const steps = document.querySelector('.b-steps')!;
    // On the home page the wordmark is not shown (the page's own header carries the name): it is read as hidden by the
    // test, and is not looked for here.
    const brandShown = rect(brand).width > 0;
    if (brandShown && over(rect(brand), rect(steps))) out.push('the wordmark and the step line overlap');
    for (const one of [brand, document.querySelector('[aria-current="step"] :is(h1, h2)')!, ...document.querySelectorAll('.b-seg-option')]) {
      if (one === brand && !brandShown) continue;
      const r = rect(one);
      if (r.width === 0 || r.left < -0.5 || r.right > innerWidth + 0.5) out.push(`outside the window or not shown: ${(one.textContent ?? '').trim()}`);
    }
    const seg = document.querySelector('.b-seg')!;
    if (seg.scrollWidth > seg.clientWidth + 1) out.push('the width of the preview is cut');
    for (const status of document.querySelectorAll<HTMLElement>('.b-sec-status')) {
      if (status.scrollWidth > status.clientWidth + 1) out.push('a section bar shortens what it says');
    }
    if (document.documentElement.scrollWidth - document.documentElement.clientWidth > 0) out.push('the page scrolls sideways');
    return out;
  });

/** Reads that nothing is lost on each of the four steps, on the way through them. */
async function throughTheSteps(page: Page): Promise<void> {
  expect(await faults(page), 'design').toEqual([]);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  expect(await faults(page), 'wording').toEqual([]);
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  expect(await faults(page), 'photos').toEqual([]);
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  expect(await faults(page), 'review').toEqual([]);
}

test('at 320px nothing is lost (WCAG 1.4.10): the wordmark and the step line each have their own row, and the width of the preview is whole, on every step', async ({ browser }) => {
  // Two pages are walked through the four steps, each in its own browser: this takes longer than one.
  test.setTimeout(120_000);
  // Where the tool is the page, the wordmark is shown and has its own row.
  const own = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  try {
    const page = await own.newPage();
    await openToolPage(page);
    await throughTheSteps(page);
    // On the narrowest step line the bar has three rows: the wordmark, the step, the way back and the action.
    const rows = await page.evaluate(() => {
      const top = (selector: string): number => Math.round(document.querySelector(selector)!.getBoundingClientRect().top);
      return [top('.b-brand'), top('.b-steps'), top('.b-bar-actions')];
    });
    expect(rows[0]).toBeLessThan(rows[1]!);
    expect(rows[1]).toBeLessThan(rows[2]!);
  } finally {
    await own.close();
  }
  // On the home page the wordmark is not shown, and it is read as hidden. There the bar has two rows: the step, then the
  // way back and the action.
  const home = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  try {
    const page = await home.newPage();
    await openBuilder(page);
    await expect(designer(page).locator('.b-brand')).toBeHidden();
    await throughTheSteps(page);
    const rows = await page.evaluate(() => {
      const top = (selector: string): number => Math.round(document.querySelector(selector)!.getBoundingClientRect().top);
      return [top('.b-steps'), top('.b-bar-actions')];
    });
    expect(rows[0]).toBeLessThan(rows[1]!);
  } finally {
    await home.close();
  }
});
