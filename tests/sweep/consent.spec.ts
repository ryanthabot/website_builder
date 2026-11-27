import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { library } from '../helpers/vite';

// The library and its helpers come through Vite, because Playwright cannot import them (K.3). The types are named
// with `typeof import(...)`, which TypeScript erases.
const { THEMES } = await library<typeof import('../../src/site/themes')>('/src/site/themes/index.ts');
const { generateProject } = await library<typeof import('../../src/site/generator/project')>('/src/site/generator/project.ts');
const { projectInput } = await library<typeof import('../fixtures/input')>('/tests/fixtures/input.ts');
const { serveProject } = await library<typeof import('../helpers/serve')>('/tests/helpers/serve.ts');
const { WIDTHS, measure } = await library<typeof import('./sweep')>('/tests/sweep/sweep.ts');

const BANNER = { name: 'Cookies on this website' };

/** A generated site with statistics switched on. `asked()` counts how often the page asked for the tool. */
async function siteWithTool(page: import('@playwright/test').Page, path = '/') {
  let asked = 0;
  await page.route('https://static.cloudflareinsights.com/**', (route) => {
    asked += 1;
    return route.fulfill({ contentType: 'text/javascript', body: '' });
  });
  await serveProject(page, await generateProject({ ...projectInput(), tools: [{ id: 'cloudflare', account: 'abc123' }] }));
  await page.goto(`http://site.test${path}`);
  return () => asked;
}

/** Lets what the page started finish, without waiting a fixed time. */
const settle = (page: import('@playwright/test').Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Counts the times the page is loaded from now on. A click that throws the page away shows as one more (#137). */
function loadsFrom(page: import('@playwright/test').Page): () => number {
  let loads = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) loads += 1;
  });
  return () => loads;
}

test('with no choice stored, the banner shows and nothing has been asked for', async ({ page }) => {
  const asked = await siteWithTool(page);
  await expect(page.getByRole('region', BANNER)).toBeVisible();
  await settle(page);
  expect(asked()).toBe(0);
  expect(await page.locator('script[type="text/plain"]').count()).toBe(1);
});

test('Reject stores the choice, asks for nothing, and the banner stays closed on the next visit', async ({ page }) => {
  const asked = await siteWithTool(page);
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  await settle(page);
  expect(asked()).toBe(0);
  const cookie = (await page.context().cookies()).find((c) => c.name === 'consent');
  expect(cookie?.value).toBe('reject');
  expect(cookie!.expires! - Date.now() / 1000).toBeGreaterThan(364 * 86_400);
  await page.reload();
  await expect(page.getByRole('region', BANNER)).toBeHidden();
});

test('Accept stores the choice, and the tool loads from then on', async ({ page }) => {
  const asked = await siteWithTool(page);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect((await page.context().cookies()).find((c) => c.name === 'consent')?.value).toBe('accept');
});

// A first choice keeps the page (#137). The banner sits beside the form, and a reload threw away what was typed.
const SENTENCE = 'Please call me about a boiler that will not light.';

test('a first "Accept" keeps the page: the tool loads where it was held, the banner closes, and the sentence is still in the field', async ({ page }) => {
  const asked = await siteWithTool(page);
  const loads = loadsFrom(page);
  await page.locator('#contact-message').fill(SENTENCE);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  expect(loads()).toBe(0);
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(0);
  await expect(page.locator('script[src="https://static.cloudflareinsights.com/beacon.min.js"]')).toHaveCount(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect(await page.locator('#contact-message').inputValue()).toBe(SENTENCE);
});

test('a first "Reject" keeps the page: nothing loads, the banner closes, and the sentence is still in the field', async ({ page }) => {
  const asked = await siteWithTool(page);
  const loads = loadsFrom(page);
  await page.locator('#contact-message').fill(SENTENCE);
  await page.getByRole('button', { name: 'Reject' }).click();
  await settle(page);
  expect(loads()).toBe(0);
  expect(asked()).toBe(0);
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(1);
  await expect(page.getByRole('region', BANNER)).toBeHidden();
  expect(await page.locator('#contact-message').inputValue()).toBe(SENTENCE);
});

test('on the Cookie policy page, with a choice already stored, a click loads the page again', async ({ page }) => {
  await page.context().addCookies([{ name: 'consent', value: 'accept', url: 'http://site.test/' }]);
  await siteWithTool(page, '/cookies/');
  const loads = loadsFrom(page);
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect.poll(loads).toBe(1);
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
});

test('on the Cookie policy page, with nothing stored, Accept and then Reject loads the page once more, and no tool is left running', async ({ page }) => {
  const asked = await siteWithTool(page, '/cookies/');
  const loads = loadsFrom(page);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByText('You have accepted cookies.')).toBeVisible();
  expect(loads()).toBe(0);
  // A script that has run cannot be taken back, so the page loads again, and the tool is held once more.
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect.poll(loads).toBe(1);
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
  await expect(page.locator('script[type="text/plain"]')).toHaveCount(1);
  await expect(page.locator('script[src="https://static.cloudflareinsights.com/beacon.min.js"]:not([type="text/plain"])')).toHaveCount(0);
  expect(asked()).toBe(1);
});

test('Accept and Reject are the same size and sit on the same line', async ({ page }) => {
  await siteWithTool(page);
  const accept = (await page.getByRole('button', { name: 'Accept' }).boundingBox())!;
  const reject = (await page.getByRole('button', { name: 'Reject' }).boundingBox())!;
  expect(Math.abs(reject.height - accept.height)).toBeLessThan(1);
  expect(Math.abs(reject.width - accept.width)).toBeLessThan(2);
  expect(Math.abs(reject.y - accept.y)).toBeLessThan(1);
});

test('with no tool switched on, there is no banner and no cookie', async ({ page }) => {
  await serveProject(page, await generateProject(projectInput()));
  await page.goto('http://site.test/');
  await settle(page);
  await expect(page.getByRole('region', BANNER)).toHaveCount(0);
  expect(await page.locator('script[type="text/plain"]').count()).toBe(0);
  expect((await page.context().cookies()).map((c) => c.name)).toEqual([]);
});

test('the Cookie policy page keeps the banner open, so a choice can be changed', async ({ page }) => {
  await page.context().addCookies([{ name: 'consent', value: 'accept', url: 'http://site.test/' }]);
  const asked = await siteWithTool(page, '/cookies/');
  await expect.poll(() => asked()).toBe(1);
  await expect(page.getByText('You have accepted cookies.')).toBeVisible();
  await page.getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('You have rejected cookies.')).toBeVisible();
  await settle(page);
  expect(asked()).toBe(1);
  expect((await page.context().cookies()).find((c) => c.name === 'consent')?.value).toBe('reject');
});

test('the banner has no accessibility violations and does not make a phone page scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await siteWithTool(page);
  const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

for (const theme of THEMES) {
  test(`${theme.id}: the banner does not make the site scroll sideways`, async ({ page }) => {
    const input = projectInput();
    const design = { ...input.design, theme: theme.id, colours: { preset: theme.colours.preset } };
    await serveProject(page, await generateProject({ ...input, design, tools: [{ id: 'cloudflare', account: 'abc123' }] }));
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('http://site.test/');
      await expect(page.getByRole('region', BANNER)).toBeVisible();
      expect((await page.evaluate(measure)).overflow, `${theme.id} at ${width}px`).toBe(0);
    }
  });
}
