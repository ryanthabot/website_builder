import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { library } from '../helpers/vite';
import { stubTurnstile } from '../helpers/turnstile';

// The double needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which
// TypeScript erases.
const { installApiMock } = await library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

/**
 * The picker of the starting designs (issue #236), for what only a browser shows: the grid of the twenty cards on the
 * start screen, three in a row on a desk (issue #350: four made each card too small to show a design with its
 * photographs) and two on a phone, with the cards of a row ending level; every card one target of 44px at least, with a
 * picture that has its size; nothing scrolling sideways; no accessibility violation once the cards are drawn; and the
 * choice of a card starting that design on the design step. What the markup holds is read in Node
 * (tests/unit/starter-picker.test.tsx).
 */

/** The cards of the picker, in the order a visitor reads them. */
const cards = (page: Page) => page.locator('.b-pick-card');
const sideways = (page: Page): Promise<number> => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The rows the cards stand in, and the smallest of them: how many rows there are, how many cards stand on the first, and the least height of a card. Runs in the page. */
function rows(): { rows: number; first: number; least: number } {
  const all = [...document.querySelectorAll<HTMLElement>('.b-pick-card')];
  const tops = all.map((one) => Math.round(one.getBoundingClientRect().top));
  return { rows: new Set(tops).size, first: tops.filter((top) => top === tops[0]).length, least: Math.round(Math.min(...all.map((one) => one.getBoundingClientRect().height))) };
}

/**
 * The cards that do not end level with their row, when nothing is wrong with that: nothing gives an empty list. A
 * grid stretches each card to its row, and the link that is the card must fill it, so that a row where one name
 * wraps ends on one line. Runs in the page.
 */
function unevenRows(): string[] {
  const out: string[] = [];
  const byTop = new Map<number, HTMLElement[]>();
  for (const link of document.querySelectorAll<HTMLElement>('.b-pick-card a')) {
    const top = Math.round(link.getBoundingClientRect().top);
    byTop.set(top, [...(byTop.get(top) ?? []), link]);
  }
  for (const row of byTop.values()) {
    const bottoms = row.map((one) => one.getBoundingClientRect().bottom);
    const lowest = Math.max(...bottoms);
    row.forEach((link, at) => {
      const short = Math.round(lowest - bottoms[at]!);
      if (short > 1) out.push(`"${(link.textContent ?? '').replace(/\s+/g, ' ').trim()}": its card ends ${short}px above its row`);
    });
  }
  return out;
}

/**
 * What is wrong with the cards, when nothing is: nothing wrong gives an empty list. Each card is one link, and the
 * whole of it is a target of 44px at least; it has words, and a picture with its size. Runs in the page.
 */
function cardFaults(): string[] {
  const out: string[] = [];
  for (const card of document.querySelectorAll<HTMLElement>('.b-pick-card')) {
    const links = card.querySelectorAll('a');
    const name = (card.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (links.length !== 1) out.push(`"${name}": ${links.length} links, not one`);
    const link = links[0];
    if (!link) continue;
    const box = link.getBoundingClientRect();
    if (box.height < 44 || box.width < 44) out.push(`"${name}": its target is ${Math.round(box.width)} by ${Math.round(box.height)}px`);
    const picture = link.querySelector('img');
    if (!picture) out.push(`"${name}": no picture`);
    else if (!picture.getAttribute('width') || !picture.getAttribute('height')) out.push(`"${name}": its picture has no size`);
  }
  return out;
}

/** The tags of the audit: WCAG 2.2 level AA, as every scan of these tests reads them. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Opens the start screen and waits until its cards are drawn. */
async function openStart(page: Page): Promise<void> {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await expect(cards(page)).toHaveCount(20);
}

test('the start screen shows the twenty starting designs as cards: three in a row on a desk and two on a phone, each one target of 44px at least', async ({ page }, testInfo) => {
  await openStart(page);
  const desk = testInfo.project.name !== 'e2e-phone';
  const laid = await page.evaluate(rows);
  // Twenty designs make seven rows of three on a desk and ten rows of two on a phone.
  expect({ rows: laid.rows, first: laid.first }, `on ${testInfo.project.name}`).toEqual({ rows: desk ? 7 : 10, first: desk ? 3 : 2 });
  expect(laid.least, `the smallest card on ${testInfo.project.name}`).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(cardFaults), `on ${testInfo.project.name}`).toEqual([]);
  // The pictures of the first row have arrived: each is a picture of a design, not an empty frame. They are asked for
  // only as they come into view, so the reading waits for them.
  const inTheFirstRow = desk ? 3 : 2;
  const widths = (): Promise<number[]> => cards(page).locator('img').evaluateAll((all, count: number) => all.slice(0, count).map((one) => (one as HTMLImageElement).naturalWidth), inTheFirstRow);
  await expect.poll(async () => (await widths()).every((width) => width > 0), { message: 'the pictures of the first row have arrived' }).toBe(true);
  expect(await widths()).toHaveLength(inTheFirstRow);
  expect(await sideways(page)).toBe(0);
  // Known-bad for the reading of the cards: a card whose link is made too small to be a target, and one whose picture loses its size.
  await page.evaluate(() => {
    const first = document.querySelector<HTMLElement>('.b-pick-card a')!;
    first.style.height = '20px';
    document.querySelectorAll<HTMLElement>('.b-pick-card img')[1]!.removeAttribute('width');
  });
  const faults = await page.evaluate(cardFaults);
  expect(faults).toHaveLength(2);
  expect(faults[0]).toMatch(/^".*": its target is \d+ by 20px$/);
  expect(faults[1]).toMatch(/^".*": its picture has no size$/);
});

test('the cards of a row end level, where a name wraps on a phone, and the reading says so of a card made shorter than its row', async ({ page }, testInfo) => {
  await openStart(page);
  expect(await page.evaluate(unevenRows), `on ${testInfo.project.name}`).toEqual([]);
  // Known-bad for the reading: the first card is made shorter than the row it stands in.
  await page.evaluate(() => {
    (document.querySelector<HTMLElement>('.b-pick-card a')!).style.height = '20px';
  });
  expect(await page.evaluate(unevenRows)).toEqual([expect.stringMatching(/^".*": its card ends \d+px above its row$/)]);
});

test('the start screen has no accessibility violation once its cards are drawn, and the audit says so of a picture without a description', async ({ page }) => {
  await openStart(page);
  const scan = async (): Promise<string[]> => (await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations.map((one) => `${one.id}: ${one.nodes.length} nodes`);
  expect(await scan()).toEqual([]);
  // Known-bad for the reading: a picture with no description is reported, by its rule.
  await page.evaluate(() => {
    const picture = document.createElement('img');
    picture.src = document.querySelector<HTMLImageElement>('.b-pick-card img')!.src;
    picture.width = 40;
    picture.height = 30;
    document.querySelector('.b-pick-title')!.insertAdjacentElement('afterend', picture);
  });
  expect(await scan()).toEqual([expect.stringMatching(/^image-alt: 1 nodes$/)]);
});

test('choosing a card starts that design on the design step, in its own theme and with its own wording', async ({ page }) => {
  await openStart(page);
  await page.locator('.b-pick-link[data-starter="food/1"]').click();
  // The site in the frame is the café's: its headline and its theme. The frame is looked up by its name, wherever the step stands on the page.
  const site = page.frameLocator('iframe[name="preview"]');
  await expect(site.getByRole('heading', { level: 1 })).toHaveText('Good coffee. Honest food. Stay a while.');
  await expect(site.locator('html')).toHaveAttribute('data-theme', 'warm');
  await expect(page.getByRole('button', { name: /^Theme: / })).toHaveText(/Warm & Inviting/);
  // And another card is another design.
  await page.goto('/');
  await page.locator('.b-pick-link[data-starter="food/2"]').click();
  await expect(page.frameLocator('iframe[name="preview"]').getByRole('heading', { level: 1 })).toHaveText('An evening worth sitting down for.');
});
