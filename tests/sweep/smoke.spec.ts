import { expect, test } from '@playwright/test';

async function sidewaysScroll(page: import('@playwright/test').Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test('the sweep measures a page that is known to overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.setContent('<!doctype html><p style="width:4000px">wide</p>');
  expect(await sidewaysScroll(page)).toBeGreaterThan(0);
});

test('the sweep measures a page that fits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.setContent('<!doctype html><p style="width:100%">fits</p>');
  expect(await sidewaysScroll(page)).toBe(0);
});
