import { expect, type Page } from '@playwright/test';
import type { ApiConfig } from './api';
import { library } from './vite';
import { stubTurnstile } from './turnstile';

// The double needs the library, so it comes through Vite too (K.3). The type is named with `typeof import(...)`, which
// TypeScript erases.
const { installApiMock } = await library<typeof import('./api')>('/tests/helpers/api.ts');

/**
 * The designer's own place on a page: the region the home page gives it (plan.md O.6, `aria-label="The designer"`). Its
 * headings and its controls are looked for there. From Task 3.9 on the designer is one part of the owner's home page, whose
 * own headings carry the same words ("Design your one-page website before you pay", three of its questions), so a lookup
 * by name over the whole page took five headings for the designer's one (CI run 46146348000).
 */
export const designer = (page: Page) => page.getByRole('region', { name: 'The designer' });

/**
 * Opens the builder on a blank design, with the server and the bot check replaced by doubles. On the home page the
 * designer's code loads once the page has loaded (O.6), so "Start from scratch" appears a moment later and the click
 * waits for it, as a visitor's does.
 */
export async function openBuilder(page: Page, config: Partial<ApiConfig> = {}, path = '/') {
  await stubTurnstile(page);
  await installApiMock(page, config);
  await page.goto(path);
  await designer(page).getByRole('link', { name: 'Start from scratch' }).click();
  await expect(designer(page).getByRole('heading', { name: 'Design' })).toBeVisible();
}

export const preview = (page: Page) => page.frameLocator('iframe[name="preview"]');
export const previewHtml = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLIFrameElement>('iframe[name="preview"]')!.contentDocument!.querySelector('main')!.innerHTML);

/**
 * Scrolls the preview so that a section stands at the top of the frame, as a visitor does on a phone, where one bar
 * stands for the section nearest the top of the frame (issue #234). Before a section's bar is used, on any project.
 *
 * The pointer is then rested on the section itself. A floating bar is shown while the pointer is over its section or
 * over the bar, and a bar that is not shown takes no pointer (issue #279): Playwright looks for what a press will hit
 * before the pointer moves, and finds the frame under a bar that is not shown, so the bar must be shown before a press
 * on it begins. The pointer is put on the first point of the section a visitor could touch: a header that sticks to the
 * top of the frame covers the top of the section the frame was just brought to.
 */
export async function bringSection(page: Page, id: string): Promise<void> {
  await page.frameLocator('iframe[name="preview"]').locator(`#${id}`).evaluate((el) => {
    // At once: the frame scrolls smoothly by its own stylesheet, and a place read right after the call must be the one asked for.
    el.ownerDocument.defaultView!.scrollTo({ top: el.getBoundingClientRect().top + el.ownerDocument.defaultView!.scrollY, behavior: 'instant' });
  });
  const rest = await page.evaluate((wanted) => {
    const element = document.querySelector<HTMLIFrameElement>('iframe[name="preview"]')!;
    const inner = element.contentWindow;
    if (!inner) return null;
    const box = element.getBoundingClientRect();
    const x = inner.innerWidth / 2;
    for (let y = 0; y < inner.innerHeight; y += 8) {
      const under = inner.document.elementFromPoint(x, y);
      if (under?.closest('[data-section]')?.id === wanted) return { x: box.left + x, y: box.top + y };
    }
    return null;
  }, id);
  if (!rest) throw new Error(`The section "${id}" is under no point of the preview frame.`);
  await page.mouse.move(rest.x, rest.y);
}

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
