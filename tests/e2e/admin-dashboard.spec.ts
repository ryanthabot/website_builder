import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

// The helper needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which TypeScript erases.
const { adminSession, createDesign, submitDesign } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');

test('the dashboard shows the counts and the newest designs', async ({ page, request }) => {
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

test('search narrows the inbox to what was typed', async ({ page, request }) => {
  await adminSession(request);
  await page.goto('/admin');
  await page.getByLabel('Search').fill('no-such-business-xyz');
  await expect(page.getByText(/No designs match/)).toBeVisible();
});
