import { expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { bringSection, designer, fillRequiredFacts, openBuilder } from '../helpers/builder';
import { library } from '../helpers/vite';
import { stubTurnstile } from '../helpers/turnstile';

// The double needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which
// TypeScript erases.
const { installApiMock } = await library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

/**
 * The builder's own look (issue #234), for what a browser can read: the bar with the four steps, the controls of the
 * toolbar, the canvas, the one bar of a phone, the anchors of the wording step, and the start screen. The pictures are
 * in artifacts/234/ (artifacts/234/shots.mjs); this holds what they show.
 *
 * From Task 3.9 on (PR #248) `/` is the owner's home page and the builder is one part of it (plan.md O.6). There is no
 * page left where the tool is the whole page: on a private link its steps stand inside the review page. So every reading
 * is made on the home page, and each is kept as what the plan makes of it there. What the spec read first of the tool as
 * the page, and what is read now:
 * - its bar was the page's banner: it stands inside the page's <main> now, is found by its class inside the designer's
 *   region, and is read as no banner (the page's own header is the one);
 * - its canvas filled the window, and the page did not scroll: the canvas fills the window again, from the tool's bar at
 *   the top of it (the one bar that sticks while a design is open), and the page, which is the owner's and goes on under
 *   the tool, is read as scrolling;
 * - its wordmark was shown, and had its own row on a narrow screen: on the home page it is not shown (the page's header
 *   carries the name), and is read as hidden;
 * - the start screen's title was shown, at most 48px (32px on a phone), balanced, with "one-page" unbroken: on the home
 *   page it is not shown (the page's own h1 stands right above the card), and is read as hidden, with the three steps
 *   in their row.
 */

/** The name of the current step is the heading of the step: an h2 on the home page, under the page's own h1 (an h1 wherever the tool is the page). */
const stepHeading = (page: Page) => page.locator('[aria-current="step"] :is(h1, h2)');
const steps = (page: Page) => page.getByRole('navigation', { name: 'Steps' });
const bars = (page: Page) => page.locator('.b-preview [data-section-id]');
const sideways = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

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
  await openBuilder(page);
  // The bar is the tool's, found by its class inside the designer's region. On the home page it stands inside the page's
  // <main>, so it is no banner: the page's own header is the one banner, and it holds no "Next".
  const bar = designer(page).locator('.b-bar');
  await expect(bar).toHaveCount(1);
  await expect(page.getByRole('banner').getByRole('button', { name: 'Next: your wording' })).toHaveCount(0);
  await expect(bar.getByRole('button', { name: 'Next: your wording' })).toBeVisible();
  // "Next" lies outside the preview: it is in the bar, and not in the tool's own container, where the preview is.
  await expect(designer(page).locator('.b-main').getByRole('button', { name: 'Next: your wording' })).toHaveCount(0);
  // The bar shows no name a second time: the page's own header carries the name.
  await expect(bar.locator('.b-brand')).toBeHidden();
  // While a design is open on the home page, the tool's bar is the one bar that sticks at the top of the window, with the
  // step's action always at hand (issue #234, target 1). For the same time the page's own header is neither sticky nor
  // carries "Start designing": the tool's bar carries the action. The tool says so on <html>, and on each step it brings
  // itself to the top of the window: on the home page a step began under the page's opening before.
  await expect(page.locator('html')).toHaveAttribute('data-design', 'open');
  expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
  expect(await page.locator('.pg-header').evaluate((el) => getComputedStyle(el).position)).toBe('static');
  await expect(page.locator('.pg-header .pg-start')).toBeHidden();
  // The canvas stands under the bar, and the two fill the window from its top: the tool keeps the window's height, its
  // bar inside it, and nothing stands over it. (Before, the page's sticky header stood over it, and the canvas's last
  // 87px on a desk and 141px on a phone were below the fold.)
  const barBox = (await bar.boundingBox())!;
  expect(Math.abs(barBox.y)).toBeLessThanOrEqual(1);
  const toolBox = (await designer(page).locator('.b-tool.b-page').boundingBox())!;
  const canvas = (await page.locator('.b-canvas').boundingBox())!;
  expect(canvas.y).toBeGreaterThanOrEqual(barBox.y + barBox.height - 1);
  // The tool is the window's height to the pixel (100dvh), at the top of the window within a pixel (a scroll may stop
  // half a pixel short of it), and the canvas ends where the tool does.
  expect(toolBox.height).toBeCloseTo(page.viewportSize()!.height, 0);
  expect(Math.abs(toolBox.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(canvas.y + canvas.height - (toolBox.y + toolBox.height))).toBeLessThanOrEqual(1);
  // The page is the owner's, and goes on under the tool: it scrolls.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight)).toBeGreaterThan(0);
  if (testInfo.project.name !== 'e2e') return;
  const frame = page.locator('iframe[name="preview"]');
  expect((await frame.boundingBox())!.width).toBeGreaterThanOrEqual(1100);
  expect(await frame.evaluate((el) => getComputedStyle(el.parentElement!).boxShadow)).not.toBe('none');
  await page.getByRole('radio', { name: 'Phone' }).check();
  await expect(frame).toHaveCSS('width', '390px');
  await page.getByRole('radio', { name: 'Tablet' }).check();
  await expect(frame).toHaveCSS('width', '768px');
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

test('the start screen shows its button and three steps in one row, and on the home page its own title is not shown', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await expect(designer(page).getByRole('link', { name: 'Start from scratch' })).toBeVisible();
  // The start screen's own title is the first heading of its block. On the home page it is not shown (plan.md O.6: the
  // page's own h1 stands right above the card). It is read as hidden, and the page's one h1 is read as the owner's: it
  // stands outside the designer.
  await expect(designer(page).locator('.b-start > :is(h1, h2):first-of-type')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(await page.getByRole('heading', { level: 1 }).evaluate((el) => el.closest('[aria-label="The designer"]') === null)).toBe(true);
  // On the start screen, with no design open, the page's header is as it is: sticky, and carrying "Start designing".
  await expect(page.locator('html')).toHaveAttribute('data-design', 'closed');
  expect(await page.locator('.pg-header').evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
  await expect(page.locator('.pg-header .pg-start')).toBeVisible();
  // The card stands in the page's column: its edge is where the hero's title and the wordmark begin.
  const left = (selector: string): Promise<number> => page.locator(selector).evaluate((el) => Math.round(el.getBoundingClientRect().left));
  const card = await designer(page).locator('.b-main').evaluate((el) => Math.round(el.getBoundingClientRect().left));
  expect(Math.abs(card - (await left('.pg-wordmark'))), 'the card against the wordmark').toBeLessThanOrEqual(1);
  expect(Math.abs(card - (await left('.pg-opening h1'))), 'the card against the title').toBeLessThanOrEqual(1);
  // The three steps, in one row.
  const tiles = designer(page).locator('.b-start-step');
  await expect(tiles).toHaveCount(3);
  await expect(tiles.first().locator('svg')).toHaveCount(1);
  const tops = await tiles.evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(1);
  expect(await sideways(page)).toBe(0);
});

/**
 * The screens the reading below walks, and the time it gives each (issue #312, item 26). Each screen is read by two
 * audits of axe: the WCAG tags, and the one rule that carries none of them. Alone the five took 7 to 11 s; with eight
 * workers on one machine, each loading the builder and a browser, the reading ran past the 30 s Playwright gives a test,
 * where at two it passes. The limit grows with what the reading reads, as a test of the sweep's does
 * (`tests/sweep/layouts.spec.ts`), and is a ceiling: the reading ends when its audits are made. No assertion is loosened.
 */
const AUDITED_SCREENS = 5;
const MS_PER_AUDITED_SCREEN = 10_000;

test('on the home page, with the tool open, the page has one main with the designer\'s region inside it, no accessibility violation, and the tool at the top of the window: on the five steps', async ({ page }) => {
  test.setTimeout(AUDITED_SCREENS * MS_PER_AUDITED_SCREEN);
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  const read = async (where: string, barShown: boolean): Promise<void> => {
    // A main may not stand inside another. The owner's page has one; the tool, inside the designer's region, adds none
    // there (src/builder/shell/StepView.tsx), and the region stands inside the page's one main.
    expect(await page.evaluate(() => document.querySelectorAll('main').length), where).toBe(1);
    await expect(page.getByRole('main'), where).toHaveCount(1);
    await expect(designer(page), where).toHaveCount(1);
    expect(await designer(page).evaluate((el) => el.closest('main') !== null), where).toBe(true);
    // On each step the tool comes to the top of the window (src/builder/app.tsx): its bar is at the top, on a step of
    // 5000px as on one of 800. (The bar is not drawn on the start screen.)
    if (barShown) expect(Math.abs((await designer(page).locator('.b-bar').boundingBox())!.y), `${where}: the bar at the top`).toBeLessThanOrEqual(1);
    // The project's tags, as every scan of these tests reads them.
    const wcag = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(wcag.violations.map((one) => `${where}: ${one.id}: ${one.nodes.length} nodes`)).toEqual([]);
    // The rule that holds a main inside another carries none of those tags: it is read on its own.
    const landmarks = await new AxeBuilder({ page }).withRules(['landmark-main-is-top-level']).analyze();
    expect(landmarks.violations.map((one) => `${where}: ${one.id}: ${one.nodes.length} nodes`)).toEqual([]);
  };
  await expect(designer(page).getByRole('link', { name: 'Start from scratch' })).toBeVisible();
  await read('the start screen', false);
  await designer(page).getByRole('link', { name: 'Start from scratch' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Design' })).toBeVisible();
  await read('the design step', true);
  await page.getByRole('button', { name: 'Next: your wording' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Your wording' })).toBeVisible();
  await read('the wording step', true);
  await fillRequiredFacts(page);
  await page.getByRole('button', { name: 'Next: your photos' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Your photos' })).toBeVisible();
  await read('the photos step', true);
  await page.getByRole('button', { name: 'Next: review and send' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Review and send' })).toBeVisible();
  await read('the review step', true);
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

test('at 320px nothing is lost (WCAG 1.4.10): the step line and the action each have their own row, and the width of the preview is whole, on every step', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  try {
    await openBuilder(page);
    // On the home page the wordmark is not shown (the page's own header carries the name), and it is read as hidden.
    await expect(designer(page).locator('.b-brand')).toBeHidden();
    expect(await faults(page), 'design').toEqual([]);
    await page.getByRole('button', { name: 'Next: your wording' }).click();
    expect(await faults(page), 'wording').toEqual([]);
    await fillRequiredFacts(page);
    await page.getByRole('button', { name: 'Next: your photos' }).click();
    expect(await faults(page), 'photos').toEqual([]);
    await page.getByRole('button', { name: 'Next: review and send' }).click();
    expect(await faults(page), 'review').toEqual([]);
    // On the narrowest step line the bar has two rows here, the wordmark being hidden: the step, then the way back and the action.
    const rows = await page.evaluate(() => {
      const top = (selector: string): number => Math.round(document.querySelector(selector)!.getBoundingClientRect().top);
      return [top('.b-steps'), top('.b-bar-actions')];
    });
    expect(rows[0]).toBeLessThan(rows[1]!);
  } finally {
    await context.close();
  }
});

/** The widths the keyboard is read at: a desk, and a phone (as the test of the toolbar above makes its own context). */
const KEYBOARD_WIDTHS = [
  { width: 1280, height: 720, mobile: false },
  { width: 390, height: 844, mobile: true },
];

/** Where the control that has the focus stands against the tool's bar: whether it is one of the wording step's form, whether it lies under the bar, and whether it is whole from the top of the window (what this reading is about: the bar stands at the top). */
const focusAgainstBar = (page: Page): Promise<{ name: string; inForm: boolean; under: boolean; below: boolean }> =>
  page.evaluate(() => {
    const el = document.activeElement!;
    const r = el.getBoundingClientRect();
    const bar = document.querySelector('.b-bar')!.getBoundingClientRect();
    const name = el.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent?.trim() ?? (el.textContent ?? '').trim().slice(0, 40);
    return { name, inForm: el.closest('.b-split-form') !== null, under: r.top < bar.bottom - 0.5, below: r.top < -0.5 };
  });

/**
 * Walks the wording step with the keyboard from its first control and from its last, and names every stop of its form
 * where the focused control lies under the tool's bar or above the top of the window. The page scrolls smoothly, and
 * scrolls at once for a visitor who asked for less motion: with that emulated, a stop is read where it ends, which is
 * where the smooth scroll ends too. The foot of the window is not read: coming forward with Tab, the browser shows the
 * first lines of a text area at the foot and leaves its last ones below it, as it does on any page.
 */
async function focusUnderTheBar(page: Page): Promise<string[]> {
  const faults: string[] = [];
  const controls = page.locator('.b-split-form :is(input, textarea, button, select, a):visible');
  for (const [key, from] of [['Tab', controls.first()], ['Shift+Tab', controls.last()]] as const) {
    await from.focus();
    let stops = 0;
    for (let at = 0; at < 150; at++) {
      await page.keyboard.press(key);
      const one = await focusAgainstBar(page);
      if (!one.inForm) break;
      stops++;
      if (one.under) faults.push(`${key}: "${one.name}" stops under the bar`);
      if (one.below) faults.push(`${key}: "${one.name}" stops above the top of the window`);
    }
    // The walk went through the form, and did not end at its first control: otherwise it holds nothing.
    if (stops < 40) faults.push(`${key}: the walk left the form after ${stops} stops`);
  }
  return faults;
}

// Issue #258, item 1. While a design is open on the home page the tool's bar is the one bar that sticks at the top of
// the window. Going back up the wording step with Shift+Tab, a browser brings the control it focuses to the top edge of
// the window: 15 stops of the form lay under the 57px bar at 1280px, and 14 under the 107px bar at 390px (read on main).
// Now each control of the tool under the bar keeps the bar's height above itself when it is scrolled into view
// (scroll-margin-top, from the tool's own token). The room is not kept by the page (scroll-padding-top): room kept there
// reached into the preview, and a click inside the frame scrolled the page until the frame stood under the bar
// (tests/e2e/phone.spec.ts).
for (const width of KEYBOARD_WIDTHS) {
  test(`with the keyboard, a focused control of the wording step never stops under the tool's bar, at ${width.width}px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: width.width, height: width.height }, hasTouch: width.mobile, isMobile: width.mobile, reducedMotion: 'reduce' });
    const page = await context.newPage();
    try {
      await openBuilder(page);
      await page.getByRole('button', { name: 'Next: your wording' }).click();
      await expect(designer(page).getByRole('heading', { name: 'Your wording' })).toBeVisible();
      // Every control of the form keeps the bar's height at least above itself (its scroll margin: the token, plus the
      // room for the ring of the focus), and the page itself keeps none.
      const kept = await page.evaluate(() => {
        const bar = document.querySelector('.b-bar')!.getBoundingClientRect().height;
        const margins = [...document.querySelectorAll('.b-split-form :is(input, textarea, button, select, a)')].map((one) => parseFloat(getComputedStyle(one).scrollMarginTop));
        return { bar, least: Math.min(...margins), page: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) };
      });
      expect(kept.bar).toBeGreaterThan(0);
      expect(kept.least, 'the room a control keeps under the bar').toBeGreaterThanOrEqual(kept.bar);
      expect(kept.page, 'the room the page keeps').toBe(0);
      expect(await focusUnderTheBar(page)).toEqual([]);
    } finally {
      await context.close();
    }
  });
}

/** The widths the order of the headings is read at: a desk, and a phone (as the test of the toolbar above makes its own context). */
const HEADING_WIDTHS = [
  { width: 1280, height: 720, mobile: false },
  { width: 390, height: 844, mobile: true },
];

/**
 * The headings a screen reader meets on the page, in the order it meets them, each with its level and its words: as
 * Lighthouse's audit `heading-order` reads them, which is axe's rule of that name. A heading hidden by a stylesheet
 * (`display: none`) is not met, and is not in the list: the lookup is by role, which leaves out what is hidden from the
 * accessibility tree. Runs in the page.
 */
const headingsMet = (page: Page): Promise<{ level: number; words: string }[]> =>
  page.getByRole('heading').evaluateAll((all) =>
    all.map((one) => {
      const aria = Number(one.getAttribute('aria-level'));
      return { level: Number.isInteger(aria) && aria > 0 ? aria : Number(one.tagName[1]), words: (one.textContent ?? '').replace(/\s+/g, ' ').trim() };
    }),
  );

/** The headings that skip a level, as the audit reports one: a heading more than one level under the heading before it. Nothing wrong gives an empty list. */
const skippedLevels = (met: { level: number; words: string }[]): string[] =>
  met.flatMap((one, at) => (at > 0 && one.level > met[at - 1]!.level + 1 ? [`an h${one.level} ("${one.words}") follows an h${met[at - 1]!.level} ("${met[at - 1]!.words}")`] : []));

// Issue #302. Lighthouse reads the home page once its script has run, and its audit `heading-order` put accessibility at
// 98 on main (the floor is 100): the page's h1 was followed by an h3, the title of the picker ("Or start from one of
// these"). Between them stands the title of the start screen, an h2, and on the home page it is `display: none`
// (src/pages/styles.css), so a screen reader does not meet it: it meets an h1 and then an h3. The audit is axe's rule
// `heading-order`, whose tag is best-practice, so the scans of the WCAG tags in this folder never read it; and the search
// check reads the page before any script runs, when its headings are in order. So the order is read here, on the page as
// the designer leaves it, at a desk's width and at a phone's: the order itself, and the audit as Lighthouse runs it.
//
// Issue #312, item 41 of #245: the order was held on the start screen alone. It is read on the design step and on the
// wording step too, in the same reading, and each of the three screens is proven to fail on a heading planted out of order.
/** The words of the heading a reading plants out of order, right after the page's own h1. */
const PLANTED = 'Planted out of order';
for (const width of HEADING_WIDTHS) {
  test(`once the designer has loaded, no heading of the home page skips a level, on the start screen and on the design and wording steps, at ${width.width}px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: width.width, height: width.height }, hasTouch: width.mobile, isMobile: width.mobile });
    const page = await context.newPage();
    /** The audit as Lighthouse runs it. */
    const audit = (): Promise<string[]> => new AxeBuilder({ page }).withRules(['heading-order']).analyze().then((found) => found.violations.map((one) => `${one.id}: ${one.nodes.length} nodes`));
    /** The reading of the screen that is showing: the headings met, the first being the page's own h1, the order itself, and the audit. */
    const read = async (where: string): Promise<void> => {
      const met = await headingsMet(page);
      console.log(`the headings of the home page on ${where}, at ${width.width}px: ${met.map((one) => `h${one.level} ${one.words}`).join(' | ')}`);
      expect(met[0]?.level, `${where}: the first heading met is the page's own h1`).toBe(1);
      expect(skippedLevels(met), where).toEqual([]);
      expect(await audit(), where).toEqual([]);
    };
    /**
     * Known-bad for `read` on a step of the tool: an h4 planted right after the page's own h1 is a heading more than one
     * level under the one before it. The reading and the audit both say so, and both say nothing once it is taken away.
     */
    const plantedIsRead = async (where: string): Promise<void> => {
      await page.evaluate((words) => {
        const planted = document.createElement('h4');
        planted.textContent = words;
        const own = document.querySelector('h1')!;
        own.parentNode!.insertBefore(planted, own.nextSibling);
      }, PLANTED);
      expect(skippedLevels(await headingsMet(page)), where).toEqual([expect.stringMatching(/^an h4 \("Planted out of order"\) follows an h1 \(/)]);
      expect(await audit(), where).toEqual(['heading-order: 1 nodes']);
      await page.locator('h4', { hasText: PLANTED }).evaluateAll((all) => all.forEach((one) => one.remove()));
      expect(await audit(), where).toEqual([]);
    };
    try {
      await stubTurnstile(page);
      await installApiMock(page);
      await page.goto('/');
      // The designer has loaded, and its picker has drawn its title: it is drawn only when there are designs to show.
      await expect(page.locator('.b-pick-title')).toBeVisible();
      const met = await headingsMet(page);
      await read('the start screen');
      // The reading met the picker's title: otherwise there was nothing there to hold.
      expect(met.some((one) => one.words === 'Or start from one of these')).toBe(true);
      // Known-bad for the reading: the picker's title is drawn as an h4, and the reading and the audit both say so.
      await page.evaluate(() => {
        const title = document.querySelector('.b-pick-title')!;
        const demoted = document.createElement('h4');
        demoted.className = title.className;
        demoted.textContent = title.textContent;
        title.replaceWith(demoted);
      });
      expect(skippedLevels(await headingsMet(page))).toEqual([expect.stringMatching(/^an h4 \("Or start from one of these"\) follows an h1 \(/)]);
      expect(await audit()).toEqual(['heading-order: 1 nodes']);
      // The picker's title is an h2 again (it was one before #302 made it so, over the hidden h2 of the start screen), and the audit says nothing.
      await page.evaluate(() => {
        const demoted = document.querySelector('.b-pick-title')!;
        const title = document.createElement('h2');
        title.className = demoted.className;
        title.textContent = demoted.textContent;
        demoted.replaceWith(title);
      });
      expect(await audit()).toEqual([]);
      // The design step, with the tool open and the picker gone.
      await designer(page).getByRole('link', { name: 'Start from scratch' }).click();
      await expect(designer(page).getByRole('heading', { name: 'Design' })).toBeVisible();
      await read('the design step');
      await plantedIsRead('the design step');
      // The wording step.
      await page.getByRole('button', { name: 'Next: your wording' }).click();
      await expect(designer(page).getByRole('heading', { name: 'Your wording' })).toBeVisible();
      await read('the wording step');
      await plantedIsRead('the wording step');
    } finally {
      await context.close();
    }
  });
}

/** Every target of the designer that is not whole: cut by an edge of the window, or by a box of the tool that hides what runs past it. A target that is not shown is not read. */
const cutTargets = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const out: string[] = [];
    const name = (el: Element): string => el.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent?.trim() ?? (el.textContent ?? '').trim().slice(0, 40);
    // The edge of the window is the width the page is laid out in (the root's client width): on a phone `innerWidth`
    // grows with what runs past the edge, and says nothing of it.
    const edge = document.documentElement.clientWidth;
    for (const el of document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [role="button"], [role="radio"], [role="checkbox"], [role="switch"]')) {
      if (!el.closest('[aria-label="The designer"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      let cut = r.left < -0.5 || r.right > edge + 0.5 ? 'the edge of the window' : '';
      for (let box = el.parentElement; box && !cut; box = box.parentElement) {
        if (!/(hidden|clip)/.test(getComputedStyle(box).overflowX)) continue;
        const b = box.getBoundingClientRect();
        if (r.left < b.left - 0.5 || r.right > b.right + 0.5) cut = 'a box that hides what runs past it';
      }
      if (cut) out.push(`${el.tagName.toLowerCase()} "${name(el)}" is cut by ${cut}`);
    }
    return out;
  });

/** Opens the home page in a frame 320px wide, a phone: the narrowest a page must lose nothing at (WCAG 1.4.10). */
async function openNarrow(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await expect(designer(page).getByRole('link', { name: 'Start from scratch' })).toBeVisible();
  return { context, page };
}

// Issue #258, item 7: a 320px frame among the builder's readings, on the start screen and the four steps.
test('at 320px, on the start screen and the four steps, the page does not scroll sideways and every target of the designer is whole', async ({ browser }) => {
  const { context, page } = await openNarrow(browser);
  try {
    const read = async (where: string): Promise<void> => {
      expect(await sideways(page), `${where}: the page scrolls sideways`).toBe(0);
      expect(await cutTargets(page), where).toEqual([]);
    };
    await read('the start screen');
    await designer(page).getByRole('link', { name: 'Start from scratch' }).click();
    await expect(designer(page).getByRole('heading', { name: 'Design' })).toBeVisible();
    await read('the design step');
    await page.getByRole('button', { name: 'Next: your wording' }).click();
    await expect(designer(page).getByRole('heading', { name: 'Your wording' })).toBeVisible();
    await read('the wording step');
    await fillRequiredFacts(page);
    await page.getByRole('button', { name: 'Next: your photos' }).click();
    await expect(designer(page).getByRole('heading', { name: 'Your photos' })).toBeVisible();
    await read('the photos step');
    await page.getByRole('button', { name: 'Next: review and send' }).click();
    await expect(designer(page).getByRole('heading', { name: 'Review and send' })).toBeVisible();
    await read('the review step');
  } finally {
    await context.close();
  }
});

test('the reader of a cut target reports one planted beyond the edge of the window, and nothing once it is gone', async ({ browser }) => {
  const { context, page } = await openNarrow(browser);
  try {
    await page.evaluate(() => {
      const planted = document.createElement('a');
      planted.href = '#';
      planted.textContent = 'Planted past the edge';
      planted.style.cssText = 'position:absolute;left:300px;width:60px';
      document.querySelector('[aria-label="The designer"]')!.appendChild(planted);
    });
    expect(await cutTargets(page)).toEqual(['a "Planted past the edge" is cut by the edge of the window']);
    await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[aria-label="The designer"] > a')].find((one) => one.textContent === 'Planted past the edge')?.remove());
    expect(await cutTargets(page)).toEqual([]);
  } finally {
    await context.close();
  }
});
