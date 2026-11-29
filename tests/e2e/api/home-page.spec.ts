import { expect, test } from '@playwright/test';
import { stubTurnstile } from '../../helpers/turnstile';

/**
 * Issue #312, item 26. The home page as a browser gets it from the real server: the owner's page whole, and the designer
 * on it once the page has loaded.
 *
 * The reading also makes the server ready for the two projects of the browser, which run after this one (`dependencies`,
 * in playwright.config.ts). The designer's code is large and loads after the page (src/builder/boot.tsx), and the dev
 * server transforms each of its modules the first time a browser asks for it. With eight workers, each asking at once,
 * "Start from scratch" was not there within the five seconds a reading gives it (`look.spec.ts`, the output of pull
 * request #300), where alone it took under two. One page load here, before the eight workers start, has every module of the
 * designer transformed, and their first readings wait on the page alone.
 */

test('a browser that opens the home page is given the designer, once the page has loaded', async ({ page }) => {
  await stubTurnstile(page);
  await page.goto('/');
  // It is the owner's page the designer stands in: its own h1 is there, whole, before any script ran.
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  // The designer loads when the browser is idle, and its start screen offers the way in.
  await expect(page.getByRole('region', { name: 'The designer' }).getByRole('link', { name: 'Start from scratch' })).toBeVisible();
});
