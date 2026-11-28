import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { library } from '../helpers/vite';

// The helper needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const { adminSession, createDesign, submitDesign } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');

// Every call goes through `context.request`, which shares the cookies of the page: the `request` fixture is an isolated context, whose cookies never reach it.
test('the dashboard shows the counts and the newest designs', async ({ page, context }) => {
  const request = context.request;
  const a = await createDesign(request);
  await submitDesign(request, a.token);
  await adminSession(request);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'New' })).toBeVisible();
  // Every test's design is called Northside Café, and other tests send theirs while this one runs: the row is the one whose link opens the design this test made.
  const row = page.getByRole('row').filter({ has: page.locator(`a[href="/admin/designs/${a.id}"]`) }).first();
  await expect(row).toBeVisible();
  await row.getByRole('link', { name: /Northside Café/ }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/designs/${a.id}`));
});

test('search narrows the inbox to what was typed', async ({ page, context }) => {
  const request = context.request;
  await adminSession(request);
  await page.goto('/admin');
  await page.getByLabel('Search').fill('no-such-business-xyz');
  await expect(page.getByText(/No designs match/)).toBeVisible();
});

test('the admin pages have no accessibility violations', async ({ page, context }) => {
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  const scan = async (path: string, ready: () => Promise<void>) => {
    await page.goto(path);
    await ready();
    const read = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    // axe files a text it could not measure under `incomplete`, not under `violations`: a reading of violations alone passes invisible text.
    return [...read.violations, ...read.incomplete.filter((one) => one.id === 'color-contrast')].map((one) => `${one.id}: ${one.nodes.length} nodes`);
  };
  expect(await scan('/admin', () => expect(page.getByRole('heading', { name: 'New' })).toBeVisible())).toEqual([]);
  // On a desk the content of a tab scrolls inside its panel (Task 4.10), and axe cannot measure a text the panel's edge cuts: it files 28 under `incomplete`. Before this reading the viewport is made as tall as the page, so every text is in view, as a person can scroll it there.
  const asRun = page.viewportSize()!;
  await page.setViewportSize({ width: asRun.width, height: 2400 });
  expect(await scan(`/admin/designs/${id}`, () => expect(page.locator('iframe[name="preview"]')).toBeVisible())).toEqual([]);
  await page.setViewportSize(asRun);
  // The team page, added with Task 4.12, is read as the other two are.
  expect(await scan('/admin/team', () => expect(page.getByRole('heading', { name: 'Administrators' })).toBeVisible())).toEqual([]);
});
