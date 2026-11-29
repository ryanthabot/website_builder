import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { installApiMock } from '../helpers/api';
import { stubTurnstile } from '../helpers/turnstile';

// Task 3.11: the five legal pages are public pages too, in every test below.
const PAGES = ['/prices/', '/how-it-works/', '/privacy/', '/terms/', '/service-agreement/', '/cookies/', '/accessibility/'];
const ALL = ['/', ...PAGES];
/** The five legal pages, by the name of the link the footer of every page gives them (Task 3.11). */
const LEGAL: readonly (readonly [name: string, folder: string])[] = [
  ['Privacy policy', 'privacy'],
  ['Terms of use', 'terms'],
  ['Service agreement', 'service-agreement'],
  ['Cookie policy', 'cookies'],
  ['Accessibility statement', 'accessibility'],
];

test('the home page can be read with JavaScript switched off', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start designing' }).first()).toHaveAttribute('href', '#designer');
  // Playwright's getByText reads no text inside <noscript>, so the note is looked for by its element.
  const note = page.locator('noscript .pg-noscript');
  await expect(note).toBeVisible();
  await expect(note).toHaveText(/The designer needs JavaScript\./);
  for (const name of ['Prices', 'How it works']) {
    await expect(page.getByRole('contentinfo').getByRole('link', { name }), name).toBeVisible();
  }
  await page.close();
});

test('the designer appears once the page has loaded, and works', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start designing' }).first().click();
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await expect(page.getByRole('heading', { name: 'Design', level: 2 })).toBeVisible();
});

test('a private link page hides the home content, and the step headings are its own h1', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/d/nope');
  await expect(page.locator('html')).toHaveAttribute('data-route', 'app');
  await expect(page.locator('[data-route="home"]').first()).toBeHidden();
  await expect(page.getByRole('heading', { name: 'This link does not work', level: 1 })).toBeVisible();
});

test('every public page but the home page is whole without the designer, and carries no designer code', async ({ page }) => {
  for (const path of PAGES) {
    const response = await page.goto(path);
    expect(response!.status(), path).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.locator('#app').count(), path).toBe(0);
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Prices' }), path).toBeVisible();
  }
});

test('the footer of every public page links to each of the five legal pages by name', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    const footer = page.getByRole('contentinfo');
    for (const [name, folder] of LEGAL) {
      // The home page writes its links from the root, and every other page from its own folder: each leads to the page's own address.
      await expect(footer.getByRole('link', { name, exact: true }), `${path}: ${name}`).toHaveAttribute('href', new RegExp(`(?:^|/)${folder}/$`));
    }
  }
});

test('a wrong address answers 404 with a page a person can read', async ({ page }) => {
  const response = await page.goto('/no-such-page/');
  expect(response!.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
});

test('nothing is offered to a search engine before launch', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    // The dev server writes a robots meta of its own on the home page, so every one on the page is read.
    const contents = await page.locator('meta[name="robots"]').evaluateAll((metas) => metas.map((meta) => meta.getAttribute('content')));
    expect(contents.length, path).toBeGreaterThan(0);
    expect(contents.every((content) => content === 'noindex'), path).toBe(true);
  }
  const robots = await (await page.request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /');
});

test('the public pages have no accessibility violations', async ({ page }) => {
  for (const path of ALL) {
    await page.goto(path);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    expect(scan.violations.map((v) => `${path} ${v.id}: ${v.nodes.length} nodes`)).toEqual([]);
  }
});
