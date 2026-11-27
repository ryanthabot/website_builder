import { expect, type Page } from '@playwright/test';
import { installApiMock, type ApiConfig } from './api';
import { stubTurnstile } from './turnstile';

/** Opens the builder on a blank design, with the server and the bot check replaced by doubles. */
export async function openBuilder(page: Page, config: Partial<ApiConfig> = {}, path = '/') {
  await stubTurnstile(page);
  await installApiMock(page, config);
  await page.goto(path);
  await page.getByRole('link', { name: 'Start from scratch' }).click();
  await expect(page.getByRole('heading', { name: 'Design' })).toBeVisible();
}

export const preview = (page: Page) => page.frameLocator('iframe[name="preview"]');
export const previewHtml = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLIFrameElement>('iframe[name="preview"]')!.contentDocument!.querySelector('main')!.innerHTML);
