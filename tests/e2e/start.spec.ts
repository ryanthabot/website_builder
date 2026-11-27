import { expect, test } from '@playwright/test';
import { installApiMock } from '../helpers/api';
import { stubTurnstile } from '../helpers/turnstile';

test('a visitor starts from scratch and reaches the design step', async ({ page }) => {
  await stubTurnstile(page);
  await installApiMock(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await expect(page.getByRole('heading', { name: 'Design' })).toBeVisible();
  await expect(page.locator('iframe[name="preview"]')).toHaveAttribute('title', 'Preview of your website');
});
