import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';

// The double and the helper come through Vite, as the modules they are (K.3): a test in Playwright cannot import either as a value. The types are named with `typeof import(...)`, which TypeScript erases. The plan's block imported the double as a value.
const double = library<typeof import('../helpers/api')>('/tests/helpers/api.ts');
const { createDesign, submitDesign, adminSession } = await library<typeof import('../helpers/server')>('/tests/helpers/server.ts');

test('the client can delete their design from the review page, after a clear question', async ({ page }) => {
  const { installApiMock, lastApiState, seedDesign } = await double;
  await installApiMock(page);
  await page.goto(`/d/${seedDesign({ version: 2 })}`);
  await page.getByRole('button', { name: 'Delete this design' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('cannot be undone');
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'Your design is deleted' })).toBeVisible();
  expect(lastApiState().designs).toHaveLength(0);
});

test('closing the question deletes nothing', async ({ page }) => {
  const { installApiMock, lastApiState, seedDesign } = await double;
  await installApiMock(page);
  await page.goto(`/d/${seedDesign({ version: 2 })}`);
  await page.getByRole('button', { name: 'Delete this design' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByRole('heading', { name: 'A design for your website' })).toBeVisible();
  expect(lastApiState().designs).toHaveLength(1);
});

test('the question takes the focus, its buttons are real buttons of 44px, and Escape closes it without a delete', async ({ page }) => {
  const { installApiMock, lastApiState, seedDesign } = await double;
  await installApiMock(page);
  await page.goto(`/d/${seedDesign({ version: 2 })}`);
  const opener = page.getByRole('button', { name: 'Delete this design' });
  await opener.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toBeFocused();
  for (const name of ['Keep it', 'Delete']) {
    const button = dialog.getByRole('button', { name, exact: true });
    await expect(button).toHaveJSProperty('type', 'button');
    expect((await button.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  expect(lastApiState().designs).toHaveLength(1);
});

test('the owner is asked on the page of one design, and keeping it deletes nothing', async ({ page, context }) => {
  // Every call goes through `context.request`, which shares the cookies of the page.
  const request = context.request;
  const { id } = await createDesign(request);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  // Beside the export, the page says why an export is read before it is handed over.
  await expect(page.getByText('not meant for the client')).toBeVisible();
  const opener = page.getByRole('button', { name: 'Delete this design' });
  await opener.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('cannot be undone');
  await dialog.getByRole('button', { name: 'Keep it' }).click();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  expect((await request.get(`/api/admin/designs/${id}`)).status()).toBe(200);
  await opener.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect((await request.get(`/api/admin/designs/${id}`)).status()).toBe(200);
});

test('the owner can delete a design, and comes back to the inbox', async ({ page, context }) => {
  const request = context.request;
  const { id, token } = await createDesign(request);
  await submitDesign(request, token);
  await adminSession(request);
  await page.goto(`/admin/designs/${id}`);
  await page.getByRole('button', { name: 'Delete this design' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/admin$/);
  expect((await request.get(`/api/admin/designs/${id}`)).status()).toBe(404);
});
