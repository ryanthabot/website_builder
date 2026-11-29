import { expect, test } from '@playwright/test';
import { library } from '../helpers/vite';
import { stubTurnstile } from '../helpers/turnstile';

// The double needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which
// TypeScript erases.
const { installApiMock } = await library<typeof import('../helpers/api')>('/tests/helpers/api.ts');

test('a visitor starts from scratch and reaches the design step', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  // The designer's heading is looked for in the designer's own region: the home page around it has headings with "design" in their names (Task 3.9).
  await expect(page.getByRole('region', { name: 'The designer' }).getByRole('heading', { name: 'Design' })).toBeVisible();
  await expect(page.locator('iframe[name="preview"]')).toHaveAttribute('title', 'Preview of your website');
});

test('a visitor who comes back is offered their work', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await page.getByRole('button', { name: 'Colours' }).click();
  await page.getByLabel('Brand colour').fill('#c02663');
  await page.reload();
  await page.getByRole('link', { name: 'Keep working on it' }).click();
  await page.getByRole('button', { name: 'Colours' }).click();
  await expect(page.getByLabel('Brand colour')).toHaveValue('#c02663');
});
