import { expect, type Page } from '@playwright/test';
import type { ApiConfig } from './api';
import { library } from './vite';
import { stubTurnstile } from './turnstile';

// The double needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which
// TypeScript erases.
const { installApiMock } = await library<typeof import('./api')>('/tests/helpers/api.ts');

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

/**
 * Scrolls the preview so that a section stands at the top of the frame, as a visitor does on a phone, where one bar
 * stands for the section nearest the top of the frame (issue #234). Before a section's bar is used, on any project.
 */
export const bringSection = (page: Page, id: string) =>
  page.frameLocator('iframe[name="preview"]').locator(`#${id}`).evaluate((el) => {
    // At once: the frame scrolls smoothly by its own stylesheet, and a place read right after the call must be the one asked for.
    el.ownerDocument.defaultView!.scrollTo({ top: el.getBoundingClientRect().top + el.ownerDocument.defaultView!.scrollY, behavior: 'instant' });
  });

/** Fills the facts a blank design needs before it can be sent: the business name and three questions. */
export async function fillRequiredFacts(page: Page) {
  await page.getByLabel('Business name').fill('Northside Café');
  const faq = page.getByRole('group', { name: 'FAQ', exact: true });
  const questions: [string, string][] = [['Do you deliver?', 'Yes, within 5 km.'], ['Are you open on Sunday?', 'Yes, from 9.'], ['Can I book ahead?', 'Yes, by phone.']];
  for (const [question, answer] of questions) {
    await faq.getByRole('button', { name: 'Add a question' }).click();
    await faq.getByLabel('Question').last().fill(question);
    await faq.getByLabel('Answer').last().fill(answer);
  }
}
