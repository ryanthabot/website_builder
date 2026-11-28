import { expect, test } from '@playwright/test';
import { stubTurnstile } from '../helpers/turnstile';
import { library } from '../helpers/vite';

// The double comes through Vite, from the module `openBuilder` installs it from (K.3): a test in Playwright cannot
// import it as a value. The type is named with `typeof import(...)`, which TypeScript erases. The plan's block
// imported the double as a value.
const double = library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

test('the client sees the demo, writes in the conversation and approves one version', async ({ page }) => {
  const { installApiMock, seedDesign } = await double;
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto(`/d/${seedDesign({ version: 3 })}`);
  await expect(page.getByRole('heading', { name: 'A design for your website' })).toBeVisible();
  await expect(page.locator('iframe[name="preview"]')).toBeVisible();
  await page.getByLabel('Write a message').fill('Could the hero photo be on the left?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Could the hero photo be on the left?')).toBeVisible();
  await page.getByRole('button', { name: 'I approve version 3' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect(dialog.getByRole('alert')).toContainText('both');
  await dialog.getByLabel('The prices, hours and details are correct.').check();
  await dialog.getByLabel('I may use these photos.').check();
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText(/You approved version 3/)).toBeVisible();
});

test('a link that does not work says so, and shows nothing', async ({ page }) => {
  const { installApiMock } = await double;
  await installApiMock(page);
  await page.goto('/d/nope');
  await expect(page.getByRole('heading', { name: 'This link does not work' })).toBeVisible();
  await expect(page.locator('iframe[name="preview"]')).toHaveCount(0);
});
